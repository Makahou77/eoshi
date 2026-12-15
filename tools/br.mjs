// バトロワ（Apex など）の大会ページの wikitext から「ロビーの試合」を読む。
// 1試合 = 同じロビーで続けて遊ぶ数マップ（例：Round 1: A vs B の6マップ）。
// {{Match|... |twitch=..|youtube=..|map1={{Map|date=2026-11-22 17:00 {{Abbr/JST}}|finished=true|...}} ...
//   |opponent1={{TeamOpponent|チーム名|placement=3|...}} ...}}

const TZ = { JST: 9, KST: 9, SGT: 8, CST: 8, HKT: 8, PHT: 8, ICT: 7, WIB: 7, AEDT: 11, AEST: 10, UTC: 0, GMT: 0, CET: 1, CEST: 2, EET: 2, EEST: 3, EST: -5, EDT: -4, CDT: -5, MDT: -6, PST: -8, PDT: -7, BRT: -3 };

// {{ から対応する }} までを返す（入れ子対応）
function template(text, start) {
  let depth = 0, i = start;
  while (i < text.length) {
    if (text.startsWith("{{", i)) { depth++; i += 2; }
    else if (text.startsWith("}}", i)) { depth--; i += 2; if (depth === 0) return text.slice(start, i); }
    else i++;
  }
  return text.slice(start);
}
// 1段目の |key=value を取る（入れ子のテンプレートの中は見ない）
function params(tpl) {
  const body = tpl.slice(2, -2);
  const out = {}, pos = [];
  let depth = 0, cur = "", n = 0;
  const push = () => {
    const m = cur.match(/^\s*([\w-]+)\s*=([\s\S]*)$/);
    if (m) out[m[1]] = m[2].trim(); else pos.push(cur.trim());
    cur = ""; n++;
  };
  for (let i = 0; i < body.length; i++) {
    if (body.startsWith("{{", i) || body.startsWith("[[", i)) { depth++; cur += body.slice(i, i + 2); i++; continue; }
    if ((body.startsWith("}}", i) || body.startsWith("]]", i)) && depth > 0) { depth--; cur += body.slice(i, i + 2); i++; continue; }
    if (body[i] === "|" && depth === 0) { push(); continue; }
    cur += body[i];
  }
  push();
  out._pos = pos;
  return out;
}

function toTs(s) {
  const m = (s || "").match(/(\d{4})-(\d{2})-(\d{2})[ T](\d{1,2}):(\d{2})/);
  if (!m) return null;
  const tz = (s.match(/Abbr\/(\w+)/) || s.match(/\b([A-Z]{3,4})\b\s*$/) || [])[1];
  const off = TZ[tz] ?? 0;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4] - off, +m[5]) / 1000;
}

export function parseBrMatches(text) {
  const out = [];
  // Matchlist の見出し（M1header=...）と、Bracket の直前のコメント（<!-- Grand Final -->）
  const headers = {};
  for (const m of text.matchAll(/\|\s*M(\d+)header\s*=\s*([^\n|]+)/g)) headers["M" + m[1]] = m[2].trim();
  const re = /\|\s*((?:R\d+)?M\d+)\s*=\s*\{\{Match\|/g;
  let m;
  let lastHeader = null, sameCount = 0;
  while ((m = re.exec(text))) {
    const key = m[1];
    const start = text.indexOf("{{Match|", m.index);
    const tpl = template(text, start);
    re.lastIndex = start + tpl.length;
    const p = params(tpl);
    const maps = Object.keys(p).filter((k) => /^map\d+$/.test(k)).sort((a, b) => +a.slice(3) - +b.slice(3))
      .map((k) => { const mp = params(p[k]); return { ts: toTs(mp.date || ""), map: (mp.map || "").trim(), finished: mp.finished === "true" }; })
      .filter((x) => x.ts);
    if (!maps.length) continue;
    const opps = Object.keys(p).filter((k) => /^opponent\d+$/.test(k)).map((k) => {
      const op = params(p[k]);
      return { name: (op._pos[1] || "").replace(/\s+/g, " ").trim(), placement: +op.placement || null };
    }).filter((o) => o.name);
    const before = text.slice(Math.max(0, m.index - 300), m.index);
    const comment = [...before.matchAll(/<!--\s*([^>]*?)\s*-->/g)].pop();
    out.push({
      key,
      header: (() => { const hd = headers[key] || (key.startsWith("R") && comment && comment.index > before.length - 120 ? comment[1] : null); if (hd) { lastHeader = hd; sameCount = 1; return hd; } sameCount++; return lastHeader ? lastHeader + "（ロビー" + sameCount + "）" : null; })(),
      ts: maps[0].ts,
      end: maps[maps.length - 1].ts + 30 * 60,
      maps: maps.length,
      finished: p.finished === "true" || maps.every((x) => x.finished),
      twitch: (p.twitch || "").trim(), youtube: (p.youtube || "").trim(),
      lobby: opps
    });
  }
  return out;
}

// チーム戦の Matchlist / Bracket を wikitext から読む（描画済みの HTML に時刻が入らない大会用。SFL など）
// 時刻がなく日付だけのときは dateOnly: true（ts は日本時間のその日の 0:00）
export function parseTeamMatchesWT(text) {
  const out = [];
  const re = /\|\s*((?:R\d+)?M\d+)\s*=\s*\{\{Match\b/g;
  let m;
  while ((m = re.exec(text))) {
    const start = text.indexOf("{{Match", m.index);
    const tpl = template(text, start);
    re.lastIndex = start + tpl.length;
    const p = params(tpl);
    const side = (k) => {
      const op = p[k] ? params(p[k]) : { _pos: [] };
      const name = (op._pos[1] || "").replace(/\s+/g, " ").trim() || null;
      const sc = op.score === undefined || op.score === "" ? null : +op.score;
      return { name, short: null, score: Number.isFinite(sc) ? sc : null, win: false, page: null };
    };
    const a = side("opponent1"), b = side("opponent2");
    const d = (p.date || "").trim();
    let ts = null, dateOnly = false;
    if (/\d{4}-\d{2}-\d{2}[ T-]+\d{1,2}:\d{2}/.test(d)) ts = toTs(d.replace(/(\d{4}-\d{2}-\d{2})[ T-]+/, "$1 "));
    else if (/^\d{4}-\d{2}-\d{2}$/.test(d)) { ts = Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10), -9) / 1000; dateOnly = true; }
    const w = (p.winner || "").trim();
    if (w === "1") a.win = true; else if (w === "2") b.win = true;
    const links = [];
    if (p.vod) links.push(p.vod);
    out.push({ ts, dateOnly, a, b, finished: !!w || (a.score != null && b.score != null && (a.score || b.score) > 0), bo: null, links, twitch: (p.twitch || "").trim(), youtube: (p.youtube || "").trim() });
  }
  return out;
}
