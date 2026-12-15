// 手作業用の補助：GAMING CAT の選手ページから、今使っているデバイスの「事実」（種類・製品名）だけを抜き出して下書きを出す。
// 毎時の自動更新では使わない。人が確認して tools/devices.json に入れる。
// 使い方：node tools/gc-extract.mjs <選手ID> <URL> [...]  → 標準出力に JSON
const TYPE = { "マウス": "マウス", "キーボード": "キーボード", "マウスパッド": "マウスパッド", "モニター": "モニター", "ヘッドホン・イヤホン": "ヘッドセット", "ヘッドセット": "ヘッドセット", "マイク": "マイク", "コントローラー": "コントローラー", "アケコン": "アケコン" };
const txt = (s) => s.replace(/<br\s*\/?>/g, " ").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#0?39;/g, "'").replace(/\s+/g, " ").trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function one(id, url) {
  const html = await (await fetch(url, { headers: { "User-Agent": "eoshi-manual-check" } })).text();
  const mod = (html.match(/"dateModified":"(\d{4}-\d{2}-\d{2})/) || [])[1] || null;
  const tb = (html.match(/<table[\s\S]*?<\/table>/) || [""])[0]; // 最初の表＝今の使用デバイス（「過去の使用」は後ろの表）
  const devices = [];
  for (const r of tb.matchAll(/<tr[\s\S]*?<\/tr>/g)) {
    const c = [...r[0].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map((x) => txt(x[1]));
    const ty = TYPE[c[0]]; if (!ty || !c[1]) continue;
    if (!devices.some((d) => d.type === ty)) devices.push({ type: ty, product: c[1] });
  }
  const team = txt((html.match(/players_profile_info[^>]*>\s*<span[^>]*>([\s\S]*?)<\/span>/) || ["", ""])[1]) || null; // サイト上の所属
  return [id, { source: { url, label: "GAMING CAT", checkedAt: mod }, siteTeam: team, devices, settings: [] }];
}
const a = process.argv.slice(2), out = {};
for (let i = 0; i < a.length; i += 2) { const [id, v] = await one(a[i], a[i + 1]); out[id] = v; await sleep(1500); }
console.log(JSON.stringify(out, null, 2));
