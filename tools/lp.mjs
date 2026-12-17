// Liquipedia MediaWiki API クライアント（キャッシュ・間隔制御つき）
// 規約：連絡先入り User-Agent / gzip / 通常 2 秒に1回（action=parse は 30 秒に1回）
// 一度取ったページは tools/.cache/ に保存する。各呼び出しに「何秒まで古くてよいか（maxAge）」を渡すと、
// それより古いものだけ取り直す（省略時は無期限＝キャッシュがあれば使う）。--refresh で全部取り直し。
import { mkdir, readFile, writeFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

// 連絡先（メール）は環境変数 EOSHI_CONTACT から読む（ファイルには書かない）
const CONTACT = (process.env.EOSHI_CONTACT || "").trim();
export const USER_AGENT = "eoshi/0.1 (https://esports.makahou.jp/" + (CONTACT ? "; " + CONTACT : "") + ")";
const INTERVAL_MS = 2200;
const CACHE_DIR = join(fileURLToPath(new URL(".", import.meta.url)), ".cache");
const REFRESH = process.argv.includes("--refresh");

let last = 0;
async function wait() {
  const d = last + INTERVAL_MS - Date.now();
  if (d > 0) await new Promise((r) => setTimeout(r, d));
  last = Date.now();
}

// キャッシュが maxAge 秒以内なら中身を返す。エラー応答（ページなし等）は1日使い回す
async function fromCache(file, maxAge) {
  if (REFRESH) return undefined;
  try {
    const st = await stat(file);
    const json = JSON.parse(await readFile(file, "utf8"));
    const age = (Date.now() - st.mtimeMs) / 1000;
    const limit = json && json.error ? Math.max(maxAge ?? Infinity, 86400) : (maxAge ?? Infinity);
    return age <= limit ? json : undefined;
  } catch { return undefined; }
}

function cacheName(wiki, params) {
  const full = wiki + "__" + new URLSearchParams(params).toString();
  // 長いリクエストは頭が同じでも別物になるので、全体のハッシュを付けて衝突を防ぐ
  const hash = createHash("sha1").update(full).digest("hex").slice(0, 10);
  const safe = full.replace(/[^A-Za-z0-9._-]+/g, "_");
  return (safe.length <= 180 ? safe : safe.slice(0, 150) + "_" + hash) + ".json";
}

const START = Date.now();
let degraded = false;
async function stale(file) { try { return JSON.parse(await readFile(file, "utf8")); } catch { return undefined; } }

export async function api(wiki, params, maxAge) {
  await mkdir(CACHE_DIR, { recursive: true });
  const file = join(CACHE_DIR, cacheName(wiki, params));
  const hit = await fromCache(file, maxAge);
  if (hit !== undefined) return hit;
  await wait();
  const url = new URL(`https://liquipedia.net/${wiki}/api.php`);
  url.search = new URLSearchParams({ format: "json", formatversion: "2", ...params }).toString();
  // 429（混雑）・5xx・つながらない ときは1回だけ待ってやり直す。だめなら「断られモード」に入り、
  // 以降は取りに行かず前回の取得分で続ける（待ち続けて40分の制限を超えないように）。開始から25分過ぎても同じ
  let res = null;
  if (!degraded && Date.now() - START > 25 * 60 * 1000) { degraded = true; console.warn("  取得開始から25分経過、以降は前回の取得分を使う"); }
  if (degraded) { const st = await stale(file); if (st !== undefined) return st; }
  for (let tries = 0; tries < 2; tries++) {
    try {
      res = await fetch(url, { headers: { "User-Agent": USER_AGENT, "Accept-Encoding": "gzip" } });
      if (res.ok || !(res.status === 429 || res.status >= 500)) break;
    } catch (e) { res = { ok: false, status: e.cause?.code || e.message }; }
    if (degraded || tries) break;
    const ra = Number(res.headers?.get?.("retry-after"));
    const sec = ra > 0 && ra <= 120 ? ra : 60;
    console.warn(`  ${wiki}: ${res.status}、${sec} 秒待ってやり直し`);
    await new Promise((r) => setTimeout(r, sec * 1000));
    last = Date.now();
  }
  if (!res.ok) {
    if (!degraded) { degraded = true; console.warn(`  ${wiki}: ${res.status}、以降は前回の取得分を使う`); }
    const st = await stale(file);
    if (st !== undefined) return st;
    throw new Error(`${wiki} ${url.search}: ${res.status}`);
  }
  const json = await res.json();
  await writeFile(file, JSON.stringify(json));
  return json;
}

// ページ本文（wikitext）。リダイレクトは辿る。存在しなければ null
export async function wikitext(wiki, title, maxAge) {
  const j = await api(wiki, { action: "query", prop: "revisions", rvprop: "content", rvslots: "main", titles: title, redirects: "1" }, maxAge);
  const p = j?.query?.pages?.[0];
  if (!p || p.missing) return null;
  return { title: p.title, text: p.revisions?.[0]?.slots?.main?.content ?? "" };
}

// 表示済み HTML（action=parse）。データベースから組み立てられるロスター・試合表はこちらでしか取れない。
// 規約で 30 秒に1回まで。
let lastParse = 0;
export const stats = { fetched: 0, cached: 0 };
export async function parseHtml(wiki, page, maxAge) {
  await mkdir(CACHE_DIR, { recursive: true });
  const params = { action: "parse", page, prop: "text", redirects: "1", disablelimitreport: "1" };
  const file = join(CACHE_DIR, cacheName(wiki, params));
  const hit = await fromCache(file, maxAge);
  if (hit !== undefined) { stats.cached++; return hit?.parse?.text ?? null; }
  if (degraded) { const st = await stale(file); if (st !== undefined) { stats.cached++; return st?.parse?.text ?? null; } }
  stats.fetched++;
  const d = lastParse + 31000 - Date.now();
  if (d > 0) await new Promise((r) => setTimeout(r, d));
  lastParse = Date.now();
  const j = await api(wiki, params, 0);
  return j?.parse?.text ?? null;
}

// 複数ページを1リクエストでまとめて取る（最大50件）
export async function wikitextMany(wiki, titles, maxAge) {
  const out = {};
  for (let i = 0; i < titles.length; i += 50) {
    const chunk = titles.slice(i, i + 50);
    const j = await api(wiki, { action: "query", prop: "revisions", rvprop: "content", rvslots: "main", titles: chunk.join("|"), redirects: "1" }, maxAge);
    const norm = {};
    for (const n of j?.query?.normalized || []) norm[n.to] = n.from;
    for (const r of j?.query?.redirects || []) norm[r.to] = norm[r.from] || r.from;
    for (const p of j?.query?.pages || []) {
      if (p.missing) continue;
      const text = p.revisions?.[0]?.slots?.main?.content ?? "";
      out[p.title] = { title: p.title, text };
      if (norm[p.title]) out[norm[p.title]] = out[p.title];
    }
  }
  return out;
}

// ページ名の前方一致検索（大会のサブページ探しなど）
export async function prefix(wiki, pfx, limit = 100, maxAge) {
  const j = await api(wiki, { action: "query", list: "allpages", apprefix: pfx, aplimit: String(limit) }, maxAge);
  return (j?.query?.allpages || []).map((p) => p.title);
}
