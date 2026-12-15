// 手作業用の補助：Better Buy の選手記事から、デバイスと感度の「事実」（製品名・数値）だけを抜き出して下書きを出す。
// 毎時の自動更新では使わない。人が確認して tools/devices.json に入れる。
// 使い方：node tools/bb-extract.mjs <選手ID> <記事URL> [<選手ID> <記事URL> ...]  → 標準出力に JSON
const TYPE = [
  [/^マウスパッド/, "マウスパッド"], [/^マウス/, "マウス"], [/^キーボード/, "キーボード"], [/^モニター/, "モニター"],
  [/^(ヘッドホン|ヘッドセット|イヤホン)/, "ヘッドセット"], [/^(コントローラー|PAD|パッド)/i, "コントローラー"],
  [/^(アケコン|レバーレス|アーケードコントローラー)/, "アケコン"], [/^(マイク)/, "マイク"]
];
const FIELD = { "視点感度": "視点感度（パッド）", "視点感度(ADS)": "ADS感度（パッド）", "視点感度（ADS）": "ADS感度（パッド）", "視点操作のデッドゾーン": "視点デッドゾーン", "移動スティックのデッドゾーン": "移動デッドゾーン", "照準感度": "ゲーム内感度", "スコープ感度": "ズーム感度", "Windows感度": "Windows感度", "ズーム感度": "ズーム感度" };
const SETTING_KEYS = /DPI|感度|ポーリング|デッドゾーン|レスポンスカーブ|視野|FOV|操作タイプ|入力|振動/;
const txt = (s) => s.replace(/<[^>]+>/g, "").replace(/&#x[0-9a-f]+;/gi, "").replace(/&amp;/g, "&").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function one(id, url) {
  const html = await (await fetch(url, { headers: { "User-Agent": "eoshi-manual-check" } })).text();
  const mod = ((html.match(/"dateModified":"(\d{4}-\d{2}-\d{2})/) || [])[1]) || null;
  const devices = [];
  for (const m of html.matchAll(/<h3[^>]*>([\s\S]*?)<\/h3>/g)) {
    const t = txt(m[1]); const mm = t.match(/^([^：:]+)[：:]\s*(.+)$/); if (!mm) continue;
    const ty = TYPE.find(([re]) => re.test(mm[1])); if (!ty) continue;
    if (!devices.some((d) => d.type === ty[1])) devices.push({ type: ty[1], product: mm[2] });
  }
  const settings = [];
  for (const tb of html.matchAll(/<table[\s\S]*?<\/table>/g)) {
    const rows = [...tb[0].matchAll(/<tr[\s\S]*?<\/tr>/g)].map((r) => [...r[0].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map((c) => txt(c[1].replace(/<br\s*\/?>/g, " / "))));
    if (!rows.some((r) => SETTING_KEYS.test(r[0] || ""))) continue;
    for (const r of rows) if (r[0] && r[1] && SETTING_KEYS.test(r[0])) settings.push({ field: FIELD[r[0]] || r[0], value: r[1] });
    break; // 最初の感度の表だけ（ビデオ設定・キー設定は載せない）
  }
  const siteTeam = txt((html.match(/>所属<\/t[dh]>\s*<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/) || ["", ""])[1]) || null; // サイト上の所属（古いことがある）
  const siteGame = ((html.match(/<title>【([^】]+)】/) || [])[1]) || null; // 記事のゲーム（別人を拾っていないかの確認用）
  return [id, { source: { url, label: "Better Buy", checkedAt: mod }, siteGame, siteTeam, devices, settings }];
}
const a = process.argv.slice(2), out = {};
for (let i = 0; i < a.length; i += 2) { const [id, v] = await one(a[i], a[i + 1]); out[id] = v; await sleep(1500); }
console.log(JSON.stringify(out, null, 2));
