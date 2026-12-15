/*
 * data/generated/live.js（Liquipedia から自動生成）を、サイトが読む形に組み替える。
 * 編成（どのチームがどのリーグか）は tools/lineup.json のシーズン定義に従う。
 *
 * シーズンはタイトルごとに決まる：
 *   VALORANT は12月の予選から翌年シーズン、LoL は入れ替え戦の時期…と切り替わりが違うため、
 *   live.seasonStarts（タイトル別のシーズン開始日）と今日の日付から、タイトルごとに今のシーズンを選ぶ。
 *   config.js の activeSeason が "auto" のときこの判定を使い、"2027" などを指定すると全タイトルをそのシーズンに固定する。
 */
(function () {
  var L = window.EOSHI && window.EOSHI.live;
  if (!L) return;
  var E = window.EOSHI;
  E.seasons = {};

  function buildSeason(sid, onlyTitle) {
    var s = L.seasons[sid], teams = [], leagues = [];
    s.leagues.forEach(function (lg) {
      if (onlyTitle && lg.title !== onlyTitle) return;
      leagues.push({ id: lg.id, titleId: lg.title, name: lg.name });
      lg.teams.forEach(function (tid) {
        var t = L.teams[tid];
        if (t) teams.push(Object.assign({}, t, { leagueId: lg.id, history: [] }));
      });
    });
    var ids = teams.map(function (t) { return t.id; });
    return {
      leagues: leagues, teams: teams,
      players: L.players.filter(function (p) { return ids.indexOf(p.teamId) >= 0; })
    };
  }
  function label(sid, titleId) {
    var start = L.seasonStarts && L.seasonStarts[sid] && L.seasonStarts[sid][titleId];
    return sid + "シーズン" + (start ? "（" + +start.slice(5, 7) + "/" + +start.slice(8, 10) + "〜）" : "");
  }

  // シーズン固定（?season=2027 など）用
  Object.keys(L.seasons).forEach(function (sid) {
    var b = buildSeason(sid);
    var labels = {}, bySeason = {};
    L.titles.forEach(function (t) { labels[t.id] = label(sid, t.id); bySeason[t.id] = sid; });
    E.seasons[sid] = Object.assign({ label: L.seasons[sid].label, titles: L.titles, titleSeason: bySeason, titleLabels: labels }, b);
  });

  // タイトルごとに今のシーズンを選んだ組み合わせ
  var now = new Date(Date.now() + (new Date().getTimezoneOffset() + 540) * 60000);
  var today = now.getFullYear() + "-" + ("0" + (now.getMonth() + 1)).slice(-2) + "-" + ("0" + now.getDate()).slice(-2);
  var keys = Object.keys(L.seasons).sort();
  var cur = { label: "", titles: L.titles, titleSeason: {}, titleLabels: {}, leagues: [], teams: [], players: [] };
  L.titles.forEach(function (t) {
    var sid = keys[0];
    keys.forEach(function (k) {
      var st = L.seasonStarts && L.seasonStarts[k] && L.seasonStarts[k][t.id];
      if (st && st <= today) sid = k;
    });
    var b = buildSeason(sid, t.id);
    cur.titleSeason[t.id] = sid;
    cur.titleLabels[t.id] = label(sid, t.id);
    cur.leagues = cur.leagues.concat(b.leagues);
    cur.teams = cur.teams.concat(b.teams);
    cur.players = cur.players.concat(b.players);
  });
  cur.label = L.titles.map(function (t) { return t.short + " " + cur.titleSeason[t.id]; }).join(" ／ ");
  E.seasons.auto = cur;

  // アマチュア（チームページのないチーム）。活動中のものだけチームとして扱い、ほかは試合に名前だけ出す
  var AM = {};
  (L.amateurs || []).forEach(function (a) { AM[a.id] = a; });
  var amTeams = (L.amateurs || []).filter(function (a) { return a.active; }).map(function (a) {
    return { id: a.id, titleId: a.titleId, name: a.name, short: a.short, color: "#8a8fa6", kind: "amateur", leagueId: null, lpPage: a.lpPage, members: a.members, last: a.last, history: [] };
  });
  // recent：そのタイトルの今のシーズン（開始日以降）に試合をしたか。チーム一覧にはこれだけ出す（ページと過去の試合は残す）
  Object.keys(E.seasons).forEach(function (k) {
    var S = E.seasons[k];
    S.teams = S.teams.concat(amTeams.map(function (t) {
      var sid = S.titleSeason[t.titleId];
      var start = L.seasonStarts && L.seasonStarts[sid] && L.seasonStarts[sid][t.titleId];
      return Object.assign({}, t, { recent: !start || (!!t.last && t.last >= start) });
    }));
  });
  function side(id) { return AM[id] && !AM[id].active ? AM[id].name : id; }

  E.events = L.events;
  E.fetchedAt = L.fetchedAt;
  E.buildMatches = function () {
    return L.matches.map(function (m, i) {
      return {
        id: "m" + i, start: new Date(m.ts * 1000), titleId: m.titleId, eventId: m.eventId,
        stage: m.stage, a: side(m.a), b: side(m.b), bo: m.bo || null, score: m.score, result: m.result, tier: m.tier, type: m.type,
        streams: m.streams || [], vods: m.vods || [], jpEvent: !!m.jpEvent,
        // バトロワ：1ロビーに20チーム。lobby = [{ s: チーム, p: 順位 }]
        dateOnly: !!m.dateOnly, // 日付だけ分かっていて時刻がない（SFL など）
        br: !!m.br, maps: m.maps || null, end: m.end ? new Date(m.end * 1000) : null, finished: !!m.finished,
        lobby: m.br ? (m.lobby || []).map(function (o) { return { s: side(o.s), p: o.p }; }) : null
      };
    });
  };
})();
