// Liquipedia（MediaWiki API のみ）から e推し の表示データを作る。
//   node tools/build-data.mjs            … キャッシュがあれば使う
//   node tools/build-data.mjs --refresh  … 全部取り直す（parse は30秒に1回なので10分以上かかる）
// 出力：data/generated/live.js（編成・選手・大会・試合をまとめた1ファイル）
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { api, parseHtml, wikitextMany, prefix, stats } from "./lp.mjs";
import { parseBracketMatches } from "./brackets.mjs";
import { parseBrMatches, parseTeamMatchesWT } from "./br.mjs";
import { parseGear } from "./gear.mjs";

// どれくらい古くてよいか（秒）。試合は毎時、ロスター・大会情報は数時間おき
// 手元での試し実行は EOSHI_AGE_SCALE=100 などで古いキャッシュを使い回せる
const SCALE = +process.env.EOSHI_AGE_SCALE || 1;
const AGE = { matches: 50 * 60 * SCALE, roster: 3 * 3600 * SCALE, events: 3 * 3600 * SCALE, leagues: 3 * 3600 * SCALE };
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
    twitch: get("twitch") || get("twitch1"), youtube: get("youtube") || get("youtube1"),
    hasInfobox: /\{\{Infobox (league|tournament)/i.test(wt)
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
  if (TITLE[t.title].br || TITLE[t.title].leagueOnly) {
    // バトロワ・格ゲー（チームページに他のゲームの選手も載る）：チームページは読まない（試合はロビーから、メンバーはリーグの参加者欄から）
    teamsOut[id] = { id, titleId: t.title, name: t.page.replace(/_/g, " "), short: t.short, color: t.color, lpPage: t.page, org: t.org || null };
    const srcs = Object.values(LINEUP.seasons).flatMap((s) => s.leagues).filter((lg) => lg.title === t.title && lg.teams.includes(id)).flatMap((lg) => lg.sources || []);
    const got = srcs.length ? await wikitextMany(wiki, srcs, AGE.leagues) : {};
    let mem = [];
    for (const sp of srcs) { mem = membersOf(got[sp]?.text || "", teamsOut[id].name); if (mem.length) break; }
    const FLAG = { jp: "Japan", kr: "South Korea", tw: "Taiwan", cn: "China", hk: "Hong Kong", ph: "Philippines", th: "Thailand", vn: "Vietnam", us: "United States" };
    for (const p of mem) playersOut.push({ id: t.title + "-" + p.handle.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""), teamId: id, handle: p.handle, name: null, role: null, flag: p.flag ? FLAG[p.flag] || p.flag : null, captain: false, joinDate: null, lpPage: p.handle, history: [], devices: [], settings: [], changes: [] });
    log(`   members ${mem.length}`);
    continue;
  }
  const overview = await parseHtml(wiki, t.page, AGE.roster);
  // VALORANT 等は /Matches、LoL は /Played_Matches
  const matchesHtml = (await parseHtml(wiki, t.page + "/Matches", AGE.matches)) || (await parseHtml(wiki, t.page + "/Played_Matches", AGE.matches));
  const roster = overview ? parseRoster(overview) : [];
  teamsOut[id] = { id, titleId: t.title, name: t.page.replace(/_/g, " "), short: t.short, color: t.color, lpPage: t.page, org: t.org || null };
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
  m.tourPage = m.tourPage.replace(/[ _]?\/Results$/, ""); // 予選の Results ページは概要ページと同じ大会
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

// ---------- 日本の大会のトーナメント表（アマチュア同士の試合も含めて全試合） ----------
// lineup.json のシーズンに "japanEvents": { "valorant": ["大会ページ", ...] } と書くと、
// その大会と下位ページ（予選・プレイインなど）のトーナメント表から全試合を取る。
const jstToday = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const daysAgo = (n) => new Date(Date.now() + 9 * 3600e3 - n * 86400e3).toISOString().slice(0, 10);
const slug = (s) => s.toLowerCase().replace(/[\s_]+/g, "-").replace(/[^\p{L}\p{N}-]/gu, "").replace(/^-+|-+$/g, "");
const amateurs = {};      // アマチュア（チームページのないチーム等）
const bracketRaw = [];
const pageWikitext = {};  // 大会ページ → wikitext（参加者・配信の読み取り用）
// "watchEvents" は日本の大会ではないが日本チームが出る大会（VCT Pacific など）。日本チームの試合だけ使う（Bo・配信のため）
const brRaw = [];
const deepWatch = new Set(); // 検索で見つけた海外大会は、下位ページ（地域・ステージ）まで読む
// "japanEventSearch": { "apex": { "prefix": "…/2026/", "match": "/APAC North$" } } … 前方一致で大会を探して japanEvents に足す
for (const s of Object.values(LINEUP.seasons)) {
  for (const [titleId, qs] of Object.entries(s.japanEventSearch || {})) for (const q of [].concat(qs)) {
    const found = (await prefix(TITLE[titleId].wiki, q.prefix, 500, AGE.leagues)).filter((p) => new RegExp(q.match).test(p));
    // watch: true … 日本の大会ではないが、追っているチームが出る大会（日本チームのいる試合だけ使う）
    const bucket = q.watch ? "watchEvents" : "japanEvents";
    s[bucket] = s[bucket] || {};
    s[bucket][titleId] = [...new Set([...(s[bucket][titleId] || []), ...found])];
    if (q.watch) for (const p of found) deepWatch.add(p);
    log(`   ${titleId} の日本向け大会: ${found.length}件`);
  }
}
for (const s of Object.values(LINEUP.seasons)) {
  for (const [titleId, roots, jpOnly] of [...Object.entries(s.japanEvents || {}).map(([k, v]) => [k, v, false]), ...Object.entries(s.watchEvents || {}).map(([k, v]) => [k, v, true])]) {
    const wiki = TITLE[titleId].wiki;
    const br = !!TITLE[titleId].br;
    // 日本の大会として別に読むページ（海外大会の下にある Japan 地域など）は、海外大会側では読まない
    const jpRoots = Object.values(LINEUP.seasons).flatMap((x) => (x.japanEvents || {})[titleId] || []);
    for (const root of roots) {
      // 日本以外の大会は、オープン予選のページは見ない（日本チームがいない試合ばかりで重い）
      // 別の大会ページの下位ページ（例：Asia/Stage 1 の下の Japan）は、親のほうで読むので二重に読まない
      if (roots.some((r) => r !== root && root.startsWith(r + "/"))) continue;
      const shallow = jpOnly && !br && !deepWatch.has(root);
      const subs = shallow ? [] : (await prefix(wiki, root + "/", 300, AGE.leagues)).filter((p) => !/\/(Statistics|Player Stats|Champion Stats|Hero Stats)$/i.test(p) && !(jpOnly && /Open Qualifier/i.test(p)) && !(jpOnly && jpRoots.some((r) => p === r || p.startsWith(r + "/"))));
      const pages = [root, ...subs];
      const wt = await wikitextMany(wiki, pages, AGE.events);
      const rootWt = wt[root]?.text || "";
      for (const p of pages) {
        const w = wt[p];
        if (!w) continue;
        pageWikitext[wiki + "|" + p] = w.text;
        if (!/\{\{(Bracket|Matchlist|SingleMatch)\b/.test(w.text)) continue;
        // 配信・日程は、そのページか一番近い親ページの Infobox を使う（予選の Results → 予選の概要）
        let ib = infobox(w.text);
        for (let q = p; !ib.hasInfobox && q.includes("/") && q !== root; ) { q = q.slice(0, q.lastIndexOf("/")); ib = infobox(wt[q]?.text || (q === root ? rootWt : "")); }
        // 終わって数日たった大会は週1回、それ以外は毎時取り直す
        const done = ib.edate && ib.edate < daysAgo(2);
        if (br) {
          // バトロワは wikitext にロビーの試合がそのまま書いてある（描画済み HTML は不要）
          const bms = parseBrMatches(w.text);
          if (!bms.length) continue;
          const sub = p === root ? "" : p.slice(root.length + 1).replace(/_/g, " ");
          for (const m of bms) {
            const streams = [];
            const tw = m.twitch || ib.twitch, yt = m.youtube || ib.youtube;
            if (tw && !/\s/.test(tw.trim())) streams.push({ label: "Twitch", url: "https://www.twitch.tv/" + tw.trim() }); // 空白入りの表記はチャンネル名が分からないので出さない
            if (yt) streams.push({ label: "YouTube", url: /^https?:/.test(yt) ? yt : "https://www.youtube.com/" + yt.split(/[|\s]/)[0] + "/live" });
            brRaw.push({ wiki, titleId, root, evPage: root.replace(/ /g, "_"), jpOnly, sub, ...m, streams });
          }
          log(`   lobby ${p}: ${bms.length}試合`);
          continue;
        }
        // 格ゲーのリーグ（SFL）は描画済みのページに時刻が入らないので wikitext から読む（日付だけ）
        if (TITLE[titleId].leagueOnly) {
          const tms = parseTeamMatchesWT(w.text).filter((m) => m.ts);
          const st = [];
          if (ib.twitch) st.push({ label: "Twitch", url: "https://www.twitch.tv/" + ib.twitch.split(/[|\s]/)[0] });
          if (ib.youtube) st.push({ label: "YouTube", url: /^https?:/.test(ib.youtube) ? ib.youtube : "https://www.youtube.com/" + ib.youtube.split(/[|\s]/)[0] + "/live" });
          log(`   matchlist ${p}: ${tms.length}試合`);
          for (const m of tms) bracketRaw.push({ wiki, titleId, root, evPage: root.replace(/ /g, "_"), jpOnly, qualifier: false, streams: st, ...m }); // リーグは1つの大会にまとめる
          continue;
        }
        const html = await parseHtml(wiki, p, done ? 7 * 86400 : AGE.matches);
        if (!html) continue;
        // 「〜/Results」は親（予選の概要ページ）にまとめる
        const evPage = p.replace(/\/Results$/, "").replace(/ /g, "_");
        const streams = [];
        if (ib.twitch) streams.push({ label: "Twitch", url: "https://www.twitch.tv/" + ib.twitch.split(/[|\s]/)[0] });
        if (ib.youtube) streams.push({ label: "YouTube", url: /^https?:/.test(ib.youtube) ? ib.youtube : "https://www.youtube.com/" + ib.youtube.split(/[|\s]/)[0] + "/live" });
        const ms = parseBracketMatches(html);
        log(`   bracket ${p}: ${ms.length}試合${streams.length ? "（配信あり）" : ""}`);
        for (const m of ms) if (m.ts) bracketRaw.push({ wiki, titleId, root, evPage, jpOnly, qualifier: /Open Qualifier/i.test(p), streams, ...m });
      }
    }
  }
}
// 名前 → 既存のチーム id（ページ名か表示名で照合）
const nameToTeam = {};
for (const t of Object.values(teamsOut)) nameToTeam[t.titleId + "|" + t.name.toLowerCase()] = t.id;
function knownId(o, x) {
  if (!o.name) return null;
  if (o.page && pageToTeam[x.wiki + "|" + o.page]) return pageToTeam[x.wiki + "|" + o.page];
  return nameToTeam[x.titleId + "|" + o.name.toLowerCase()] || null;
}
function sideId(o, x) {
  if (!o.name) return "TBD";
  const k = knownId(o, x);
  if (k) return k;
  if (x.jpOnly || x.br) return o.name;
  const id = "am-" + x.titleId.slice(0, 3) + "-" + slug(o.name);
  const a = amateurs[id] || (amateurs[id] = { id, titleId: x.titleId, name: o.name, short: o.short, lpPage: o.page, roots: new Set(), main: false });
  a.roots.add(x.root);
  if (!x.qualifier) a.main = true;
  if (!a.short && o.short) a.short = o.short;
  return id;
}
// 同じトーナメント表が2つのページに載っていることがある（例：入れ替え戦＝次のステージのオープン予選）。最初の1つだけ使う
const seenBr = new Set();
const bracketMatches = bracketRaw.filter((x) => { const k = x.titleId + "|" + x.ts + "|" + [x.a.name, x.b.name].sort().join("|"); if (seenBr.has(k)) return false; seenBr.add(k); return true; }).filter((x) => !x.jpOnly || knownId(x.a, x) || knownId(x.b, x)).map((x) => ({
  ts: x.ts, titleId: x.titleId, eventId: x.wiki + ":" + x.evPage, evPage: x.evPage, wiki: x.wiki,
  a: sideId(x.a, x), b: sideId(x.b, x), bo: x.bo, dateOnly: x.dateOnly || undefined,
  score: x.finished && x.a.score != null && x.b.score != null ? [x.a.score, x.b.score] : null,
  result: x.finished ? (x.a.win ? "win" : x.b.win ? "loss" : null) : null,
  streams: x.streams,
  vods: x.links.filter((u) => /youtube\.com\/(live|watch)\/?|youtu\.be\//.test(u) && /[?&]t=|youtu\.be|watch\?v=|\/live\/[\w-]{6,}/.test(u)).slice(0, 3),
  jpEvent: !x.jpOnly
}));
// 参加者欄のメンバー（{{Opponent|名前 … {{Person|選手名|flag=jp}} …}}）
function membersOf(text, name) {
  const i = text.search(new RegExp("\\{\\{Opponent\\|" + name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*[|\\n]", "i"));
  if (i < 0) return [];
  const seg = text.slice(i, i + 3000).split(/\n\s*\|\s*\{\{Opponent\|/)[0];
  return [...seg.matchAll(/\{\{Person\|([^|}]*)([^}]*)\}\}/g)]
    .filter((m) => m[1].trim() && !/type\s*=\s*staff|role\s*=\s*(coach|analyst|manager)|status\s*=\s*sub/i.test(m[2])) // コーチ・スタッフ・控えは入れない
    .map((m) => ({ handle: m[1].trim(), flag: ((m[2].match(/flag=(\w+)/) || [])[1] || null) }));
}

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

// トーナメント表の試合を足す。チームページ由来の試合と同じもの（同時刻・同じ日本チーム）はまとめる
{
  const byKey = {};
  for (const m of matches) for (const s of [m.a, m.b]) if (teamsOut[s]) byKey[m.ts + "|" + s] = m;
  let added = 0, merged = 0;
  for (const x of bracketMatches) {
    const pro = [x.a, x.b].find((s) => teamsOut[s]);
    const hit = pro && byKey[x.ts + "|" + pro];
    if (hit) {
      hit.streams = x.streams; hit.vods = x.vods; hit.bo = hit.bo || x.bo; hit.jpEvent = hit.jpEvent || x.jpEvent;
      // 相手が名前だけだった側を、アマチュアの id に置き換える
      const other = hit.a === pro ? "b" : "a";
      const xo = x.a === pro ? x.b : x.a;
      if (!teamsOut[hit[other]] && xo.startsWith("am-")) hit[other] = xo;
      merged++;
    } else {
      matches.push({ ts: x.ts, titleId: x.titleId, eventId: x.eventId, stage: null, tourText: null, tier: null, type: null,
        a: x.a, b: x.b, score: x.score, result: x.result, bo: x.bo, streams: x.streams, vods: x.vods, jpEvent: x.jpEvent, dateOnly: x.dateOnly });
      added++;
    }
  }
  // Bo が分からない終わった試合は、勝った側の本数から決める（2本先取→Bo3、3本→Bo5、1本→Bo1）。SFL などのスコアはチームの勝ち点なので出さない
  for (const m of matches) if (!m.bo && m.score && m.titleId !== "apex" && !TITLE[m.titleId].leagueOnly) { const w = Math.max(m.score[0], m.score[1]); if (w >= 1 && w <= 4) m.bo = 2 * w - 1; }
  matches.sort((p, q) => p.ts - q.ts);
  log(`bracket: 追加 ${added} / まとめ ${merged} / アマチュア ${Object.keys(amateurs).length}チーム`);
}

// バトロワのロビーの試合を足す（日本チームが1つでも入っているロビー）
{
  let n = 0;
  for (const x of brRaw) {
    const lobby = x.lobby.map((o) => ({ s: sideId(o, { ...x, br: true }), p: o.placement }));
    // 海外大会は日本チームのいるロビーだけ。出場チームが未定のロビー（決勝など）は残す
    if (x.jpOnly && lobby.length && !lobby.some((o) => teamsOut[o.s])) continue;
    matches.push({ ts: x.ts, end: x.end, titleId: x.titleId, eventId: x.wiki + ":" + x.evPage, stage: x.header || x.sub || null,
      br: true, maps: x.maps, finished: x.finished, lobby, a: null, b: null, score: null, result: null, streams: x.streams, vods: [], jpEvent: !x.jpOnly || !lobby.length });
    n++;
  }
  matches.sort((p, q) => p.ts - q.ts);
  log(`lobby: ${n}試合`);
}

// 大会：試合に出てくる大会＋これからの大会の Infobox をまとめて取る
const evPages = {};
for (const m of rawMatches) if (m.tourPage) (evPages[m.wiki] = evPages[m.wiki] || new Set()).add(m.tourPage);
for (const u of upcomingTours) (evPages[u.wiki] = evPages[u.wiki] || new Set()).add(u.page);
for (const x of bracketMatches) (evPages[x.wiki] = evPages[x.wiki] || new Set()).add(x.evPage);
for (const x of brRaw) (evPages[x.wiki] = evPages[x.wiki] || new Set()).add(x.evPage);
const events = {};
for (const [wiki, set] of Object.entries(evPages)) {
  const titles = [...set].map((p) => p.replace(/_/g, " "));
  const got = await wikitextMany(wiki, titles, AGE.events);
  for (const p of set) {
    const w = got[p.replace(/_/g, " ")];
    const ib = w ? infobox(w.text) : {};
    const titleId = LINEUP.titles.find((t) => t.wiki === wiki).id;
    const fallback = (bracketMatches.find((m) => m.wiki === wiki && m.evPage === p) && p.split("/").slice(-2).join(" ").replace(/_/g, " ")) || (rawMatches.find((m) => m.wiki === wiki && m.tourPage === p)?.tourText || upcomingTours.find((u) => u.wiki === wiki && u.page === p)?.name || p).replace(/\s+-\s+.*$/, "");
    const streams = [];
    if (ib.twitch) streams.push({ label: "Twitch", url: "https://www.twitch.tv/" + ib.twitch.split(/[|\s]/)[0] });
    if (ib.youtube) streams.push({ label: "YouTube", url: /^https?:/.test(ib.youtube) ? ib.youtube : "https://www.youtube.com/" + ib.youtube.split(/[|\s]/)[0] });
    events[wiki + ":" + p] = {
      id: wiki + ":" + p, titleId, lpPage: p, name: (ib.name || fallback || "").replace(/<br\s*\/?>/gi, " ").replace(/\s+/g, " ").trim(),
      sdate: /^\d{4}-\d{2}-\d{2}$/.test(ib.sdate) ? ib.sdate : null, edate: /^\d{4}-\d{2}-\d{2}$/.test(ib.edate) ? ib.edate : null,
      tier: ib.tier || null, streams,
      // 公式サイトの日程（lineup.json の officialLinks に手で書いたリンク。中身は取りに行かない）
      official: (LINEUP.officialLinks || {})[p.replace(/_/g, " ")] || null,
      upcoming: upcomingTours.filter((u) => u.wiki === wiki && u.page === p).map((u) => u.team)
    };
  }
}
// 試合の大会名を Infobox の名前に寄せる（ページが取れなかったものは表の表記のまま）
for (const m of matches) if (!events[m.eventId]) events[m.eventId] = { id: m.eventId, titleId: m.titleId, lpPage: null, name: m.tourText, sdate: null, edate: null, tier: m.tier, streams: [], upcoming: [] };

// シーズンの開始日（タイトルごと）。lineup.json の starts があればそれ、なければ
// そのシーズン年がページ名に入った大会（例 VCT/2027/...・LCP/2027/...）の最も早い開始日。
// タイトルによって切り替わる時期が違う（VALORANT は12月の予選から翌年シーズン）ので自動で判定する。
// 選手の配信チャンネル（Liquipedia の選手ページの Infobox の twitch=）。引退・所属なしは追っているチームのロスターに入らないので対象外
{
  const byWiki = {};
  for (const p of playersOut) if (p.lpPage && teamsOut[p.teamId]) (byWiki[TITLE[teamsOut[p.teamId].titleId].wiki] = byWiki[TITLE[teamsOut[p.teamId].titleId].wiki] || []).push(p);
  let n = 0;
  for (const [wiki, ps] of Object.entries(byWiki)) {
    const wt = await wikitextMany(wiki, [...new Set(ps.map((p) => p.lpPage.replace(/_/g, " ")))], AGE.roster * 8);
    for (const p of ps) {
      const t = wt[p.lpPage.replace(/_/g, " ")]?.text || "";
      if (!/\{\{\s*Infobox player/i.test(t)) continue; // 曖昧さ回避ページなどは使わない
      const get = (k) => ((t.match(new RegExp("\\|\\s*" + k + "\\s*=\\s*([^\\n|}]*)")) || [])[1] || "").trim();
      if (/retired|inactive/i.test(get("status"))) continue;
      const tw = get("twitch").replace(/^https?:\/\/(www\.)?twitch\.tv\//i, "").replace(/\/.*/, "");
      if (/^[A-Za-z0-9_]{3,25}$/.test(tw)) { p.twitch = tw.toLowerCase(); n++; }
      const yt = get("youtube");
      if (yt) p.youtube = yt;
      // 入力デバイス（Apex の input=）とコントローラーの製品名（controller=）
      const ib = (t.match(/\{\{\s*Infobox player[\s\S]*?\n\}\}/i) || [t])[0];
      const iget = (k) => ((ib.match(new RegExp("\\|\\s*" + k + "\\s*=\\s*([^\\n|}]*)")) || [])[1] || "").trim();
      const inp = iget("input").toLowerCase();
      const INPUT = { controller: "パッド", pad: "パッド", gamepad: "パッド", mnk: "キーマウ", "mouse & keyboard": "キーマウ", kbm: "キーマウ", hybrid: "パッド＋キーマウ" };
      if (INPUT[inp]) p.input = INPUT[inp];
      const ctl = iget("controller");
      if (ctl) p.controller = ctl;
      // 所属遍歴：Infobox の history= に {{TH|期間|チーム}} が並んでいるタイトル（Apex・OW・スト6）だけ。ないタイトルは出さない
      const hs = [...ib.matchAll(/\{\{\s*TH\s*\|([^|}]*)\|([^}]*)\}\}/g)].map((m) => {
        const ym = (s) => /present/i.test(s) ? "現在" : ((s.match(/(\d{4})-(\d{2})/) || []).slice(1).join("/") || "?");
        const [from, to = ""] = m[1].split(/\s+[—–]+\s+/);
        const team = m[2].replace(/\[\[([^\]|]*\|)?([^\]]*)\]\]/g, "$2").replace(/'''?|<[^>]*>/g, "").split("|")[0].trim();
        return { period: ym(from) + "〜" + (to ? ym(to) : ""), team };
      }).filter((x) => x.team);
      if (hs.length) { p.history = hs.reverse(); p.historyFull = true; }
      // デバイスと感度（Hardware table / Mouse settings table / Controller settings table）
      const gear = parseGear(t);
      if (gear.devices.length) p.devices = gear.devices;
      if (gear.settings.length) p.settings = gear.settings;
    }
  }
  log(`twitch channels: ${n}`);
}

// チームの公式リンク（Liquipedia のチームページの Infobox：website・twitter・youtube・twitch）
const ytUrl = (v) => /^https?:/.test(v) ? v : "https://www.youtube.com/" + (/^(@|channel\/|c\/|user\/)/.test(v) ? v : "@" + v);
{
  const byWiki = {};
  for (const t of Object.values(teamsOut)) (byWiki[TITLE[t.titleId].wiki] = byWiki[TITLE[t.titleId].wiki] || []).push(t);
  let n = 0;
  for (const [wiki, ts] of Object.entries(byWiki)) {
    const wt = await wikitextMany(wiki, [...new Set(ts.map((t) => t.lpPage.replace(/_/g, " ")))], AGE.roster * 8);
    for (const t of ts) {
      const tx = wt[t.lpPage.replace(/_/g, " ")]?.text || "";
      const ib = (tx.match(/\{\{\s*Infobox team[\s\S]*?\n\}\}/i) || [""])[0];
      if (!ib) continue;
      const get = (k) => ((ib.match(new RegExp("\\|\\s*" + k + "\\s*=\\s*([^\\n|}]*)")) || [])[1] || "").replace(/<!--[\s\S]*?-->/g, "").trim();
      const L = [];
      const web = get("website"); if (/^https?:\/\//.test(web)) L.push({ label: "公式サイト", url: web });
      const yt = get("youtube"); if (yt) L.push({ label: "YouTube", url: ytUrl(yt) });
      const tw = get("twitter").replace(/^https?:\/\/(www\.)?(twitter|x)\.com\//i, "").replace(/\/.*/, ""); if (/^\w{1,15}$/.test(tw)) L.push({ label: "X", url: "https://x.com/" + tw });
      const tv = get("twitch").replace(/^https?:\/\/(www\.)?twitch\.tv\//i, "").replace(/\/.*/, ""); if (/^\w{3,25}$/.test(tv)) L.push({ label: "Twitch", url: "https://www.twitch.tv/" + tv });
      if (L.length) { t.links = L; n++; }
    }
  }
  log(`team links: ${n}`);
}

// 手作業のデバイス・感度（tools/devices.json）。ここにある選手は Liquipedia の値より優先する
{
  const M = JSON.parse(await readFile(new URL("./devices.json", import.meta.url), "utf8")).players || {};
  let n = 0;
  for (const p of playersOut) {
    const m = M[p.id]; if (!m) continue;
    const src = { checkedAt: m.source?.checkedAt || null, sourceUrl: m.source?.url || null, sourceLabel: m.source?.label || "出典" };
    if ((m.devices || []).length) p.devices = m.devices.map((d) => ({ ...src, ...d }));
    if ((m.settings || []).length) p.settings = m.settings.map((s) => ({ ...src, ...s }));
    p.gearManual = m.verifiedAt || true;
    n++;
  }
  log(`manual devices: ${n}`);
}

// アイコンの略称：Liquipedia の {{TeamShort}}（大会の表で使われる略称。ZETA・CR・QTD・E36 など）。取れなければ3文字の規則で作る
function short3(name) {
  const w = name.replace(/[^A-Za-z0-9 ]/g, " ").split(/\s+/).filter(Boolean);
  if (!w.length) return name.slice(0, 2);
  if (w.length === 1) return w[0].slice(0, 3).toUpperCase();
  return w.slice(0, 3).map((x) => x[0]).join("").toUpperCase();
}
async function lpShorts(wiki, names) {
  const out = {};
  for (let i = 0; i < names.length; i += 50) {
    const chunk = names.slice(i, i + 50);
    const j = await api(wiki, { action: "expandtemplates", text: chunk.map((n) => "{{TeamShort|" + n + "}}").join("\n@@\n"), prop: "wikitext" }, 7 * 86400);
    const parts = (j?.expandtemplates?.wikitext || "").split("\n@@\n");
    chunk.forEach((n, k) => {
      // <span class="team-template-text">[[ページ|略称]]</span>（ページのないチームは文字だけ）
      const m = (parts[k] || "").match(/team-template-text">(?:\[\[(?:[^\]|]*\|)?([^\]]+)\]\]|([^<]+))/);
      const tok = ((m && (m[1] || m[2])) || "").replace(/∞/g, "").trim();
      if (tok && tok.length <= 5 && tok.toLowerCase() !== n.toLowerCase()) out[n] = tok.toUpperCase();
      else if (tok && tok.length <= 4) out[n] = tok.toUpperCase();
    });
  }
  return out;
}
{
  const byWiki = {};
  const add = (titleId, name) => { const w = TITLE[titleId].wiki; (byWiki[w] = byWiki[w] || new Set()).add(name); };
  for (const t of Object.values(teamsOut)) if (!LINEUP.teams[t.id]?.shortFixed) add(t.titleId, t.name);
  for (const a of Object.values(amateurs)) add(a.titleId, a.name);
  const got = {};
  for (const [w, set] of Object.entries(byWiki)) Object.assign(got, Object.fromEntries(Object.entries(await lpShorts(w, [...set])).map(([k, v]) => [w + "|" + k, v])));
  let n = 0;
  for (const t of Object.values(teamsOut)) { if (LINEUP.teams[t.id]?.shortFixed) continue; const s = got[TITLE[t.titleId].wiki + "|" + t.name]; if (s) { t.short = s; n++; } else t.short = short3(t.name); }
  for (const a of Object.values(amateurs)) { const s = got[TITLE[a.titleId].wiki + "|" + a.name]; a.short = s || (a.short && a.short.length <= 4 ? a.short.toUpperCase() : short3(a.name)); }
  log(`short names: Liquipedia ${n} / 規則 ${Object.keys(teamsOut).length - n}`);
}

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
  amateurs: Object.values(amateurs).map((a) => {
    // 最後に試合をした日（日本時間の日付）。一覧に出すかは画面側で「今シーズンに出たか」で決める
    const lastTs = matches.reduce((t, m) => (m.a === a.id || m.b === a.id || (m.lobby || []).some((o) => o.s === a.id) ? Math.max(t, m.ts) : t), 0);
    const last = lastTs ? new Date((lastTs + 9 * 3600) * 1000).toISOString().slice(0, 10) : null;
    // 本戦に出た／2つ以上の大会に出たチームは「活動中」として簡易ページを作る
    const active = a.main || a.roots.size >= 2;
    let members = [];
    if (active) for (const r of a.roots) { const t = pageWikitext[TITLE[a.titleId].wiki + "|" + r]; if (t) { members = membersOf(t, a.name); if (members.length) break; } }
    return { id: a.id, titleId: a.titleId, name: a.name, short: a.short || a.name.slice(0, 4), lpPage: a.lpPage, active, members, events: [...a.roots], last };
  }),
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
// 読み込むファイルに版（?v=）を付け直す（ブラウザの古いキャッシュを使わせないため）
{ const { stamp } = await import("./stamp.mjs"); await stamp(); }
