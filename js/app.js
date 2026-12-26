/* e推し モック本体：今週の試合 / ゲーム別 / 大会 / チーム / 選手 / 推し */
(function () {
  "use strict";

  var CFG = window.EOSHI_CONFIG;
  var SEASON = (window.EOSHI.seasons || {})[CFG.activeSeason];
  function seasonLabel(titleId) { return (SEASON.titleLabels && SEASON.titleLabels[titleId]) || SEASON.label; }
  var $app = document.getElementById("app");

  if (!SEASON) {
    $app.innerHTML = '<div class="empty">編成データ「' + CFG.activeSeason + '」が読み込まれていません。data/season-' + CFG.activeSeason + '.js を確認してください。</div>';
    return;
  }

  // ---------- データ索引 ----------
  function index(arr) { var o = {}; arr.forEach(function (x) { o[x.id] = x; }); return o; }
  var TITLES = index(SEASON.titles);
  var LEAGUES = index(SEASON.leagues);
  var TEAMS = index(SEASON.teams);
  // 大谷枠：本人が○（approved: true）した選手だけ
  var OVERSEAS = (window.EOSHI.overseas || [])
    .filter(function (p) { return p.approved === true; })
    .map(function (p) { return Object.assign({ overseas: true, history: [], devices: [], settings: [], changes: [] }, p); });
  var PLAYERS = index(SEASON.players.concat(OVERSEAS));
  var EVENTS = index(window.EOSHI.events || []);
  var FOCUS = null; // いま開いているチームページ（ロビー表示で優先する）

  var OVERSEAS_TEAMS = {};
  OVERSEAS.forEach(function (p) { (OVERSEAS_TEAMS[p.teamName] = OVERSEAS_TEAMS[p.teamName] || []).push(p); });

  function isJp(side) { return !!TEAMS[side]; }
  function lobbyJp(m) { return (m.lobby || []).filter(function (o) { return isJp(o.s); }); }
  function involvesJapan(m) { if (m.br) return m.jpEvent || lobbyJp(m).length > 0; return m.jpEvent || isJp(m.a) || isJp(m.b) || !!OVERSEAS_TEAMS[m.a] || !!OVERSEAS_TEAMS[m.b]; }

  // 表示はすべて日本時間：内部の日付を「JSTの壁時計」に寄せて扱う
  function J(d) { return new Date(d.getTime() + (d.getTimezoneOffset() + 540) * 60000); }
  function ymd(s) { var p = (s || "").split("-"); return p.length === 3 ? new Date(+p[0], +p[1] - 1, +p[2]) : null; }
  var NOW = J(new Date());
  var ALL = (window.EOSHI.buildMatches ? window.EOSHI.buildMatches(new Date()) : [])
    .map(function (m) { m.start = J(m.start); if (m.end) m.end = J(m.end); return m; })
    .filter(function (m) { return !!TITLES[m.titleId]; })
    .sort(function (x, y) { return x.start - y.start; });
  // 日本勢が出る試合だけ表示
  var MATCHES = ALL.filter(involvesJapan);

  // ---------- 推し（localStorage） ----------
  var state = load();
  function load() {
    var d = { teams: [], players: [], title: "all", onlyOshi: false };
    try {
      var v = JSON.parse(localStorage.getItem(CFG.storageKey) || "null");
      if (v) {
        d.teams = (v.teams || []).filter(function (id) { return TEAMS[id]; });
        d.players = (v.players || []).filter(function (id) { return PLAYERS[id]; });
        d.title = TITLES[v.title] ? v.title : "all";
        d.onlyOshi = !!v.onlyOshi;
      }
    } catch (e) { /* 保存不可の環境でも表示は続ける */ }
    return d;
  }
  function save() { try { localStorage.setItem(CFG.storageKey, JSON.stringify(state)); } catch (e) {} }
  function toggle(list, id) {
    var i = state[list].indexOf(id);
    if (i >= 0) state[list].splice(i, 1); else state[list].push(id);
    save();
  }
  function oshiTeamIds() {
    var ids = state.teams.slice();
    state.players.forEach(function (pid) {
      var p = PLAYERS[pid];
      if (p && p.teamId && ids.indexOf(p.teamId) < 0) ids.push(p.teamId);
      if (p && p.overseas && ids.indexOf(p.teamName) < 0) ids.push(p.teamName);
    });
    return ids;
  }
  function isOshiMatch(m) { var ids = oshiTeamIds(); if (m.br) return (m.lobby || []).some(function (o) { return ids.indexOf(o.s) >= 0; }); return ids.indexOf(m.a) >= 0 || ids.indexOf(m.b) >= 0; }

  // ---------- ユーティリティ ----------
  function h(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  var WD = ["日", "月", "火", "水", "木", "金", "土"];
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function md(d) { return (d.getMonth() + 1) + "/" + d.getDate() + "（" + WD[d.getDay()] + "）"; }
  function hm(d) { return pad(d.getHours()) + ":" + pad(d.getMinutes()); }
  function fmtDateTime(d) { return d.getFullYear() + "/" + (d.getMonth() + 1) + "/" + d.getDate() + " " + hm(d); }
  function dayHead(d) {
    var w = d.getDay();
    return '<span class="dnum">' + (d.getMonth() + 1) + "." + pad(d.getDate()) + '</span><span class="dwk' + (w === 6 ? " sat" : w === 0 ? " sun" : "") + '">' + WD[w] + "</span>";
  }
  function dayKey(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function addDays(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
  function mondayOf(d) { var x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); return addDays(x, -((x.getDay() + 6) % 7)); }
  function lpUrl(titleId, page) {
    var t = TITLES[titleId];
    return CFG.source.baseUrl + (t ? t.lpWiki : "") + "/" + encodeURIComponent(page).replace(/%2F/g, "/");
  }
  function titleOk(titleId) { return state.title === "all" || state.title === titleId; }
  function sideOf(m, key) { if (m.br) return (m.lobby || []).some(function (o) { return o.s === key; }) ? 2 : -1; return m.a === key ? 0 : m.b === key ? 1 : -1; }

  function status(m) {
    if (m.br) {
      // バトロワは最後のマップの開始＋30分まで LIVE
      if (NOW < m.start) return "upcoming";
      if (m.end ? NOW < m.end : !m.finished) return "live";
      return "finished";
    }
    if (m.result || m.score) return NOW < m.start ? "upcoming" : "finished";
    if (m.dateOnly) return NOW < addDays(m.start, 1) ? "upcoming" : "finished"; // 時刻が分からないので LIVE にはしない
    var dur = (m.bo || 3) * 50 * 60 * 1000;
    if (NOW < m.start) return "upcoming";
    if (NOW - m.start < dur) return "live";
    return "finished";
  }
  function isDone(m) { return status(m) === "finished"; }

  // 大会の期間と状態（全試合から算出）
  function eventInfo(ev) {
    var ms = ALL.filter(function (m) { return m.eventId === ev.id; });
    var jp = MATCHES.filter(function (m) { return m.eventId === ev.id; });
    var first = ymd(ev.sdate) || (ms[0] && ms[0].start) || null;
    var last = ymd(ev.edate) || (ms.length && ms[ms.length - 1].start) || first;
    var st = !first ? "upcoming" : NOW < first ? "upcoming" : NOW >= addDays(last, 1) ? "finished" : "ongoing";
    var jpTeams = (ev.upcoming || []).filter(isJp);
    jp.forEach(function (m) { (m.br ? (m.lobby || []).map(function (o) { return o.s; }) : [m.a, m.b]).forEach(function (s) { if (isJp(s) && jpTeams.indexOf(s) < 0) jpTeams.push(s); }); });
    return { ev: ev, matches: jp, state: st, first: first, last: last, jpTeams: jpTeams };
  }
  function eventsFor(titleId) {
    return Object.keys(EVENTS).map(function (k) { return eventInfo(EVENTS[k]); })
      .filter(function (x) { return x.jpTeams.length && (!titleId || x.ev.titleId === titleId); }) // 日本勢が出る大会だけ
      .sort(function (a, b) { return (a.first || 0) - (b.first || 0); });
  }

  // ---------- 部品 ----------
  function crest(side, big) {
    var t = TEAMS[side];
    if (t) return '<span class="crest' + (big ? " lg" : "") + (t.short.length > 4 ? " xl-name" : t.short.length > 3 ? " l-name" : "") + '" style="--c:' + h(t.color) + '">' + h(t.short) + "</span>";
    return '<span class="crest ext">' + h(String(side).replace(/[^A-Za-z0-9]/g, "").slice(0, 3).toUpperCase()) + "</span>";
  }
  function sideHtml(side, right, winner) {
    var t = TEAMS[side];
    var cls = "side" + (right ? " right" : "") + (t ? "" : " ext") + (winner ? " winner" : "");
    var name = t ? '<a class="nm" href="#/team/' + h(t.id) + '"><span class="full">' + h(t.name) + '</span><span class="abbr">' + h(t.short) + "</span></a>" : '<span class="nm">' + h(side) + "</span>";
    var ow = OVERSEAS_TEAMS[side] ? ' <span class="jp-flag" title="日本人選手所属">JP</span>' : "";
    return '<div class="' + cls + '">' + crest(side) + name + ow + "</div>";
  }
  function matchCard(m, opts) {
    opts = opts || {};
    var st = status(m);
    var t = TITLES[m.titleId];
    var ev = EVENTS[m.eventId];
    var stLabel = { upcoming: "予定", live: "LIVE", finished: "終了" }[st];
    var scoreHtml, aWin = false, bWin = false;
    if (st === "finished" && m.score) {
      aWin = m.score[0] > m.score[1]; bWin = m.score[1] > m.score[0];
      scoreHtml = '<div class="score"><span class="' + (aWin ? "w" : "") + '">' + m.score[0] + '</span> - <span class="' + (bWin ? "w" : "") + '">' + m.score[1] + "</span></div>";
    } else if (st === "live") {
      scoreHtml = '<div class="score pending">対戦中</div>';
    } else {
      scoreHtml = '<div class="score pending">vs</div>';
    }
    var evName = ev ? '<a href="#/event/' + h(encodeURIComponent(ev.id)) + '">' + h(ev.name) + "</a>" : "";
    return (
      '<article class="match' + (isOshiMatch(m) ? " is-oshi" : "") + '">' +
        '<div class="time">' + (opts.showDate ? '<span class="muted" style="font-size:12px;font-weight:600;white-space:nowrap">' + md(m.start) + "</span><br>" : "") +
          (m.dateOnly ? (st === "finished" ? "" : '<span class="tbd">時刻未定</span>') : hm(m.start)) + '<span class="status ' + st + '">' + stLabel + "</span></div>" +
        "<div>" +
          '<div class="meta"><span class="tag ' + h(m.titleId) + '">' + h(t.short) + "</span>" +
            (opts.hideEvent ? "" : evName) + (m.stage ? (opts.hideEvent ? "" : " ・ ") + h(m.stage) : "") + (m.type ? " ・ " + h(m.type === "Offline" ? "オフライン" : m.type === "Online" ? "オンライン" : m.type) : "") +
            (m.note ? ' <span class="tag note">' + h(m.note) + "</span>" : "") + "</div>" +
          (m.br ? lobbyHtml(m, st) : '<div class="versus">' + sideHtml(m.a, false, aWin) + '<div class="mid">' + scoreHtml + (m.bo ? '<span class="bo">Bo' + h(m.bo) + "</span>" : "") + "</div>" + sideHtml(m.b, true, bWin) + "</div>") + watchRow(m, st) +
        "</div>" +
      "</article>"
    );
  }
  // バトロワのロビー：日本チームを並べ、終わったら順位を出す
  function lobbyHtml(m, st) {
    var jp = lobbyJp(m).slice();
    var ids = oshiTeamIds();
    if (st === "finished") jp.sort(function (x, y) { return (x.p || 99) - (y.p || 99); });
    // 多いときは、推し・このページのチーム・上位を優先して8チームまで
    var MAX = 8;
    if (jp.length > MAX) {
      var pri = jp.filter(function (o) { return o.s === FOCUS || ids.indexOf(o.s) >= 0; });
      var keep = pri.concat(jp.filter(function (o) { return pri.indexOf(o) < 0; }).slice(0, Math.max(0, MAX - pri.length)));
      jp = jp.filter(function (o) { return keep.indexOf(o) >= 0; });
    }
    var rest = (m.lobby || []).length - jp.length;
    var chips = jp.map(function (o) {
      var t = TEAMS[o.s];
      return '<a class="lb-team' + (ids.indexOf(o.s) >= 0 || o.s === FOCUS ? " oshi" : "") + '" href="#/team/' + h(t.id) + '">' + crest(o.s) + '<span class="nm">' + h(t.name) + "</span>" +
        (st === "finished" && o.p ? '<span class="pl' + (o.p <= 3 ? " top" : "") + '">' + o.p + "位</span>" : "") + "</a>";
    }).join("");
    return '<div class="lobby"><div class="lb-head"><span class="lb-kind">BATTLE ROYALE</span>' +
      ((m.lobby || []).length ? h((m.lobby || []).length) + "チーム" : "") + (m.maps ? " ・ " + h(m.maps) + "マップ" : "") +
      (m.end ? " ・ 〜" + hm(m.end) : "") + "</div>" +
      '<div class="lb-teams">' + (chips || '<span class="muted">日本チームは未定</span>') + (rest > 0 && jp.length ? '<span class="lb-rest">ほか' + rest + "チーム</span>" : "") + "</div></div>";
  }
  // 見る場所：試合ごとの配信 → なければ大会の配信。終わった試合はアーカイブ
  function watchLinks(m) {
    var ev = EVENTS[m.eventId];
    return (m.streams && m.streams.length ? m.streams : (ev && ev.streams) || []);
  }
  function watchRow(m, st) {
    if (st === "finished") {
      return m.vods && m.vods.length ? '<div class="watch">' + m.vods.slice(0, 1).map(function (u) { return '<a class="w-btn vod" href="' + h(u) + '" target="_blank" rel="noopener">アーカイブ</a>'; }).join("") + "</div>" : "";
    }
    var ls = watchLinks(m);
    var ev0 = EVENTS[m.eventId];
    if (m.dateOnly && ev0 && ev0.official) ls = ls.concat([{ label: "時刻は公式で", url: ev0.official.url, official: true }]);
    return ls.length ? '<div class="watch">' + ls.map(function (x) { return '<a class="w-btn' + (st === "live" ? " live" : "") + '" href="' + h(x.url) + '" target="_blank" rel="noopener">' + (x.official ? "" : "▶ ") + h(x.label) + "</a>"; }).join("") + "</div>" : "";
  }

  function matchList(list, opts, emptyText) {
    return list.length ? list.map(function (m) { return matchCard(m, opts); }).join("") : '<div class="empty">' + emptyText + "</div>";
  }
  var FLAG_JA = { "Japan": "日本", "South Korea": "韓国", "China": "中国", "Taiwan": "台湾", "Hong Kong": "香港", "Vietnam": "ベトナム", "Philippines": "フィリピン", "Thailand": "タイ", "Indonesia": "インドネシア", "Malaysia": "マレーシア", "Singapore": "シンガポール", "United States": "アメリカ", "Canada": "カナダ", "Australia": "オーストラリア", "Brazil": "ブラジル" };
  function nation(p) { return p.flag ? (FLAG_JA[p.flag] || p.flag) : (p.country === "JP" ? "日本" : "不明"); }
  function isJpPlayer(p) { return p.flag ? p.flag === "Japan" : p.country === "JP"; }
  function flagBadge(p) { return isJpPlayer(p) ? ' <span class="jp-flag">JP</span>' : (p.flag ? ' <span class="nat">' + h(nation(p)) + "</span>" : ""); }

  function oshiBtn(kind, id) {
    var on = state[kind].indexOf(id) >= 0;
    return '<button class="oshi-btn' + (on ? " on" : "") + '" data-oshi="' + kind + '" data-id="' + h(id) + '">' +
      (on ? "推し中" : "＋ 推す") + "</button>";
  }
  // 同じチーム（組織）の、ほかのゲームの部門。名前が同じか、lineup.json の org で同じ組織にしたもの（CRT → Crazy Raccoon）
  function orgOf(t) { return (t.org || t.name || "").toLowerCase(); }
  function orgTeams(t) {
    return Object.keys(TEAMS).map(function (k) { return TEAMS[k]; }).filter(function (x) { return x.kind !== "amateur" && orgOf(x) === orgOf(t); })
      .sort(function (a, b) { return SEASON.titles.map(function (ti) { return ti.id; }).indexOf(a.titleId) - SEASON.titles.map(function (ti) { return ti.id; }).indexOf(b.titleId); });
  }
  function orgBtn(t) {
    var all = orgTeams(t);
    if (all.length < 2) return "";
    var on = all.every(function (x) { return state.teams.indexOf(x.id) >= 0; });
    var names = all.map(function (x) { return TITLES[x.titleId] ? TITLES[x.titleId].short : x.titleId; }).join("・");
    return '<button class="oshi-btn org' + (on ? " on" : "") + '" data-oshiorg="' + h(t.id) + '" title="' + h(names) + '">' +
      (on ? "チーム全体を推し中" : "＋ チーム全体を推す") + '<span class="org-sub">' + h(names) + "</span></button>";
  }
  function sourceNote(titleId, page, label) {
    var s = CFG.source;
    var lic = '<a href="' + s.licenseUrl + '" target="_blank" rel="noopener">' + s.license + "</a>";
    if (!page) return '<p class="src">出典：' + s.name + "（" + lic + "）／この項目はモック用のサンプルで、出典ページはありません。</p>";
    return '<p class="src">出典：<a href="' + h(lpUrl(titleId, page)) + '" target="_blank" rel="noopener">' + s.name + "「" + h(label) + "」</a>（" + lic + "）。内容は必要に応じて編集しています。</p>";
  }
  function teamCard(t) {
    var lg = LEAGUES[t.leagueId];
    var on = state.teams.indexOf(t.id) >= 0;
    return '<a class="card' + (on ? " is-oshi" : "") + '" style="--c:' + h(t.color) + '" href="#/team/' + h(t.id) + '">' + crest(t.id) +
      '<div><div class="t">' + h(t.name) + (on ? ' <span class="star">推し</span>' : "") + '</div><div class="s">' + h(TITLES[t.titleId].short) + " ・ " + h(lg ? lg.name : t.kind === "amateur" ? "チャレンジャー" : "") + "</div></div></a>";
  }
  function playerCard(p) {
    var on = state.players.indexOf(p.id) >= 0;
    var team = TEAMS[p.teamId];
    var sub = (team ? h(team.short) : h(p.teamName || "")) + (p.input ? " ・ " + h(p.input) : "") + " ・ " + h(nation(p));
    return '<a class="card' + (on ? " is-oshi" : "") + '" style="--c:' + h(team ? team.color : "#888") + '" href="#/player/' + h(p.id) + '">' +
      '<span class="avatar sm" style="--c:' + h(team ? team.color : "#888") + '">' + h(p.handle.charAt(0)) + "</span>" +
      '<div><div class="t">' + h(p.handle) + (on ? ' <span class="star">推し</span>' : "") + '</div><div class="s">' + sub + "</div></div></a>";
  }
  function eventCard(info) {
    var ev = info.ev, t = TITLES[ev.titleId];
    var stLabel = { ongoing: "開催中", upcoming: "開催前", finished: "終了" }[info.state];
    var period = info.first ? md(info.first) + "〜" + md(info.last) : "日程未定";
    var next = info.matches.filter(function (m) { return !isDone(m); })[0];
    return '<a class="card event-card" href="#/event/' + h(encodeURIComponent(ev.id)) + '">' +
      '<div style="flex:1;min-width:0"><div class="s"><span class="tag ' + h(ev.titleId) + '">' + h(t.short) + '</span> <span class="ev-state ' + info.state + '">' + stLabel + "</span> " + period + "</div>" +
      '<div class="t">' + h(ev.name) + "</div>" +
      '<div class="s">日本勢：' + info.jpTeams.map(function (id) { return h(TEAMS[id].short); }).join("・") +
      (next ? " ／ 次の試合 " + md(next.start) + " " + hm(next.start) : "") + "</div></div></a>";
  }
  function overseasSection(titleId) {
    var list = OVERSEAS.filter(function (p) { return titleId ? p.titleId === titleId : titleOk(p.titleId); });
    var body = list.length
      ? '<div class="grid">' + list.map(playerCard).join("") + "</div>"
      : '<div class="empty" style="padding:16px">現在、該当する選手はいません。</div>';
    return "<h2>海外で戦う日本人選手</h2>" + body;
  }
  function titleChips() {
    var chips = [{ id: "all", name: "すべて" }].concat(SEASON.titles.map(function (t) { return { id: t.id, name: t.name }; }));
    return '<div class="title-filter">' + chips.map(function (c) {
      return '<button class="chip' + (state.title === c.id ? " on" : "") + '" data-title="' + c.id + '">' + h(c.name) + "</button>";
    }).join("") + "</div>";
  }
  function teamsByLeague(titleId) {
    var html = "";
    SEASON.leagues.filter(function (l) { return l.titleId === titleId; }).forEach(function (l) {
      var teams = SEASON.teams.filter(function (x) { return x.leagueId === l.id; });
      if (!teams.length) return;
      html += '<div class="league-block"><div class="league-name">' + h(l.name) + '<span class="muted" style="font-weight:500">' + teams.length + "チーム</span></div>" +
        '<div class="grid">' + teams.map(teamCard).join("") + "</div></div>";
    });
    return html;
  }

  // 推しの試合が未定のときは、推しが出る次の大会を出す
  function nextOshiEvent() {
    var ids = oshiTeamIds();
    var ev = eventsFor().filter(function (x) { return x.state !== "finished" && x.jpTeams.some(function (t) { return ids.indexOf(t) >= 0; }); })[0];
    if (!ev) return '<div class="muted">予定されている試合はまだありません。</div>';
    var who = ev.jpTeams.filter(function (t) { return ids.indexOf(t) >= 0; }).map(function (t) { return h(TEAMS[t].name); }).join("・");
    return '<a class="next-ev" href="#/event/' + h(encodeURIComponent(ev.ev.id)) + '">' +
      '<span class="next-ev-date">' + (ev.first ? (ev.first.getMonth() + 1) + "." + pad(ev.first.getDate()) : "TBD") + "</span>" +
      '<span class="next-ev-body"><span class="next-ev-who">' + who + " の次の大会</span><b>" + h(ev.ev.name) + "</b>" +
      '<span class="next-ev-sub">' + (ev.first ? md(ev.first) + "〜" + md(ev.last) : "日程未定") + "　試合の組み合わせは未発表</span></span></a>";
  }

  // ---------- 画面：トップ（今週の試合） ----------
  // トップの一番上：配信中・今日の配信（なければ次に配信がある日）
  // ---------- 配信中の選手（/api/live：Cloudflare 側で Twitch を確認） ----------
  var LIVE = null; // null = まだ分からない / 使えない
  var LIVE_TAB = null; // null = まだ選んでいない（推しが配信中なら「推し」、いなければ「すべて」）
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-livetab]");
    if (!b) return;
    LIVE_TAB = b.getAttribute("data-livetab");
    var el = document.getElementById("liveStreamers");
    if (el) el.innerHTML = streamersHtml();
  });
  function streamersHtml() {
    if (!LIVE) return "";
    var ids = state.players;
    var rows = LIVE.map(function (x) { return { x: x, p: PLAYERS[x.player] }; })
      .filter(function (r) { return r.p && TEAMS[r.p.teamId] && titleOk(TEAMS[r.p.teamId].titleId) && (!state.onlyOshi || ids.indexOf(r.p.id) >= 0 || oshiTeamIds().indexOf(r.p.teamId) >= 0); })
      .sort(function (a, b) { return (ids.indexOf(b.p.id) >= 0) - (ids.indexOf(a.p.id) >= 0) || (oshiTeamIds().indexOf(b.p.teamId) >= 0) - (oshiTeamIds().indexOf(a.p.teamId) >= 0) || b.x.viewers - a.x.viewers; });
    if (!rows.length) return "";
    var card = function (r) {
      var t = TEAMS[r.p.teamId], on = ids.indexOf(r.p.id) >= 0, ti = TITLES[t.titleId];
      var yt = r.x.platform === "youtube";
      var tw = r.x.url || "https://www.twitch.tv/" + encodeURIComponent(r.x.login);
      // 画像は Twitch のもの（本人のプロフィール画像・配信のサムネイル）。読めなければゲーム名のタグにする
      var face = r.x.avatar ? '<img class="face" src="' + h(r.x.avatar) + '" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.replaceWith(Object.assign(document.createElement(\'span\'),{className:\'tag ' + h(t.titleId) + '\',textContent:\'' + h(ti.short) + '\'}))">' : '<span class="tag ' + h(t.titleId) + '">' + h(ti.short) + "</span>";
      return '<div class="streamer' + (on ? " is-oshi" : "") + '" style="--c:' + h(t.color) + '">' +
        (r.x.thumb ? '<a class="thumb" href="' + h(tw) + '" target="_blank" rel="noopener"><img src="' + h(r.x.thumb) + '" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentNode.remove()"><span class="live-dot">LIVE</span></a>' : "") +
        '<a class="who" href="#/player/' + h(r.p.id) + '">' + face +
        '<span><span class="t">' + h(r.p.handle) + (on ? ' <span class="star">推し</span>' : "") + '</span><span class="s">' + h(t.name) +
        (r.x.game && ti.name.toLowerCase().indexOf(r.x.game.toLowerCase()) !== 0 && r.x.game.toLowerCase().indexOf(ti.name.toLowerCase()) !== 0 ? " ・ " + h(r.x.game) + "を配信中" : "") + (r.x.viewers ? " ・ " + h(r.x.viewers) + "人" : "") + "</span></span></a>" +
        '<div class="ttl">' + h(r.x.title) + "</div>" +
        '<a class="w-btn live' + (yt ? " yt" : "") + '" href="' + h(tw) + '" target="_blank" rel="noopener">▶ ' + (yt ? "YouTube" : "Twitch") + '</a></div>';
    };
    // タブ：すべて／推し（推し選手と推しチームのメンバー）／VALO 2／Apex 6…。表示は1列の横スクロールだけなので、人数が多くても縦に長くならない
    var isOshi = function (r) { return ids.indexOf(r.p.id) >= 0 || oshiTeamIds().indexOf(r.p.teamId) >= 0; };
    var hasOshi = ids.length || oshiTeamIds().length;
    var nOshi = rows.filter(isOshi).length;
    var tabs = [{ id: "all", short: "すべて", n: rows.length }];
    if (hasOshi) tabs.push({ id: "oshi", short: "推し", n: nOshi });
    SEASON.titles.forEach(function (ti) {
      var n = rows.filter(function (r) { return TEAMS[r.p.teamId].titleId === ti.id; }).length;
      if (n) tabs.push({ id: ti.id, short: ti.short, n: n });
    });
    var tab = LIVE_TAB || (nOshi ? "oshi" : "all");
    if (!tabs.some(function (x) { return x.id === tab; })) tab = "all";
    var shown = tab === "all" ? rows : tab === "oshi" ? rows.filter(isOshi) : rows.filter(function (r) { return TEAMS[r.p.teamId].titleId === tab; });
    var html = '<div class="onair-sub is-live">配信中の選手 <span class="muted">' + rows.length + "人</span></div>" +
      (tabs.length > 2 ? '<div class="st-tabs">' + tabs.map(function (x) {
        var lab = x.id === "all" ? "すべて " : x.id === "oshi" ? '<span class="oshi-mark">推し</span> ' : '<span class="tag ' + h(x.id) + '">' + h(x.short) + "</span> ";
        return '<button type="button" class="st-tab' + (x.id === tab ? " on" : "") + '" data-livetab="' + h(x.id) + '">' + lab + x.n + "</button>";
      }).join("") + "</div>" : "") +
      (shown.length ? '<div class="streamers">' + shown.map(card).join("") + "</div>" : '<div class="onair-empty">推しは今は配信していません</div>');
    return html;
  }
  function fetchLive() {
    if (!window.fetch || location.protocol === "file:") return;
    fetch("/api/live").then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      LIVE = j && j.ok ? j.live : null;
      var el = document.getElementById("liveStreamers");
      if (el) el.innerHTML = streamersHtml();
    }).catch(function () {});
  }
  fetchLive();
  setInterval(fetchLive, 120000);

  function onAirSection() {
    var today = dayKey(NOW);
    var withLinks = MATCHES.filter(function (m) { return titleOk(m.titleId) && watchLinks(m).length && (!state.onlyOshi || isOshiMatch(m)); });
    var live = withLinks.filter(function (m) { return status(m) === "live"; });
    var todays = withLinks.filter(function (m) { return dayKey(m.start) === today && status(m) !== "live"; });
    var card = function (m) { return matchCard(m); };
    var body = "";
    if (live.length) body += '<div class="onair-sub is-live">配信中</div>' + live.map(card).join("");
    if (todays.length) body += '<div class="onair-sub">今日の配信</div>' + todays.map(card).join("");
    if (!body) {
      var nxt = withLinks.filter(function (m) { return m.start > NOW; })[0];
      if (nxt) {
        var same = withLinks.filter(function (m) { return dayKey(m.start) === dayKey(nxt.start); }).slice(0, 6);
        // 今日の配信がない日は、いちばん近い配信の日の試合をそのまま並べる（日付はカードに出る）
        body = '<div class="onair-empty">今日の大会の配信はありません</div><div class="onair-sub">直近の配信予定の試合</div>' + same.map(function (m) { return matchCard(m, { showDate: true }); }).join("");
      } else {
        body = '<div class="onair-empty">配信の予定はまだ出ていません。組み合わせが決まりしだい、ここに出ます。</div>';
      }
    }
    body = '<div id="liveStreamers">' + streamersHtml() + "</div>" + body;
    return '<section class="onair"><div class="onair-head"><span class="onair-badge' + (live.length ? " on" : "") + '">' + (live.length ? "ON AIR" : "TODAY") + '</span><h1>今日の配信</h1><span class="onair-date">' + md(NOW) + "</span></div>" + body + "</section>";
  }

  // 日本チームも配信も絡まない予選の試合（アマチュア同士）は、大会ごとに件数だけまとめる
  function isMinor(m) { return m.jpEvent && (m.br ? !lobbyJp(m).length : !isJp(m.a) && !isJp(m.b)) && !watchLinks(m).length; }
  function dayMatches(list) {
    var minor = {};
    var html = list.filter(function (m) { if (!isMinor(m)) return true; (minor[m.eventId] = minor[m.eventId] || []).push(m); return false; })
      .map(function (m) { return matchCard(m); }).join("");
    Object.keys(minor).forEach(function (eid) {
      var ev = EVENTS[eid], ms = minor[eid];
      html += '<a class="minor-row" href="#/event/' + h(encodeURIComponent(eid)) + '"><span class="tag ' + h(ms[0].titleId) + '">' + h(TITLES[ms[0].titleId].short) + "</span> " +
        h(ev ? ev.name : eid) + '<span class="muted">　ほか ' + ms.length + "試合（配信なし） →</span></a>";
    });
    return html;
  }

  function viewWeek(offset) {
    var mon = addDays(mondayOf(NOW), offset * 7);
    var next = addDays(mon, 7);
    var label = offset === 0 ? "今週の試合" : offset === 1 ? "来週の試合" : offset === -1 ? "先週の試合" : "試合日程";
    var list = MATCHES.filter(function (m) {
      return m.start >= mon && m.start < next && titleOk(m.titleId) && (!state.onlyOshi || isOshiMatch(m));
    });

    var nextOshi = "";
    if (offset === 0 && (state.teams.length || state.players.length)) {
      var nm = MATCHES.filter(function (m) { return !isDone(m) && isOshiMatch(m); })[0];
      nextOshi = '<div class="next-oshi"><div class="label">推しの次の試合</div>' +
        (nm ? matchCard(nm, { showDate: true }) : nextOshiEvent()) + "</div>";
    }

    var ongoing = "";
    if (offset === 0) {
      var allEv = eventsFor().filter(function (x) { return titleOk(x.ev.titleId); });
      var evs = allEv.filter(function (x) { return x.state === "ongoing"; });
      var soon = allEv.filter(function (x) { return x.state === "upcoming"; }).slice(0, 4);
      if (evs.length) ongoing += '<h2>開催中の大会</h2><div class="grid wide">' + evs.map(eventCard).join("") + "</div>";
      if (soon.length) ongoing += '<h2>これからの大会</h2><div class="grid wide">' + soon.map(eventCard).join("") + "</div>";
    }

    var groups = {};
    list.forEach(function (m) { (groups[dayKey(m.start)] = groups[dayKey(m.start)] || []).push(m); });
    var todayKey = dayKey(NOW);
    var days = "";
    for (var i = 0; i < 7; i++) {
      var d = addDays(mon, i), k = dayKey(d);
      if (!groups[k]) continue;
      days += '<section class="day"><div class="day-head">' + dayHead(d) + (k === todayKey ? '<span class="today-badge">TODAY</span>' : "") +
        '<span class="cnt">' + groups[k].length + "試合</span></div>" +
        dayMatches(groups[k]) + "</section>";
    }
    if (!days) {
      days = '<div class="empty" style="margin-top:16px">' +
        (state.onlyOshi ? "この週、推しの試合はありません。" : "この週、日本勢の試合はありません。") +
        (offset === 0 ? "<br>直近の結果とこれからの大会は下に。" : "") + "</div>";
      if (offset === 0) {
        var recent = MATCHES.filter(function (m) { return isDone(m) && titleOk(m.titleId) && (!state.onlyOshi || isOshiMatch(m)); }).reverse().slice(0, 6);
        if (recent.length) days += "<h2>最近の結果</h2>" + recent.map(function (m) { return matchCard(m, { showDate: true }); }).join("");
      }
    }

    $app.innerHTML =
      (offset === 0 ? onAirSection() : "") +
      nextOshi +
      '<div class="week-head" style="margin-top:20px"><div><h1>' + label + '</h1><div class="muted" style="font-size:13px">' +
        md(mon) + " 〜 " + md(addDays(mon, 6)) + " ・ 日本勢が出る試合のみ ・ 日本時間</div></div>" +
        '<div class="week-nav"><a class="btn" href="#/week/' + (offset - 1) + '">← 前の週</a>' +
        (offset !== 0 ? '<a class="btn" href="#/">今週</a>' : "") +
        '<a class="btn" href="#/week/' + (offset + 1) + '">次の週 →</a></div></div>' +
      '<div class="toolbar">' + titleChips() +
        '<label class="toggle"><input type="checkbox" data-only-oshi ' + (state.onlyOshi ? "checked" : "") + "> 推しの試合だけ</label></div>" +
      days +
      ongoing +
      (OVERSEAS.length ? overseasSection() : "");
  }

  // ---------- 画面：ゲーム別トップ ----------
  function viewGame(titleId) {
    var t = TITLES[titleId];
    if (!t) return notFound("ゲーム");
    var evs = eventsFor(titleId);
    var active = evs.filter(function (x) { return x.state !== "finished"; });
    var past = evs.filter(function (x) { return x.state === "finished"; }).reverse();
    var upcoming = MATCHES.filter(function (m) { return m.titleId === titleId && !isDone(m); }).slice(0, 6);
    $app.innerHTML =
      '<section class="game-head" style="--c:' + h(t.color) + '"><span class="tag ' + h(titleId) + '">' + h(t.short) + "</span><h1>" + h(t.name) + ' <span class="season-badge">' + h(seasonLabel(titleId)) + "</span></h1>" +
        '<div class="muted" style="font-size:13px">日本チームが出る大会と試合だけを表示しています</div></section>' +
      "<h2>大会</h2>" +
      (active.length ? '<div class="grid wide">' + active.map(eventCard).join("") + "</div>" : '<div class="empty">開催中・開催予定の大会はありません。</div>') +
      (past.length ? '<details class="fold"><summary><h2>終了した大会 <span class="muted">' + past.length + "件</span></h2></summary><div class=\"grid wide\">" + past.map(eventCard).join("") + "</div></details>" : "") + // 終わった大会は折りたたむ
      "<h2>今後の日程</h2>" + matchList(upcoming, { showDate: true }, "予定されている試合はありません。") +
      "<h2>チーム</h2>" + teamsByLeague(titleId) +
      (OVERSEAS.some(function (p) { return p.titleId === titleId; }) ? overseasSection(titleId) : "");
  }

  // ---------- 画面：大会ページ ----------
  function viewEvent(id) {
    var ev = EVENTS[id];
    if (!ev) return notFound("大会");
    var info = eventInfo(ev), t = TITLES[ev.titleId];
    var stLabel = { ongoing: "開催中", upcoming: "開催前", finished: "終了" }[info.state];
    var groups = {}, order = [];
    info.matches.forEach(function (m) { var k = dayKey(m.start); if (!groups[k]) { groups[k] = []; order.push(k); } groups[k].push(m); });
    var schedule = order.map(function (k) {
      return '<section class="day"><div class="day-head">' + dayHead(groups[k][0].start) + (k === dayKey(NOW) ? '<span class="today-badge">TODAY</span>' : "") + "</div>" +
        groups[k].map(function (m) { return matchCard(m, { hideEvent: true }); }).join("") + "</section>";
    }).join("");
    var streams = (ev.streams || []).map(function (s) {
      return s.url ? '<a class="btn" href="' + h(s.url) + '" target="_blank" rel="noopener">▶ ' + h(s.label) + "</a>"
                   : '<span class="btn disabled" title="URLは実データ取得時に入ります">▶ ' + h(s.label) + "</span>";
    }).join("") + (ev.official ? '<a class="btn" href="' + h(ev.official.url) + '" target="_blank" rel="noopener">' + h(ev.official.label) + " ↗</a>" : "");
    $app.innerHTML =
      '<a class="back" href="#/game/' + h(ev.titleId) + '">← ' + h(t.name) + "</a>" +
      '<section class="hero" style="--c:' + h(t.color) + '"><div class="info">' +
        '<div class="sub"><span class="tag ' + h(ev.titleId) + '">' + h(t.short) + '</span> <span class="ev-state ' + info.state + '">' + stLabel + "</span> " +
        (info.first ? md(info.first) + "〜" + md(info.last) : "日程未定") + "</div>" +
        "<h1>" + h(ev.name) + "</h1>" +
        '<div class="sub">日本勢：' + info.jpTeams.map(function (tid) { return '<a href="#/team/' + h(tid) + '">' + h(TEAMS[tid].name) + "</a>"; }).join("、") + "</div>" +
      "</div></section>" +
      '<h2>配信</h2><div class="stream-row">' + (streams || '<span class="muted">配信先は決まり次第掲載します</span>') + "</div>" +
      "<h2>日程・結果（日本勢の試合）</h2>" + (schedule || '<div class="empty">日本勢の試合はまだ決まっていません。</div>') +
      sourceNote(ev.titleId, ev.lpPage, ev.name);
  }

  // ---------- 画面：チーム一覧 ----------
  function viewTeams() {
    var html = "<h1>チーム</h1><div class='muted' style='font-size:13px'>日本チームのみ掲載 ・ シーズンはタイトルごとに切り替わります</div>" +
      '<div class="toolbar">' + titleChips() + "</div>";
    SEASON.titles.filter(function (t) { return titleOk(t.id); }).forEach(function (t) {
      html += '<h2><a href="#/game/' + t.id + '"><span class="tag ' + t.id + '">' + h(t.short) + "</span> " + h(t.name) + " →</a> <span class=\"muted\" style=\"font-size:12px;font-weight:500\">" + h(seasonLabel(t.id)) + "</span></h2>" + teamsByLeague(t.id);
      var am = SEASON.teams.filter(function (x) { return x.kind === "amateur" && x.titleId === t.id && x.recent; });
      if (am.length) html += '<div class="league-block"><div class="league-name">チャレンジャー <span class="muted" style="font-weight:500">本戦に出た・複数の大会に出たチームのうち、今シーズンに試合をしたチーム</span></div><div class="grid">' + am.map(teamCard).join("") + "</div></div>";
    });
    html += overseasSection();
    $app.innerHTML = html;
  }

  // 大会ごとの勝敗（新しい大会が上）
  function eventRecordTable(teamKey) {
    var per = {}, order = [];
    MATCHES.filter(function (m) { return sideOf(m, teamKey) >= 0 && isDone(m) && m.score; }).forEach(function (m) {
      var s = sideOf(m, teamKey);
      if (!per[m.eventId]) { per[m.eventId] = [0, 0, m.start]; order.push(m.eventId); }
      per[m.eventId][m.score[s] > m.score[1 - s] ? 0 : 1]++;
      per[m.eventId][2] = m.start;
    });
    if (!order.length) return '<div class="empty">記録はまだありません。</div>';
    order.sort(function (a, b) { return per[b][2] - per[a][2]; });
    return '<div class="table-wrap"><table class="rec"><thead><tr><th>大会</th><th>試合の勝敗</th><th>最終試合</th></tr></thead><tbody>' + order.map(function (eid) {
      var ev = EVENTS[eid];
      return "<tr><th>" + (ev ? '<a href="#/event/' + encodeURIComponent(eid) + '">' + h(ev.name) + "</a>" : h(eid)) + "</th><td>" + per[eid][0] + "勝 " + per[eid][1] + "敗</td><td>" + md(per[eid][2]) + "</td></tr>";
    }).join("") + "</tbody></table></div>";
  }
  function teamUpcomingEvents(teamKey) {
    var list = eventsFor().filter(function (x) { return x.state !== "finished" && x.jpTeams.indexOf(teamKey) >= 0; });
    return list.length ? '<h2>出場予定の大会</h2><div class="grid wide">' + list.map(eventCard).join("") + "</div>" : "";
  }

  // ---------- 画面：チームページ ----------
  // バトロワ：直近の順位
  function brRecent(results, id) {
    var ps = results.map(function (m) { var o = (m.lobby || []).filter(function (x) { return x.s === id; })[0]; return o && o.p; }).filter(Boolean);
    return ps.length ? '<div class="sub">直近' + ps.length + "試合の順位：" + ps.map(function (p) { return p + "位"; }).join(" ・ ") + "</div>" : "";
  }
  function viewTeam(id) {
    var t = TEAMS[id];
    if (!t) return notFound("チーム");
    var lg = LEAGUES[t.leagueId], ti = TITLES[t.titleId];
    var roster = SEASON.players.filter(function (p) { return p.teamId === id; });
    var mine = MATCHES.filter(function (m) { return sideOf(m, id) >= 0; });
    var upcoming = mine.filter(function (m) { return !isDone(m); });
    var results = mine.filter(isDone).reverse().slice(0, 5);
    var rec = results.reduce(function (r, m) {
      if (!m.score) return r;
      var s = sideOf(m, id); r[m.score[s] > m.score[1 - s] ? 0 : 1]++; return r;
    }, [0, 0]);
    var hist = (t.history || []);
    FOCUS = id;

    $app.innerHTML =
      '<a class="back" href="#/game/' + h(t.titleId) + '">← ' + h(ti.name) + "</a>" +
      '<section class="hero" style="--c:' + h(t.color) + '">' + crest(id, true) +
        '<div class="info"><h1>' + h(t.name) + '</h1><div class="sub"><span class="tag ' + t.titleId + '">' + h(ti.short) + "</span> " +
        (t.kind === "amateur" ? '<span class="am-badge">チャレンジャー</span> 大会の記録から作ったページです' + (t.recent ? "" : " ・ 今シーズンは試合なし" + (t.last ? "（最後の試合 " + h(t.last.replace(/-/g, "/")) + "）" : "")) : h(lg ? lg.name : "") + " ・ " + h(seasonLabel(t.titleId))) + "</div>" +
        (mine.some(function (m) { return m.br; }) ? brRecent(results, id) : '<div class="sub">直近' + results.length + "試合：" + rec[0] + "勝 " + rec[1] + "敗</div>") + extLinks(t.links || []) + "</div>" +
        '<div class="oshi-btns">' + oshiBtn("teams", id) + orgBtn(t) + "</div></section>" +
      "<h2>所属選手</h2>" +
      (roster.length ? '<div class="grid">' + roster.map(playerCard).join("") + "</div>" :
        t.members && t.members.length ? '<div class="members">' + t.members.map(function (p) { return "<span>" + h(p.handle) + (p.flag === "jp" ? ' <span class="jp-flag">JP</span>' : "") + "</span>"; }).join("") + '</div><p class="small">大会の参加者欄に載ったメンバーです。</p>' :
        '<div class="empty">ロスター情報はまだありません。</div>') +
      "<h2>これからの試合</h2>" + matchList(upcoming, { showDate: true }, "決まっている試合はまだありません。") +
      teamUpcomingEvents(id) +
      "<h2>最近の結果</h2>" + matchList(results, { showDate: true }, "結果はまだありません。") +
      "<h2>出場大会と成績</h2>" + eventRecordTable(id) +
      (hist.length ? "<h2>遍歴</h2>" + '<ol class="timeline">' + hist.map(function (x) { return "<li><span class=\"when\">" + h(x.period) + "</span>" + h(x.text) + "</li>"; }).join("") + "</ol>" : "") +
      sourceNote(t.titleId, t.lpPage, t.name);
  }

  // ---------- 画面：選手ページ ----------
  function srcCell(x) {
    if (!x) return '<td class="unk">—</td><td class="unk">—</td>';
    var src = x.sourceUrl ? '<a href="' + h(x.sourceUrl) + '" target="_blank" rel="noopener">' + h(x.sourceLabel || "出典") + "</a>" : h(x.sourceLabel || "—");
    return "<td>" + h(x.checkedAt || "—") + "</td><td>" + src + "</td>";
  }
  // デバイス：Liquipedia の選手ページに書かれているもの（Apex の入力方式・コントローラー）だけ。推測では埋めない
  // 情報提供のフォーム（Google フォーム）。ゲーム・選手名・所属を入れた状態で開く
  function gearFormLink(p, titleId) {
    var F = CFG.gearForm; if (!F) return "";
    var t = TEAMS[p.teamId], ti = TITLES[titleId];
    var q = [[F.game, ti ? ti.name : ""], [F.player, p.handle], [F.team, t ? t.name : (p.teamName || "")]]
      .filter(function (x) { return x[0] && x[1]; }).map(function (x) { return "entry." + x[0] + "=" + encodeURIComponent(x[1]); }).join("&");
    return '<p class="gear-form"><a href="' + h(F.url + "?usp=pp_url&" + q) + '" target="_blank" rel="noopener">この選手のデバイス・感度の情報を送る ↗</a></p>';
  }
  function deviceBlock(p, titleId) {
    var inp = p.input ? '<dl class="facts"><dt>入力</dt><dd><b class="input-badge">' + h(p.input) + "</b></dd></dl>" : "";
    var dev = (p.devices || []).length ? deviceTable(p, titleId) : "";
    var set = (p.settings || []).length ? "<h3>感度・設定</h3>" + settingTable(p, titleId) : "";
    if (!inp && !dev && !set) return '<div class="empty">まだ情報がありません。</div>' + gearFormLink(p, titleId);
    return inp + dev + set + gearFormLink(p, titleId) + '<p class="small">' + (p.gearManual ? "手作業で調べて載せています（" + h(p.gearManual === true ? "" : p.gearManual.replace(/-/g, "/") + " 確認") + "）。" : "Liquipedia の選手ページに載っているものです。") + '「時点」は出典の情報がいつのものか（古いことがあります）。</p>';
  }
  function amazonLink(q) {
    return "https://www.amazon.co.jp/s?k=" + encodeURIComponent(String(q).replace(/[（(][^）)]*[）)]/g, " ").replace(/\s+/g, " ").trim()) + "&tag=" + encodeURIComponent(CFG.amazonTag);
  }
  function rakutenLink(q) {
    var u = "https://search.rakuten.co.jp/search/mall/" + encodeURIComponent(String(q).replace(/[（(][^）)]*[）)]/g, " ").replace(/\s+/g, " ").trim()) + "/";
    // 楽天アフィリエイトの管理画面が作るリンクと同じ形（/ichiba/ID/?pc=行き先&link_type=hybrid_url）
    return "https://hb.afl.rakuten.co.jp/ichiba/" + encodeURIComponent(CFG.rakutenAffiliateId) + "/?pc=" + encodeURIComponent(u) + "&link_type=hybrid_url";
  }
  // 外部リンク（公式サイト・YouTube・X・Twitch）を小さなボタンで並べる
  function ytUrl(v) { return /^https?:/.test(v) ? v : "https://www.youtube.com/" + (/^(@|channel\/|c\/|user\/)/.test(v) ? v : "@" + v); }
  function extLinks(list) {
    return list.length ? '<div class="ext-links">' + list.map(function (x) { return '<a class="xlink ' + h(x.label === "公式サイト" ? "web" : x.label.toLowerCase()) + '" href="' + h(x.url) + '" target="_blank" rel="noopener">' + h(x.label) + " ↗</a>"; }).join("") + "</div>" : "";
  }
  function playerLinks(p) {
    var L = [];
    if (p.twitch) L.push({ label: "Twitch", url: "https://www.twitch.tv/" + p.twitch });
    if (p.youtube) L.push({ label: "YouTube", url: ytUrl(String(p.youtube).split(/[|\s]/)[0]) });
    return L;
  }
  function deviceTable(p, titleId) {
    var types = (CFG.deviceTypes || {})[titleId] || [];
    var hasAff = false;
    (p.devices || []).forEach(function (x) { if (types.indexOf(x.type) < 0) types = types.concat([x.type]); });
    // 同じ種別が複数（マウスを2つ使い分けなど）のときは全部の行を出す
    var list = [];
    types.forEach(function (type) { (p.devices || []).forEach(function (x) { if (x.type === type) list.push(x); }); });
    var rows = list.map(function (d) {
      var type = d.type;
      var aff = "";
      // 楽天アフィリエイト：設定（data/config.js の rakutenAffiliateId）があれば、製品名で楽天市場を検索するリンクを付ける
      // Amazon アソシエイト：設定（amazonTag）があれば、製品名で Amazon を検索するリンクも付ける
      if (d && (CFG.rakutenAffiliateId || CFG.amazonTag)) {
        var af = Object.assign({}, d.affiliate || {});
        if (!af.rakuten && CFG.rakutenAffiliateId) af.rakuten = rakutenLink(d.product);
        if (!af.amazon && CFG.amazonTag) af.amazon = amazonLink(d.product);
        d = Object.assign({}, d, { affiliate: af });
      }
      // 製品名そのものをリンクにする（Amazon があれば Amazon、なければ楽天）。もう一方は横の小さなボタン。広告なので rel=sponsored と、表の上の PR 表示
      var name = d ? h(d.product) : "";
      if (d && d.affiliate) {
        var A = d.affiliate, main = A.amazon || A.rakuten;
        if (main) {
          hasAff = true;
          name = '<a class="aff-name" href="' + h(main) + '" rel="sponsored noopener" target="_blank">' + name + "</a>";
          if (A.amazon && A.rakuten) aff = ' <a class="aff-shop" href="' + h(A.rakuten) + '" rel="sponsored noopener" target="_blank">楽天</a>';
          else aff = ' <span class="' + (A.amazon ? "aff-amz" : "aff-shop") + ' is-label">' + (A.amazon ? "Amazon" : "楽天") + "</span>";
        }
      }
      return "<tr><th>" + h(type) + "</th>" + (d ? "<td>" + name + aff + "</td>" : '<td class="unk">不明</td>') + srcCell(d) + "</tr>";
    }).join("");
    return (hasAff ? '<p class="pr">PR：このページの商品リンクには広告（アフィリエイト）を含みます。価格は各ストアでご確認ください。' + (CFG.amazonTag ? '<br>Amazonのアソシエイトとして、e推しsportsは適格販売により収入を得ています。' : "") + '</p>' : "") +
      '<div class="table-wrap"><table class="rec"><thead><tr><th>種別</th><th>製品</th><th>時点</th><th>出典</th></tr></thead><tbody>' + rows + "</tbody></table></div>";
  }
  function settingTable(p, titleId) {
    var fields = (CFG.settingFields || {})[titleId] || [];
    (p.settings || []).forEach(function (x) { if (fields.indexOf(x.field) < 0) fields = fields.concat([x.field]); });
    var rows = fields.filter(function (f) { return (p.settings || []).some(function (x) { return x.field === f; }); }).map(function (f) {
      var s = (p.settings || []).filter(function (x) { return x.field === f; })[0];
      return "<tr><th>" + h(f) + "</th>" + (s ? "<td>" + h(s.value) + "</td>" : '<td class="unk">不明</td>') + srcCell(s) + "</tr>";
    }).join("");
    return '<div class="table-wrap"><table class="rec"><thead><tr><th>項目</th><th>値</th><th>時点</th><th>出典</th></tr></thead><tbody>' + rows + "</tbody></table></div>";
  }
  function viewPlayer(id) {
    var p = PLAYERS[id];
    if (!p) return notFound("選手");
    var team = TEAMS[p.teamId];
    var titleId = team ? team.titleId : p.titleId;
    var ti = TITLES[titleId];
    var teamKey = team ? team.id : p.teamName;
    var mine = MATCHES.filter(function (m) { return sideOf(m, teamKey) >= 0; });
    var upcoming = mine.filter(function (m) { return !isDone(m); }).slice(0, 3);

    // 大会成績（チームとしての勝敗を大会ごとに集計）
    var perEvent = {};
    mine.filter(isDone).forEach(function (m) {
      if (!m.score) return;
      var s = sideOf(m, teamKey), r = perEvent[m.eventId] = perEvent[m.eventId] || [0, 0];
      r[m.score[s] > m.score[1 - s] ? 0 : 1]++;
    });
    var evRows = Object.keys(perEvent).map(function (eid) {
      var ev = EVENTS[eid];
      return "<tr><th>" + (ev ? '<a href="#/event/' + h(encodeURIComponent(eid)) + '">' + h(ev.name) + "</a>" : h(eid)) + "</th><td>" + perEvent[eid][0] + "勝 " + perEvent[eid][1] + "敗</td></tr>";
    }).join("");

    var teamLink = team
      ? '<a href="#/team/' + h(team.id) + '">' + h(team.name) + "</a>"
      : h(p.teamName || "—") + (p.overseas ? ' <span class="muted">（海外チーム）</span>' : "");
    var hist = p.history || [];

    $app.innerHTML =
      (team ? '<a class="back" href="#/team/' + h(team.id) + '">← ' + h(team.name) + "</a>" : '<a class="back" href="#/teams">← チーム一覧</a>') +
      '<section class="hero" style="--c:' + h(team ? team.color : "#888") + '">' +
        '<span class="avatar">' + h(p.handle.charAt(0)) + "</span>" +
        '<div class="info"><h1>' + h(p.handle) + flagBadge(p) + "</h1>" +
        '<div class="sub"><span class="tag ' + h(titleId) + '">' + h(ti ? ti.short : "") + "</span> " + teamLink + (p.captain ? " ・ キャプテン" : "") + "</div>" +
        (p.sample ? '<div class="sub">※ モック用の架空選手です</div>' : "") + "</div>" +
        oshiBtn("players", id) + "</section>" +

      "<h2>基本情報</h2>" +
      '<dl class="facts"><dt>所属</dt><dd>' + teamLink + "</dd><dt>国籍</dt><dd>" + h(nation(p)) + "</dd><dt>タイトル</dt><dd>" + h(ti ? ti.name : "不明") + "</dd>" + (playerLinks(p).length ? "<dt>配信</dt><dd>" + extLinks(playerLinks(p)) + "</dd>" : "") + "</dl>" +

      (p.historyFull && hist.length ? "<h2>所属遍歴</h2>" + '<ol class="timeline">' + hist.map(function (x) { return '<li><span class="when">' + h(x.period) + "</span>" + h(x.team) + "</li>"; }).join("") + "</ol>" : "") +

      "<h2>次の試合</h2>" + matchList(upcoming, { showDate: true }, "予定されている試合はありません。") +

      "<h2>大会成績（チーム）</h2>" + eventRecordTable(teamKey) +

      "<h2>デバイス・感度</h2>" + deviceBlock(p, titleId) +

      sourceNote(titleId, p.lpPage, p.handle);
  }

  // ---------- 画面：推し ----------
  function viewOshi() {
    var teams = state.teams.map(function (id) { return TEAMS[id]; }).filter(Boolean);
    var players = state.players.map(function (id) { return PLAYERS[id]; }).filter(Boolean);
    var upcoming = MATCHES.filter(function (m) { return !isDone(m) && isOshiMatch(m); });
    var none = !teams.length && !players.length;
    $app.innerHTML =
      "<h1>推し</h1><div class='muted' style='font-size:13px'>このブラウザに保存されています（ログイン不要・他の端末とは共有されません）</div>" +
      (none
        ? '<div class="empty" style="margin-top:16px">まだ推しがいません。<br>チームや選手のページで「＋ 推す」を押すと、こことトップに次の試合が出ます。<br><br><a class="btn" href="#/teams">チームを見る</a></div>'
        : "<h2>推しチーム</h2>" + (teams.length ? '<div class="grid">' + teams.map(teamCard).join("") + "</div>" : '<div class="empty">なし</div>') +
          "<h2>推し選手</h2>" + (players.length ? '<div class="grid">' + players.map(playerCard).join("") + "</div>" : '<div class="empty">なし</div>') +
          "<h2>推しのこれからの試合</h2>" + matchList(upcoming, { showDate: true }, "予定されている試合はありません。") +
          '<p style="margin-top:24px"><button class="btn" data-clear>推し登録をすべて解除</button></p>');
  }

  function notFound(kind) {
    $app.innerHTML = '<div class="empty">' + kind + 'が見つかりませんでした。編成が変わった可能性があります。<br><br><a class="btn" href="#/">ホームへ</a></div>';
  }

  // ---------- ヘッダー・ルーター ----------
  // 推し色：最初に推したチーム（なければ推し選手の所属チーム）の色をサイトの差し色にする
  function applyOshiColor() {
    var tid = state.teams[0] || (state.players[0] && PLAYERS[state.players[0]] && PLAYERS[state.players[0]].teamId);
    var c = tid && TEAMS[tid] ? TEAMS[tid].color : "#ff2e88";
    var m = c.match(/^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
    var lum = m ? (0.299 * parseInt(m[1], 16) + 0.587 * parseInt(m[2], 16) + 0.114 * parseInt(m[3], 16)) / 255 : 1;
    if (lum < 0.18) { c = "#ff2e88"; lum = 0.5; } // 暗すぎるチーム色は暗い会場で見えないので既定色に
    var root = document.documentElement.style;
    root.setProperty("--oshi", c);
    root.setProperty("--oshi-ink", lum > 0.6 ? "#0b0b0d" : "#ffffff");
  }

  // 最終更新（データを Liquipedia から取った時刻）と、何分前か
  function updatedAt() {
    var el = document.getElementById("updatedAt");
    if (!el || !window.EOSHI.fetchedAt) return;
    var at = new Date(window.EOSHI.fetchedAt);
    var min = Math.max(0, Math.round((Date.now() - at.getTime()) / 60000));
    var ago = min < 60 ? min + "分前" : min < 1440 ? Math.floor(min / 60) + "時間前" : Math.floor(min / 1440) + "日前";
    el.className = "updated" + (min > 180 ? " stale" : "");
    el.innerHTML = "<b>最終更新</b> " + h(fmtDateTime(J(at))) + "（" + ago + "）";
  }

  function renderChrome(r, arg) {
    var navKey = r === "week" ? "week" : r === "oshi" ? "oshi" : r === "teams" ? "teams"
      : r === "game" ? "game-" + arg
      : r === "event" && EVENTS[arg] ? "game-" + EVENTS[arg].titleId
      : r === "team" && TEAMS[arg] ? "game-" + TEAMS[arg].titleId
      : r === "player" && PLAYERS[arg] ? "game-" + (TEAMS[PLAYERS[arg].teamId] || PLAYERS[arg]).titleId : "";
    var nav = document.getElementById("mainNav");
    nav.innerHTML =
      '<a href="#/" data-nav="week">ホーム</a>' +
      SEASON.titles.map(function (t) { return '<a href="#/game/' + t.id + '" data-nav="game-' + t.id + '">' + h(t.short) + "</a>"; }).join("") +
      '<a href="#/teams" data-nav="teams">チーム</a>' +
      '<a href="#/oshi" data-nav="oshi">推し<span class="oshi-count">' + ((state.teams.length + state.players.length) || "") + "</span></a>";
    Array.prototype.forEach.call(nav.querySelectorAll("[data-nav]"), function (a) {
      a.classList.toggle("active", a.getAttribute("data-nav") === navKey);
    });
    applyOshiColor();
    updatedAt();
    document.getElementById("sampleBanner").hidden = !CFG.sampleMode;
    var s = CFG.source;
    document.getElementById("footerCredit").innerHTML =
      '試合・チーム・選手データの出典：<a href="' + s.baseUrl + '" target="_blank" rel="noopener">' + s.name + "</a>（" +
      '<a href="' + s.licenseUrl + '" target="_blank" rel="noopener">' + s.license + "</a>）。e推しは Liquipedia の公式サイトではありません。" +
      (window.EOSHI.fetchedAt ? "<br>データ取得：" + h(fmtDateTime(J(new Date(window.EOSHI.fetchedAt)))) + "（日本時間）" : "");
  }

  var LAST_PV = null; // 同じ画面の描き直し（推しボタンなど）ではページビューを送らない
  function route() {
    var parts = (location.hash.replace(/^#\/?/, "") || "").split("/");
    var r = parts[0] || "week";
    var arg = decodeURIComponent(parts.slice(1).join("/") || "");
    NOW = J(new Date());
    FOCUS = null;
    renderChrome(r, arg);
    if (r === "week") viewWeek(parseInt(parts[1], 10) || 0);
    else if (r === "game") viewGame(arg);
    else if (r === "event") viewEvent(arg);
    else if (r === "teams") viewTeams();
    else if (r === "team") viewTeam(arg);
    else if (r === "player") viewPlayer(arg);
    else if (r === "oshi") viewOshi();
    else notFound("ページ");
    var head = r === "team" && TEAMS[arg] ? TEAMS[arg].name
      : r === "player" && PLAYERS[arg] ? PLAYERS[arg].handle
      : r === "event" && EVENTS[arg] ? EVENTS[arg].name
      : r === "game" && TITLES[arg] ? TITLES[arg].name
      : { week: "", teams: "チーム", oshi: "推し" }[r] || "";
    document.title = (head ? head + "｜" : "") + CFG.siteNameLong + "｜" + CFG.tagline;
    // Google アナリティクス：#/team/cr を /team/cr のページとして数える
    if (typeof gtag === "function" && LAST_PV !== location.hash && (LAST_PV = location.hash) !== null) gtag("event", "page_view", { page_location: location.origin + "/" + location.hash.replace(/^#\/?/, ""), page_title: document.title });
  }

  document.addEventListener("click", function (e) {
    var el = e.target.closest("[data-oshi],[data-oshiorg],[data-title],[data-clear]");
    if (!el) return;
    if (el.hasAttribute("data-oshiorg")) {
      e.preventDefault();
      var all = orgTeams(TEAMS[el.getAttribute("data-oshiorg")]);
      var on = all.every(function (x) { return state.teams.indexOf(x.id) >= 0; });
      all.forEach(function (x) { var i = state.teams.indexOf(x.id); if (on && i >= 0) state.teams.splice(i, 1); if (!on && i < 0) state.teams.push(x.id); });
      save();
    }
    else if (el.hasAttribute("data-oshi")) { e.preventDefault(); toggle(el.getAttribute("data-oshi"), el.getAttribute("data-id")); }
    else if (el.hasAttribute("data-title")) { state.title = el.getAttribute("data-title"); save(); }
    else if (el.hasAttribute("data-clear")) { if (!confirm("推し登録をすべて解除しますか？")) return; state.teams = []; state.players = []; save(); }
    var y = window.scrollY; route(); window.scrollTo(0, y);
  });
  // 商品リンク（広告）が押されたら Google アナリティクスに記録する（affiliate_click_amazon / affiliate_click_rakuten）。auxclick は中クリック
  function trackAff(e) {
    if (e.type === "auxclick" && e.button !== 1) return;
    var el = e.target.closest('a[rel~="sponsored"]');
    if (!el || typeof gtag !== "function") return;
    var name = el.closest("tr") && el.closest("tr").querySelector(".aff-name");
    gtag("event", "affiliate_click_" + (/(^|\.)amazon\./.test(el.hostname) ? "amazon" : "rakuten"), {
      product: (name || el).textContent.slice(0, 100),
      page_location: location.origin + "/" + location.hash.replace(/^#\/?/, "")
    });
  }
  document.addEventListener("click", trackAff);
  document.addEventListener("auxclick", trackAff);
  document.addEventListener("change", function (e) {
    if (e.target.hasAttribute("data-only-oshi")) { state.onlyOshi = e.target.checked; save(); route(); }
  });
  window.addEventListener("hashchange", function () { route(); window.scrollTo(0, 0); });
  route();
})();
