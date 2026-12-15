// index.html の css・js・data の読み込みに、ファイルの中身から作った ?v=（版）を付ける。
// Cloudflare 側でブラウザに4時間キャッシュさせているため、版を変えないと古いファイルが使われ続ける。
// tools/build-data.mjs の最後に毎時自動で走る。手で js/css を直したときは node tools/stamp.mjs を実行する。
import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
const root = new URL("../", import.meta.url);
export async function stamp() {
  const f = new URL("index.html", root);
  let html = await readFile(f, "utf8");
  const refs = [...html.matchAll(/(?:src|href)="((?:css|js|data)\/[^"?]+)(?:\?v=[\w]*)?"/g)];
  for (const [, path] of refs) {
    const v = createHash("sha1").update(await readFile(new URL(path, root))).digest("hex").slice(0, 8);
    html = html.replace(new RegExp('((?:src|href)=")' + path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + '(?:\\?v=\\w*)?"'), "$1" + path + "?v=" + v + '"');
  }
  await writeFile(f, html);
  return refs.length;
}
if (import.meta.url === new URL(process.argv[1], "file://").href || process.argv[1]?.endsWith("stamp.mjs")) console.log("stamped", await stamp());
