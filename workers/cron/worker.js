// e推し：毎時の更新を GitHub Actions に頼む Cloudflare Worker（Cron Trigger で動く）。
// GitHub の定期実行（schedule）が動かないことがあるので、こちらから「手動実行」を毎時呼ぶ。
// 必要な Secret：GITHUB_TOKEN（Fine-grained token。Makahou77/eoshi の Actions: Read and write だけ）
const REPO = "Makahou77/eoshi";
const WORKFLOW = "update.yml";

async function dispatch(env) {
  if (!env.GITHUB_TOKEN) return { ok: false, status: 0, reason: "GITHUB_TOKEN がありません" };
  const r = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${WORKFLOW}/dispatches`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.GITHUB_TOKEN}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "eoshi-cron"
    },
    body: JSON.stringify({ ref: "main" })
  });
  return { ok: r.status === 204, status: r.status, reason: r.status === 204 ? "" : (await r.text()).slice(0, 200) };
}

export default {
  async scheduled(event, env, ctx) {
    const res = await dispatch(env);
    console.log("dispatch", JSON.stringify(res));
    if (!res.ok) throw new Error("dispatch failed: " + res.status + " " + res.reason);
  },
  // ブラウザで開いたときは何もしない（誰でも更新を走らせられないように）
  async fetch() {
    return new Response("e推し cron worker", { status: 200 });
  }
};
