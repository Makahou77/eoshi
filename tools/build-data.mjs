// Liquipedia（MediaWiki API のみ）から e推し の表示データを作る。
//   node tools/build-data.mjs            … キャッシュがあれば使う
//   node tools/build-data.mjs --refresh  … 全部取り直す（parse は30秒に1回なので10分以上かかる）
// 出力：data/generated/live.js（編成・選手・大会・試合をまとめた1ファイル）
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseHtml, wikitextMany, stats } from "./lp.mjs";

// どれくらい古くてよいか（秒）。試合は毎時、ロスター・大会情報は数時間おき
const AGE = { matches: 50 * 60, roster: 3 * 3600, events: 3 * 3600, leagues: 3 * 3600 };
import { resolveLeagues } from "./league-teams.mjs";

const ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const LINEUP = JSON.parse(await readFile(join(ROOT, "tools", "lineup.json"), "utf8"));
const TITLE = Object.fromEntries(LINEUP.titles.map((t) => [t.id, t]));
const SINCE = Date.parse(LINEUP.matchesSince + "T00:00:00+09:00") / 1000;
const log = (...a) => console.error(...a);

// リーグの出場チームを大会ページから自動で拾う（lineup.json の sources）
log("リーグの出場チームを確認中…");
await resolveLeagues(LINEUP, log, AGE.leagues);

// ---------- HTML の小道具 ----------
const decode = (s) => s
  .replace(/&#95;/g, "_").replace(/&#160;|&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&#039;/g, "'")
  .replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n));
