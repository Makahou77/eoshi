// /api/live … 追っている選手のうち、いま Twitch・YouTube で配信中の人を返す（Cloudflare Pages Functions）
// 対象の選手は自分のサイトの data/generated/live.js から読む（外から好きなチャンネルを調べる用途には使えない）
// 環境変数（Cloudflare Pages の Settings → Variables and Secrets）：
//   TWITCH_CLIENT_ID, TWITCH_CLIENT_SECRET … Twitch（なければ Twitch は調べない）
//   YOUTUBE_API_KEY … YouTube Data API v3（なければ YouTube は調べない）
const TTL = 90; // 秒。この間は同じ答えを返す（Twitch への問い合わせを減らす）
const YT_TTL = 300; // 秒。YouTube の結果はこの間使い回す（API の無料枠 1日10,000 に収めるため）
const YT_FEED_TTL = 600; // 秒。チャンネルごとの新着動画（RSS）を使い回す時間
const YT_ID_TTL = 7 * 86400; // 秒。@ハンドル → チャンネルID・アイコン の対応を使い回す時間
const YT_FETCH_BUDGET = 38; // 1回で外へ取りに行く RSS・チャンネル解決の上限（Cloudflare 無料プランは1回50件まで。Twitch・YouTube API の分を残す）

const cacheKey = (k) => new Request("https://cache.local/" + encodeURIComponent(k));
async function cget(cache, k) { const r = await cache.match(cacheKey(k)); return r ? r.json() : null; }
const cput = (cache, k, v, age) => cache.put(cacheKey(k), new Response(JSON.stringify(v), { headers: { "cache-control": "max-age=" + age } }));

async function appToken(env, cache) {
  const hit = await cget(cache, "twitch-token");
  if (hit) return hit.token;
  const r = await fetch("https://id.twitch.tv/oauth2/token", {
    method: "POST",
    body: new URLSearchParams({ client_id: env.TWITCH_CLIENT_ID, client_secret: env.TWITCH_CLIENT_SECRET, grant_type: "client_credentials" })
  });
  if (!r.ok) throw new Error("token " + r.status);
  const j = await r.json();
  await cput(cache, "twitch-token", { token: j.access_token }, Math.max(60, Math.min(j.expires_in - 600, 86400)));
  return j.access_token;
}

async function players(request, env) {
  const url = new URL("/data/generated/live.js", request.url);
  const r = env.ASSETS ? await env.ASSETS.fetch(url) : await fetch(url);
  const text = await r.text();
  const L = JSON.parse(text.slice(text.indexOf("{", text.indexOf("EOSHI.live")), text.lastIndexOf("}") + 1));
  return (L.players || []).filter((p) => L.teams[p.teamId]);
}

async function twitchLive(ps, env, cache) {
  const map = {};
  for (const p of ps) if (p.twitch) map[p.twitch] = p.id;
  const logins = Object.keys(map);
  const token = await appToken(env, cache);
  const H = { "Client-Id": env.TWITCH_CLIENT_ID, Authorization: "Bearer " + token };
  const live = [];
  for (let i = 0; i < logins.length; i += 100) {
    const q = new URLSearchParams();
    q.set("first", "100");
    for (const l of logins.slice(i, i + 100)) q.append("user_login", l);
    const r = await fetch("https://api.twitch.tv/helix/streams?" + q, { headers: H });
    if (r.status === 401) await cache.delete(cacheKey("twitch-token"));
    if (!r.ok) throw new Error("streams " + r.status);
    for (const s of (await r.json()).data || []) {
      live.push({ platform: "twitch", player: map[s.user_login.toLowerCase()], login: s.user_login, name: s.user_name, title: s.title, game: s.game_name, viewers: s.viewer_count, startedAt: s.started_at,
        url: "https://www.twitch.tv/" + s.user_login,
        // サムネイルは数分ごとに変わる。{width}x{height} を埋めて、キャッシュよけに時刻を付ける
        thumb: (s.thumbnail_url || "").replace("{width}", "440").replace("{height}", "248") + "?t=" + Math.floor(Date.now() / 300000) });
    }
  }
  // プロフィール画像（配信者本人が Twitch に設定したもの）
  for (let i = 0; i < live.length; i += 100) {
    const q = new URLSearchParams();
    for (const x of live.slice(i, i + 100)) q.append("login", x.login.toLowerCase());
    const r = await fetch("https://api.twitch.tv/helix/users?" + q, { headers: H });
    if (!r.ok) break;
    const by = {};
    for (const u of (await r.json()).data || []) by[u.login.toLowerCase()] = u.profile_image_url;
    for (const x of live) if (by[x.login.toLowerCase()]) x.avatar = by[x.login.toLowerCase()];
  }
  return live;
}

