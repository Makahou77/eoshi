// 手作業のデバイス・感度（tools/devices.json）の見直し用。出典ページの更新日が、載せたときより新しい選手を一覧にする。
// 中身は直さない（直すのは人が確認してから）。使い方：node tools/devices-check.mjs
import { readFile } from "node:fs/promises";
const M = JSON.parse(await readFile(new URL("./devices.json", import.meta.url), "utf8")).players || {};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const changed = [], failed = [];
// 選手ごとの出典と、項目ごとに別の出典（devices[].sourceUrl など）の両方を見る
const jobs = [];
for (const [id, m] of Object.entries(M)) {
  const seen = new Map();
  if (m.source?.url) seen.set(m.source.url, m.source.checkedAt);
  for (const x of [...(m.devices || []), ...(m.settings || [])]) if (x.sourceUrl && !seen.has(x.sourceUrl)) seen.set(x.sourceUrl, x.checkedAt);
  for (const [url, checkedAt] of seen) jobs.push({ id, url, checkedAt });
}
for (const { id, url, checkedAt } of jobs) {
  const m = { source: { checkedAt } };
  try {
    const html = await (await fetch(url, { headers: { "User-Agent": "eoshi-manual-check" } })).text();
    const mod = (html.match(/"dateModified":"(\d{4}-\d{2}-\d{2})/) || [])[1];
    if (mod && (!m.source.checkedAt || mod > m.source.checkedAt)) changed.push(`${id}  ${m.source.checkedAt || "?"} → ${mod}  ${url}`);
  } catch (e) { failed.push(`${id}  ${url}  ${e.message}`); }
  await sleep(1500);
}
console.log(changed.length ? "出典が更新されている選手：\n" + changed.join("\n") : "出典の更新はありません（" + Object.keys(M).length + "人・出典" + jobs.length + "件）");
if (failed.length) console.log("読めなかった出典：\n" + failed.join("\n"));
