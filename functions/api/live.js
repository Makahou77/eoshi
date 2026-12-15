// /api/live … 追っている選手のうち、いま Twitch で配信中の人を返す（Cloudflare Pages Functions）
// 対象の選手は自分のサイトの data/generated/live.js から読む（外から好きなチャンネルを調べる用途には使えない）
// 環境変数（Cloudflare Pages の Settings → Variables and Secrets）：TWITCH_CLIENT_ID, TWITCH_CLIENT_SECRET
const TTL = 90; // 秒。この間は同じ答えを返す（Twitch への問い合わせを減らす）

async function appToken(env, cache) {
  const key = new Request("https://cache.local/twitch-token");
  const hit = await cache.match(key);
  if (hit) return (await hit.json()).token;
  const r = await fetch("https://id.twitch.tv/oauth2/token", {
    method: "POST",
    body: new URLSearchParams({ client_id: env.TWITCH_CLIENT_ID, client_secret: env.TWITCH_CLIENT_SECRET, grant_type: "client_credentials" })
  });
  if (!r.ok) throw new Error("token " + r.status);
  const j = await r.json();
  const life = Math.max(60, Math.min(j.expires_in - 600, 86400));
  await cache.put(key, new Response(JSON.stringify({ token: j.access_token }), { headers: { "cache-control": "max-age=" + life } }));
  return j.access_token;
}

async function channels(request, env) {
  const url = new URL("/data/generated/live.js", request.url);
  const r = env.ASSETS ? await env.ASSETS.fetch(url) : await fetch(url);
  const text = await r.text();
  const json = text.slice(text.indexOf("{", text.indexOf("EOSHI.live")), text.lastIndexOf("}") + 1);
  const L = JSON.parse(json);
  const map = {};
  for (const p of L.players || []) if (p.twitch && L.teams[p.teamId]) map[p.twitch] = p.id;
  return map;
}

const json = (body, status = 200, age = TTL) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=" + age } });

export async function onRequestGet({ request, env, waitUntil }) {
  if (!env.TWITCH_CLIENT_ID || !env.TWITCH_CLIENT_SECRET) return json({ ok: false, reason: "not-configured", live: [] }, 200, 300);
  const cache = caches.default;
  const key = new Request(new URL("/api/live", request.url).toString());
  const hit = await cache.match(key);
  if (hit) return hit;
  try {
    const map = await channels(request, env);
    const logins = Object.keys(map);
    const token = await appToken(env, cache);
    const live = [];
    for (let i = 0; i < logins.length; i += 100) {
      const q = new URLSearchParams();
      q.set("first", "100");
      for (const l of logins.slice(i, i + 100)) q.append("user_login", l);
      const r = await fetch("https://api.twitch.tv/helix/streams?" + q, { headers: { "Client-Id": env.TWITCH_CLIENT_ID, Authorization: "Bearer " + token } });
      if (r.status === 401) await cache.delete(new Request("https://cache.local/twitch-token"));
      if (!r.ok) throw new Error("streams " + r.status);
      for (const s of (await r.json()).data || []) {
        live.push({ player: map[s.user_login.toLowerCase()], login: s.user_login, name: s.user_name, title: s.title, game: s.game_name, viewers: s.viewer_count, startedAt: s.started_at,
          // サムネイルは数分ごとに変わる。{width}x{height} を埋めて、キャッシュよけに時刻を付ける
          thumb: (s.thumbnail_url || "").replace("{width}", "440").replace("{height}", "248") + "?t=" + Math.floor(Date.now() / 300000) });
      }
    }
    // プロフィール画像（配信者本人が Twitch に設定したもの）
    for (let i = 0; i < live.length; i += 100) {
      const q = new URLSearchParams();
      for (const x of live.slice(i, i + 100)) q.append("login", x.login.toLowerCase());
      const r = await fetch("https://api.twitch.tv/helix/users?" + q, { headers: { "Client-Id": env.TWITCH_CLIENT_ID, Authorization: "Bearer " + token } });
      if (!r.ok) break;
      const by = {};
      for (const u of (await r.json()).data || []) by[u.login.toLowerCase()] = u.profile_image_url;
      for (const x of live) if (by[x.login.toLowerCase()]) x.avatar = by[x.login.toLowerCase()];
    }
    const res = json({ ok: true, checkedAt: new Date().toISOString(), live });
    waitUntil(cache.put(key, res.clone()));
    return res;
  } catch (e) {
    return json({ ok: false, reason: String(e.message || e), live: [] }, 200, 30);
  }
}
