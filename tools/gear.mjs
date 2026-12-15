// 選手ページの {{Hardware table}} {{Mouse settings table}} {{Controller settings table}} から、デバイスと感度を取り出す。
// Liquipedia に書かれているものだけ。各項目に「いつ時点か（date=）」と出典（ref=）を付ける。
const tables = (text, name) => {
  const out = [];
  const re = new RegExp("\\{\\{\\s*" + name + "\\s*\\n?([\\s\\S]*?)\\n\\s*\\}\\}", "gi");
  for (const m of text.matchAll(re)) {
    const prm = {};
    for (const p of m[1].matchAll(/\|\s*([a-z0-9_-]+)\s*=([^|\n]*(?:\|[^=\n|]*(?=\n|$))?)/gi)) prm[p[1].toLowerCase()] = p[2].trim();
    const refLine = (m[1].match(/\|\s*ref\s*=([^\n]*)/i) || [])[1] || "";
    let url = (refLine.match(/https?:\/\/[^\s\]|<]+/) || [])[0];
    if (!url) { // <ref name="x"/> の使い回し：同じページの名前付き ref から URL を探す
      const nm = (refLine.match(/name\s*=\s*"?([^"/>]+)"?/) || [])[1];
      if (nm) url = (text.match(new RegExp("<ref name\\s*=\\s*\"?" + nm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\"?\\s*>[^<]*?(https?:\\/\\/[^\\s\\]|<]+)")) || [])[1];
    }
    if (!url && /^https?:/.test(prm.url || "")) url = prm.url;
    prm._url = url || null;
    out.push(prm);
  }
  // いちばん新しい表を使う
  return out.sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
};
const clean = (s) => String(s || "").replace(/\[\[([^\]|]*\|)?([^\]]*)\]\]/g, "$2").replace(/<[^>]*>|'''?|\{\{[^}]*\}\}/g, "").trim();
const label = (url) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return null; } };
const prod = (o, k) => clean([o[k + "-brand"], o[k + "-model"]].filter(Boolean).join(" ") + (o[k + "-desc"] ? "（" + o[k + "-desc"] + "）" : ""));
const num = (s) => { const v = parseFloat(String(s).replace(",", ".")); return isFinite(v) ? v : null; };

export function parseGear(text) {
  const hw = tables(text, "Hardware table")[0];
  const ms = tables(text, "Mouse settings table")[0];
  const cs = tables(text, "Controller settings table")[0];
  const devices = [], settings = [];
  const src = (o) => ({ checkedAt: /^\d{4}-\d{2}-\d{2}$/.test(o.date || "") ? o.date : null, sourceUrl: o._url, sourceLabel: o._url ? label(o._url) : "Liquipedia" });
  const dev = (type, product, o) => { if (product) devices.push({ type, product, ...src(o) }); };
  const set = (field, value, o) => { if (value !== null && value !== undefined && String(value).trim() !== "") settings.push({ field, value: String(value).trim(), ...src(o) }); };
  if (hw) {
    dev("マウス", prod(hw, "mouse"), hw);
    dev("キーボード", prod(hw, "keyboard"), hw);
    dev("ヘッドセット", prod(hw, "headset"), hw);
    const mon = prod(hw, "monitor");
    dev("モニター", mon && (mon + (num(hw["refresh-rate"]) ? "（" + num(hw["refresh-rate"]) + "Hz）" : "")), hw);
    dev("マウスパッド", prod(hw, "pad"), hw);
    dev("コントローラー", prod(hw, "controller"), hw);
    if (num(hw.w) && num(hw.h)) set("解像度", num(hw.w) + "×" + num(hw.h), hw);
  }
  if (ms) {
    if (!devices.some((d) => d.type === "マウス")) dev("マウス", clean([ms.brand, ms.model].filter(Boolean).join(" ")), ms);
    if (!devices.some((d) => d.type === "マウスパッド")) dev("マウスパッド", prod(ms, "pad"), ms);
    const dpi = num(ms.dpi), sens = num(ms.sensitivity);
    set("DPI", dpi, ms);
    set("ゲーム内感度", sens, ms);
    if (dpi && sens) set("eDPI", Math.round(dpi * sens * 100) / 100, ms);
    set("ADS感度", ms.ads, ms);
    set("ズーム感度", ms.zoom, ms);
    set("ポーリングレート", num(ms.polling) ? num(ms.polling) + "Hz" : null, ms);
    set("FOV", ms.fov, ms);
  }
  if (cs) {
    if (!devices.some((d) => d.type === "コントローラー")) dev("コントローラー", clean(cs.controller), cs);
    set("視点感度（パッド）", cs.sensitivity, cs);
    set("ADS感度（パッド）", cs.sensitivityads || cs.ads, cs);
    set("レスポンスカーブ", cs.responsecurve, cs);
    set("視点デッドゾーン", cs.lookdeadzone, cs);
    set("移動デッドゾーン", cs.movementdeadzone, cs);
  }
  return { devices, settings };
}
