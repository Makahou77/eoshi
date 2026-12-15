// リーグの出場チームを Liquipedia の大会ページから自動で拾う。
//
// lineup.json のリーグに "sources"（大会ページ名の配列）を書いておくと、
// そのページの参加チーム（{{Opponent|チーム名 ...}}）を読み、日本のチーム
// （チームページの Infobox が location=Japan）だけをリーグに入れる。
//   "partnerOnly": true … 参加枠が「Partner」のチームだけ（VCT のパートナー枠など）
//   "teams"             … 手で必ず入れるチーム（自動で拾えない例外用）
//   "exclude"           … 自動で拾っても入れないチーム（lineup の id かページ名）
// lineup.teams にないチームは自動で登録する（略称・色は仮。直したければ lineup.teams に書けば優先）。
import { wikitextMany } from "./lp.mjs";

const norm = (p) => p.replace(/ /g, "_").toLowerCase();

// 参加チームのブロックを切り出す（{{Opponent|名前 ... }} の中身）
function participants(text) {
  const out = [];
  const re = /\{\{Opponent\|/g;
  let m;
  while ((m = re.exec(text))) {
    // 対応する }} まで読む
    let depth = 1, i = re.lastIndex;
    while (i < text.length && depth > 0) {
      if (text.startsWith("{{", i)) { depth++; i += 2; }
      else if (text.startsWith("}}", i)) { depth--; i += 2; }
      else i++;
    }
    const body = text.slice(re.lastIndex, i - 2);
    const name = body.split(/[|\n]/)[0].trim();
    if (name) out.push({ name, partner: /Partner/i.test((body.match(/qualification=\{\{Qualification[^}]*\}\}/) || [""])[0]) });
  }
  return out;
}

function infoboxTeam(text) {
  const ib = (text.match(/\{\{Infobox team[\s\S]*?\n\}\}/) || [""])[0];
  const get = (k) => ((ib.match(new RegExp("\\|\\s*" + k + "\\s*=([^\\n|]*)")) || [])[1] || "").trim();
  return { name: get("name"), location: get("location"), region: get("region"), abbr: get("abbreviation") || get("shortname") };
}

const PALETTE = ["#22d3ff", "#ff2e88", "#7c5cff", "#ffb020", "#2ee6a6", "#ff6b3d", "#4f8cff", "#e05cff", "#9be22e", "#ff4f6d"];
function colorFor(s) { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return PALETTE[h % PALETTE.length]; }
// 略称：短い名前はそのまま、長い名前は1語目か頭文字。同じタイトルでかぶったら2語目の頭文字などを足す
function shortFor(name, used = new Set()) {
  const all = name.replace(/[^A-Za-z0-9 ]/g, " ").split(/\s+/).filter(Boolean);
  const words = all.filter((w) => !/^(gaming|esports|e-sports|team|club)$/i.test(w));
  const W = words.length ? words : all;
  const cands = [];
  if (W.join(" ").length <= 6) cands.push(W.join(" "));
  if (W[0] && W[0].length <= 8) cands.push(W[0]);
  if (all.length >= 2) { cands.push(all.map((w) => w[0]).join("")); cands.push(all[0].slice(0, 5) + " " + all[1][0]); }
  cands.push(W[0] ? W[0].slice(0, 6) : name.slice(0, 6));
  for (const c of cands.map((c) => c.toUpperCase())) if (c.length >= 2 && !used.has(c)) return c;
  let n = 2; while (used.has(cands[0].toUpperCase() + n)) n++;
  return cands[0].toUpperCase() + n;
}

function usedShort(L, title) { return new Set(Object.values(L.teams).filter((t) => t.title === title && t.short).map((t) => t.short.toUpperCase())); }

export async function resolveLeagues(LINEUP, log = console.error, maxAge) {
  const wikiOf = Object.fromEntries(LINEUP.titles.map((t) => [t.id, t.wiki]));
  const byPage = {}; // "title|page(lower)" -> id
  for (const [id, t] of Object.entries(LINEUP.teams)) byPage[t.title + "|" + norm(t.page)] = id;
  const report = [];

  for (const [sid, season] of Object.entries(LINEUP.seasons)) {
    for (const lg of season.leagues) {
      if (!lg.sources || !lg.sources.length || lg.noAuto) continue; // noAuto：自動登録しない（海外リーグに手で足したチームだけ追う）
      const wiki = wikiOf[lg.title];
      const pages = await wikitextMany(wiki, lg.sources, maxAge);
      const names = new Map();
      for (const src of lg.sources) {
        const p = pages[src];
        if (!p) { log(`  [${sid} ${lg.id}] 大会ページなし: ${src}`); continue; }
        for (const o of participants(p.text)) {
          if (lg.partnerOnly && !o.partner) continue;
          names.set(o.name, o);
        }
      }
      const teamPages = await wikitextMany(wiki, [...names.keys()], maxAge);
      const ids = new Set(lg.teams || []);
      const skipped = [];
      for (const name of names.keys()) {
        const tp = teamPages[name];
        // ページが無い名前は、既に登録済みのチームと大文字小文字違いだけなら同じとみなす
        const known = byPage[lg.title + "|" + norm(tp ? tp.title : name)];
        if (!tp && !known) { skipped.push(name + "（チームページなし）"); continue; }
        const ib = tp ? infoboxTeam(tp.text) : null;
        if (!known && !/^japan$/i.test(ib.location) && !/^jp$/i.test(ib.region)) continue;
        if ((lg.exclude || []).some((x) => x === known || norm(x) === norm(tp ? tp.title : name))) continue;
        let id = known;
        if (!id) {
          const page = tp.title.replace(/ /g, "_");
          id = lg.title.slice(0, 3) + "-" + page.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
          LINEUP.teams[id] = { title: lg.title, page, short: shortFor(ib.abbr && ib.abbr.length >= 2 ? ib.abbr : ib.name || tp.title, usedShort(LINEUP, lg.title)), color: colorFor(page), auto: true };
          byPage[lg.title + "|" + norm(page)] = id;
          log(`  [${sid} ${lg.id}] 新しいチームを自動登録: ${page} → ${id}`);
        }
        ids.add(id);
      }
      lg.teams = [...ids];
      report.push({ season: sid, league: lg.id, teams: lg.teams, skipped });
      log(`  [${sid} ${lg.id}] ${lg.teams.join(", ")}${skipped.length ? "  ／ 拾えなかった: " + skipped.join(", ") : ""}`);
    }
  }
  return report;
}
