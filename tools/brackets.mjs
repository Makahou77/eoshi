// 大会ページの描画済み HTML（トーナメント表・試合一覧）から全試合を読む。
// チームページのないアマチュア同士の試合もここから取れる。
const decode = (s) => s
  .replace(/&#95;/g, "_").replace(/&#160;|&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&#039;/g, "'")
  .replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n));
const text = (s) => decode(s.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();

// 1チーム分（brkts-opponent-entry）
function opponent(html) {
  const name = decode((html.match(/aria-label="([^"]*)"/) || [])[1] || "").trim();
  const short = text((html.match(/<div class="team-shortname">([\s\S]*?)<\/div>/) || [])[1] || "");
  const scoreTxt = text((html.match(/brkts-opponent-score-inner">([\s\S]*?)<\/div>/) || [])[1] || "");
  return {
    name: name || null,
    short: short || null,
    score: /^\d+$/.test(scoreTxt) ? +scoreTxt : null,
    win: /brkts-opponent-win/.test(html)
  };
}

export function parseBracketMatches(html) {
  const out = [];
  const blocks = html.split(/<div class="brkts-match brkts-match-popup-wrapper|<div class="brkts-matchlist-match/).slice(1);
  for (const b of blocks) {
    const ts = +((b.match(/data-timestamp="(\d+)"/) || [])[1] || 0);
    const ents = b.split(/<div class="brkts-opponent-entry(?=[ "])/).slice(1, 3).map((e) => opponent('<div class="brkts-opponent-entry' + e.split(/<div class="brkts-popup/)[0]));
    if (ents.length < 2) continue;
    const popup = b.slice(b.indexOf("brkts-popup") >= 0 ? b.indexOf("brkts-popup") : b.length);
    // 相手のチームページ（赤リンク＝ページなしは除く）
    const pages = [...popup.matchAll(/<div class="match-info-header-opponent[\s\S]*?(?=<div class="match-info-header-(?:scoreholder|opponent)|<div class="brkts-popup-body)/g)]
      .map((m) => { if (/page does not exist/.test(m[0])) return null; const a = m[0].match(/<a href="\/[^/]+\/([^"?#]+)" title="[^"]*">/); return a ? decodeURIComponent(a[1]) : null; });
    const finished = /data-finished="finished"/.test(b) || ents.some((e) => e.win);
    const bo = +((popup.match(/\(Bo(\d)\)/) || [])[1] || 0) || null;
    // 試合ごとのリンク（配信・アーカイブ）
    const links = [...new Set([...popup.matchAll(/href="(https?:\/\/(?:www\.)?(?:twitch\.tv|youtube\.com|youtu\.be)[^"]*)"/g)].map((m) => decode(m[1])))];
    out.push({
      ts: ts || null,
      a: { ...ents[0], page: pages[0] || null },
      b: { ...ents[1], page: pages[1] || null },
      finished, bo, links
    });
  }
  return out;
}