const text = (s) => decode(s.replace(/<sup[\s\S]*?<\/sup>/g, "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
const pageFromHref = (href) => decodeURIComponent((href || "").replace(/^\/[^/]+\//, "").split("#")[0]);
const anchorFromHref = (href) => decodeURIComponent(((href || "").split("#")[1] || "").replace(/_/g, " "));

function tables(html) {
  return [...html.matchAll(/<table[\s\S]*?<\/table>/g)].map((m) => m[0]);
}
function rows(table) {
  return table.split(/<tr\b/).slice(1).map((r) => "<tr" + r);
}
function cells(row) {
  return [...row.matchAll(/<t([hd])\b([^>]*)>([\s\S]*?)<\/t\1>/g)].map((m) => ({ tag: m[1], attrs: m[2], html: m[3] }));
}
function headers(table) {
  const head = rows(table).find((r) => r.includes("row--head-title")) || rows(table)[0] || "";
  const out = [];
  for (const c of cells(head)) {
    const span = +((c.attrs.match(/colspan="(\d+)"/) || [])[1] || 1);
    for (let i = 0; i < span; i++) out.push(text(c.html) + (i ? "#" + i : ""));
  }
  return out;
}

// ---------- ロスター（チームのトップページ） ----------
function parseRoster(html) {
  const i = html.indexOf('id="Active"');
  if (i < 0) return [];
  const rest = html.slice(i);
  const end = rest.indexOf('<div class="mw-heading', 10);
  const sect = end > 0 ? rest.slice(0, end) : rest;
  const t = tables(sect)[0];
  if (!t) return [];
  const hs = headers(t);
  const col = (re) => hs.findIndex((x) => re.test(x));
  const cId = col(/^ID$/i), cName = col(/^Name$/i), cJoin = col(/Join/i), cPos = col(/Position|Role/i);
  return rows(t).filter((r) => r.includes("row--body")).map((r) => {
    const cs = cells(r);
    const idc = cs[cId >= 0 ? cId : 0]?.html || "";
    const flag = (idc.match(/<span class="flag"><img alt="([^"]+)"/) || [])[1] || null;
    const a = [...idc.matchAll(/<a href="([^"]+)" title="([^"]+)">([^<]+)<\/a>/g)].pop();
    const posc = cPos >= 0 ? cs[cPos]?.html || "" : "";
    const pos = text(posc) || (posc.match(/title="([^"]+)"/) || [])[1] || null;
    return {
      handle: a ? decode(a[3]) : text(idc),
      page: a ? pageFromHref(a[1]) : null,
      flag,
      name: cName >= 0 ? text(cs[cName]?.html || "") || null : null,
      role: pos,
      joinDate: cJoin >= 0 ? (text(cs[cJoin]?.html || "").match(/\d{4}-\d{2}-\d{2}/) || [null])[0] : null,
      captain: /fa-crown/.test(idc)
    };
  }).filter((p) => p.handle);
}

// 「Upcoming Tournaments」欄
function parseUpcomingTournaments(html) {
  const i = html.indexOf("Upcoming Tournaments");
  if (i < 0) return [];
  const seg = html.slice(i, html.indexOf("fo-nttax-infobox-topcontent", i) > 0 ? html.indexOf("fo-nttax-infobox-topcontent", i) : i + 8000);
  return [...seg.matchAll(/tournaments-list-item_{0,2}(?:&#95;&#95;)?name"><a href="([^"]+)"[^>]*>([^<]+)<\/a>/g)]
    .map((m) => ({ page: pageFromHref(m[1]), name: decode(m[2]) }));
}

// ---------- 試合（チームの /Matches ページ） ----------
function parseMatches(html) {
  const out = [];
  for (const t of tables(html)) {
    const hs = headers(t);
    if (!hs.includes("Date") || !hs.some((h) => /Opponent|^vs\.$/.test(h))) continue;
    const ix = (re) => hs.findIndex((x) => re.test(x));
    const cDate = ix(/^Date$/), cTier = ix(/^Tier$/), cType = ix(/^Type$/), cTour = ix(/^Tournament$/), cScore = ix(/^Score$/), cOpp = ix(/Opponent|^vs\.$/);
    // LoL の Played_Matches は1ゲーム1行（スコア欄なし・大会の次の列に勝敗）
    const perGame = cScore < 0;
    const cRes = perGame ? cTour + 1 : cScore;
    for (const r of rows(t)) {
      if (!r.includes("row--body")) continue;
      const cs = cells(r);
      const ts = +((cs[cDate]?.html.match(/data-timestamp="(\d+)"/) || cs[cDate]?.attrs.match(/data-sort-value="(\d+)"/) || [])[1] || 0);
      if (!ts) continue;
      const tour = cs[cTour]?.html || "";
      const ta = tour.match(/<a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);
      const result = (cs[cRes]?.html.match(/data-label-type="result-(\w+)"/) || [])[1] || null;
      const scoreTxt = perGame ? "" : text(cs[cScore + 1]?.html || "");
      const sm = scoreTxt.match(/^(\d+|[WLDF]{1,3})\s*[-:]\s*(\d+|[WLDF]{1,3})$/);
      const opp = cs[cOpp]?.html || "";
      const oa = opp.match(/<a href="([^"]+)" title="([^"]+)"/);
      out.push({
        ts,
        tier: text(cs[cTier]?.html || "") || null,
        type: text(cs[cType]?.html || "") || null,
        tourPage: ta ? pageFromHref(ta[1]) : null,
        tourAnchor: ta ? anchorFromHref(ta[1]) : "",
        tourText: ta ? text(ta[2]) : text(tour),
        result,
        score: sm && /^\d+$/.test(sm[1]) && /^\d+$/.test(sm[2]) ? [+sm[1], +sm[2]] : null,
        oppPage: oa ? pageFromHref(oa[1]) : null,
        oppName: oa ? decode(oa[2]) : text(opp) || "TBD",
        perGame
      });
    }
  }
  return seriesFromGames(out);
}

// 1ゲーム1行の表を、同じ相手・同じ大会で6時間以内に続くゲームを1シリーズにまとめる
function seriesFromGames(list) {
  const games = list.filter((g) => g.perGame).sort((a, b) => a.ts - b.ts);
  const series = [];
  for (const g of games) {
    const last = series[series.length - 1];
    if (last && last.oppName === g.oppName && last.tourPage === g.tourPage && g.ts - last._lastTs < 6 * 3600) {
      last.score[g.result === "win" ? 0 : 1]++; last._lastTs = g.ts;
    } else {
      series.push({ ...g, score: [g.result === "win" ? 1 : 0, g.result === "win" ? 0 : 1], _lastTs: g.ts });
    }
  }
  for (const s of series) { s.result = s.score[0] > s.score[1] ? "win" : s.score[0] < s.score[1] ? "loss" : "draw"; delete s._lastTs; }
  return list.filter((g) => !g.perGame).concat(series);
}

// ---------- 大会の基本情報（本文の Infobox） ----------
function infobox(wt) {
  const get = (k) => {
    const m = wt.match(new RegExp("\\|\\s*" + k + "\\s*=([^\\n]*)"));
    return m ? m[1].replace(/<!--[\s\S]*?-->/g, "").replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, "$1").trim() : "";
  };
  return {
    name: get("name"), tickername: get("tickername"), sdate: get("sdate") || get("date"), edate: get("edate") || get("date"),
    tier: get("liquipediatier"), type: get("type"), country: get("country"),
    twitch: get("twitch"), youtube: get("youtube")
  };
}

// ---------- 実行 ----------
const teamsOut = {};
const playersOut = [];
const rawMatches = [];
const upcomingTours = [];
const pageToTeam = {}; // "wiki|Page" -> team id

for (const [id, t] of Object.entries(LINEUP.teams)) pageToTeam[TITLE[t.title].wiki + "|" + t.page.replace(/ /g, "_")] = id;

const teamEntries = Object.entries(LINEUP.teams);
for (const [n, [id, t]] of teamEntries.entries()) {
  const wiki = TITLE[t.title].wiki;
  log(`[${n + 1}/${teamEntries.length}] ${wiki}/${t.page}`);
  const overview = await parseHtml(wiki, t.page, AGE.roster);
  // VALORANT 等は /Matches、LoL は /Played_Matches
  const matchesHtml = (await parseHtml(wiki, t.page + "/Matches", AGE.matches)) || (await parseHtml(wiki, t.page + "/Played_Matches", AGE.matches));
  const roster = overview ? parseRoster(overview) : [];
  teamsOut[id] = { id, titleId: t.title, name: t.page.replace(/_/g, " "), short: t.short, color: t.color, lpPage: t.page };
  for (const p of roster) {
    playersOut.push({
      id: t.title + "-" + (p.page || p.handle).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
      teamId: id, handle: p.handle, name: p.name, role: p.role, flag: p.flag, captain: p.captain,
      joinDate: p.joinDate, lpPage: p.page,
      history: p.joinDate ? [{ period: p.joinDate.slice(0, 7).replace("-", "/") + "〜", team: teamsOut[id].name }] : [],
      devices: [], settings: [], changes: []
    });
  }
  for (const u of overview ? parseUpcomingTournaments(overview) : []) upcomingTours.push({ wiki, title: t.title, team: id, ...u });
  for (const m of matchesHtml ? parseMatches(matchesHtml) : []) if (m.ts >= SINCE) rawMatches.push({ wiki, title: t.title, team: id, ...m });
  log(`   roster ${roster.length} / matches ${rawMatches.filter((m) => m.team === id).length}`);
}

// 大会のサブページ（Group_Stage・Playoffs など）は親の大会にまとめ、段階名として残す
const STAGE_RE = /\/(Group_Stage|Playoffs|Swiss_Stage|Regular_Season|Main_Stage(?:\/\d+)?|Play-Ins|Bracket_Stage|Knockout_Stage|Qualifier_Playoffs)$/;
const STAGE_JA = { Group_Stage: "グループステージ", Playoffs: "プレーオフ", Swiss_Stage: "スイスステージ", Regular_Season: "レギュラーシーズン", Play_Ins: "プレイイン", "Play-Ins": "プレイイン", Bracket_Stage: "ブラケット", Knockout_Stage: "ノックアウト", Main_Stage: "メインステージ" };
for (const m of rawMatches) {
  if (!m.tourPage) continue;
  const s = m.tourPage.replace(/ /g, "_").match(STAGE_RE);
  if (s) {
    m.tourPage = m.tourPage.replace(/ /g, "_").replace(STAGE_RE, "");
    const key = s[1].replace(/\/\d+$/, "");
    const ja = STAGE_JA[key] || s[1].replace(/_/g, " ");
    const same = m.tourAnchor && m.tourAnchor.replace(/ /g, "_").toLowerCase() === key.toLowerCase();
    m.tourAnchor = m.tourAnchor && !same && !/^(Results|Bracket)$/i.test(m.tourAnchor) ? ja + " " + m.tourAnchor : ja;
  } else {
    m.tourPage = m.tourPage.replace(/ /g, "_");
    if (/^(Results|Bracket|Matches)$/i.test(m.tourAnchor)) m.tourAnchor = "";
    else if (STAGE_JA[m.tourAnchor.replace(/ /g, "_")]) m.tourAnchor = STAGE_JA[m.tourAnchor.replace(/ /g, "_")];
  }
}
for (const u of upcomingTours) u.page = u.page.replace(/ /g, "_");

// 試合：日本チーム同士の重複をまとめる
const matches = [];
const seen = new Set();
for (const m of rawMatches.sort((a, b) => a.ts - b.ts)) {
  const oppTeam = m.oppPage ? pageToTeam[m.wiki + "|" + m.oppPage.replace(/ /g, "_")] : null;
  const opp = oppTeam || m.oppName;
  const key = [m.ts, [m.team, opp].sort().join("~")].join("|");
  if (seen.has(key)) continue;
  seen.add(key);
  matches.push({
    ts: m.ts, titleId: m.title, eventId: m.wiki + ":" + (m.tourPage || m.tourText),
    stage: m.tourAnchor || null, tourText: m.tourText, tier: m.tier, type: m.type,
    a: m.team, b: opp, score: m.score, result: m.result
  });
}

// 大会：試合に出てくる大会＋これからの大会の Infobox をまとめて取る
const evPages = {};
for (const m of rawMatches) if (m.tourPage) (evPages[m.wiki] = evPages[m.wiki] || new Set()).add(m.tourPage);
for (const u of upcomingTours) (evPages[u.wiki] = evPages[u.wiki] || new Set()).add(u.page);
const events = {};
for (const [wiki, set] of Object.entries(evPages)) {
  const titles = [...set].map((p) => p.replace(/_/g, " "));
  const got = await wikitextMany(wiki, titles, AGE.events);
  for (const p of set) {
    const w = got[p.replace(/_/g, " ")];
    const ib = w ? infobox(w.text) : {};
    const titleId = LINEUP.titles.find((t) => t.wiki === wiki).id;
    const fallback = (rawMatches.find((m) => m.wiki === wiki && m.tourPage === p)?.tourText || upcomingTours.find((u) => u.wiki === wiki && u.page === p)?.name || p).replace(/\s+-\s+.*$/, "");
    const streams = [];
    if (ib.twitch) streams.push({ label: "Twitch", url: "https://www.twitch.tv/" + ib.twitch.split(/[|\s]/)[0] });
    if (ib.youtube) streams.push({ label: "YouTube", url: /^https?:/.test(ib.youtube) ? ib.youtube : "https://www.youtube.com/" + ib.youtube.split(/[|\s]/)[0] });
    events[wiki + ":" + p] = {
      id: wiki + ":" + p, titleId, lpPage: p, name: ib.name || fallback,
      sdate: /^\d{4}-\d{2}-\d{2}$/.test(ib.sdate) ? ib.sdate : null, edate: /^\d{4}-\d{2}-\d{2}$/.test(ib.edate) ? ib.edate : null,
      tier: ib.tier || null, streams,
      upcoming: upcomingTours.filter((u) => u.wiki === wiki && u.page === p).map((u) => u.team)
    };
  }
}
// 試合の大会名を Infobox の名前に寄せる（ページが取れなかったものは表の表記のまま）
for (const m of matches) if (!events[m.eventId]) events[m.eventId] = { id: m.eventId, titleId: m.titleId, lpPage: null, name: m.tourText, sdate: null, edate: null, tier: m.tier, streams: [], upcoming: [] };

// シーズンの開始日（タイトルごと）。lineup.json の starts があればそれ、なければ
// そのシーズン年がページ名に入った大会（例 VCT/2027/...・LCP/2027/...）の最も早い開始日。
// タイトルによって切り替わる時期が違う（VALORANT は12月の予選から翌年シーズン）ので自動で判定する。
const seasonStarts = {};
for (const [y, s] of Object.entries(LINEUP.seasons)) {
  seasonStarts[y] = {};
  for (const t of LINEUP.titles) {
    const manual = s.starts && s.starts[t.id];
    const auto = Object.values(events)
      .filter((e) => e.titleId === t.id && e.sdate && e.lpPage && new RegExp("(^|/)" + y + "(/|$)").test(e.lpPage))
      .map((e) => e.sdate).sort()[0] || null;
    seasonStarts[y][t.id] = manual || auto;
    log(`season ${y} ${t.id}: ${seasonStarts[y][t.id]} (${manual ? "手動" : "自動"})`);
  }
}

const out = {
  fetchedAt: new Date().toISOString(),
  source: "Liquipedia (CC BY-SA 3.0) via MediaWiki API",
  titles: LINEUP.titles.map(({ id, name, short, wiki, color }) => ({ id, name, short, lpWiki: wiki, color })),
  seasons: LINEUP.seasons,
  seasonStarts,
  teams: teamsOut,
  players: playersOut,
  events: Object.values(events),
  matches
};
await mkdir(join(ROOT, "data", "generated"), { recursive: true });
await writeFile(join(ROOT, "data", "generated", "live.js"),
  "// 自動生成ファイル（tools/build-data.mjs）。手で直さないでください。\n" +
  "// 出典：Liquipedia（CC BY-SA 3.0） https://liquipedia.net/\n" +
  "window.EOSHI = window.EOSHI || {};\nwindow.EOSHI.live = " + JSON.stringify(out, null, 1) + ";\n");
log(`parse: 取得 ${stats.fetched} / キャッシュ ${stats.cached}`);
log(`done: teams ${Object.keys(teamsOut).length}, players ${playersOut.length}, events ${out.events.length}, matches ${matches.length}`);