// YouTube：①チャンネルID を決める（@ハンドルは API で1回だけ調べて1週間覚える）
// ②チャンネルの新着動画を RSS で見る（API の回数を使わない） ③その動画が今ライブかを videos.list でまとめて確かめる
async function youtubeLive(ps, env, cache) {
  const hit = await cget(cache, "yt-live");
  if (hit) return hit;
  const key = env.YOUTUBE_API_KEY;
  const api = (path, q) => fetch("https://www.googleapis.com/youtube/v3/" + path + "?" + new URLSearchParams({ ...q, key }));
  let budget = YT_FETCH_BUDGET;
  const chans = []; // {player, id, title, avatar}
  // ① チャンネルID
  for (const p of ps) {
    if (!p.youtube) continue;
    const raw = String(p.youtube).replace(/^https?:\/\/(www\.)?youtube\.com\//i, "").split(/[|\s?]/)[0].replace(/\/+$/, "");
    const m = raw.match(/^channel\/(UC[\w-]{22})$/);
    if (m) { chans.push({ player: p.id, id: m[1] }); continue; }
    const handle = "@" + raw.replace(/^(@|c\/|user\/)/, "");
    let c = await cget(cache, "yt-handle:" + handle.toLowerCase());
    if (!c && budget > 0) {
      budget--;
      const r = await api("channels", { part: "id,snippet", forHandle: handle });
      if (!r.ok) throw new Error("yt channels " + r.status);
      const it = ((await r.json()).items || [])[0];
      c = it ? { id: it.id, title: it.snippet.title, avatar: (it.snippet.thumbnails.default || {}).url } : { id: null };
      await cput(cache, "yt-handle:" + handle.toLowerCase(), c, YT_ID_TTL);
    }
    if (c && c.id) chans.push({ player: p.id, id: c.id, title: c.title, avatar: c.avatar });
  }
  const byId = {};
  for (const c of chans) byId[c.id] = c;
  // ② 新着動画（RSS）。取りに行けなかったチャンネルは次の回に回る
  const vids = {}; // videoId -> channelId
  for (const c of chans) {
    let f = await cget(cache, "yt-feed:" + c.id);
    if (!f && budget > 0) {
      budget--;
      const r = await fetch("https://www.youtube.com/feeds/videos.xml?channel_id=" + c.id);
      const x = r.ok ? await r.text() : "";
      f = { v: [...x.matchAll(/<yt:videoId>([\w-]{11})<\/yt:videoId>/g)].slice(0, 3).map((m) => m[1]), title: (x.match(/<title>([^<]*)<\/title>/) || [])[1] || "" };
      await cput(cache, "yt-feed:" + c.id, f, YT_FEED_TTL);
    }
    if (!f) continue;
    if (!c.title && f.title) c.title = f.title.replace(/&amp;/g, "&");
    for (const v of f.v) vids[v] = c.id;
  }
  // ③ ライブ中か（50本ずつ。1回の問い合わせで API 1回分）
  const ids = Object.keys(vids), live = [];
  for (let i = 0; i < ids.length; i += 50) {
    const r = await api("videos", { part: "snippet,liveStreamingDetails", id: ids.slice(i, i + 50).join(",") });
    if (!r.ok) throw new Error("yt videos " + r.status);
    for (const v of (await r.json()).items || []) {
      const d = v.liveStreamingDetails || {};
      if (v.snippet.liveBroadcastContent !== "live" || !d.actualStartTime || d.actualEndTime) continue;
      const c = byId[vids[v.id]];
      live.push({ platform: "youtube", player: c.player, login: v.snippet.channelId, name: v.snippet.channelTitle || c.title, title: v.snippet.title, game: "",
        viewers: Number(d.concurrentViewers || 0), startedAt: d.actualStartTime, url: "https://www.youtube.com/watch?v=" + v.id,
        thumb: ((v.snippet.thumbnails || {}).medium || {}).url || "", avatar: c.avatar || "" });
    }
  }
  await cput(cache, "yt-live", live, YT_TTL);
  return live;
}

const json = (body, status = 200, age = TTL) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=" + age } });

export async function onRequestGet({ request, env, waitUntil }) {
  const tw = env.TWITCH_CLIENT_ID && env.TWITCH_CLIENT_SECRET, yt = env.YOUTUBE_API_KEY;
  if (!tw && !yt) return json({ ok: false, reason: "not-configured", live: [] }, 200, 300);
  const cache = caches.default;
  const key = new Request(new URL("/api/live", request.url).toString());
  const hit = await cache.match(key);
  if (hit) return hit;
  const ps = await players(request, env);
  const errors = [];
  // 片方が失敗しても、もう片方は返す
  const [a, b] = await Promise.all([
    tw ? twitchLive(ps, env, cache).catch((e) => (errors.push("twitch: " + (e.message || e)), [])) : [],
    yt ? youtubeLive(ps, env, cache).catch((e) => (errors.push("youtube: " + (e.message || e)), [])) : []
  ]);
  const res = json({ ok: errors.length < (tw ? 1 : 0) + (yt ? 1 : 0), checkedAt: new Date().toISOString(), errors, live: a.concat(b.filter((y) => !a.some((t) => t.player === y.player))) }, 200, errors.length ? 30 : TTL);
  if (!errors.length) waitUntil(cache.put(key, res.clone()));
  return res;
}
