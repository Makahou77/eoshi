/*
 * 試合データ（モック用サンプル）
 * ---------------------------------------------
 * いつ開いても「今週の試合」が埋まるよう、表示した日の週の月曜日を基準に
 * 日付を組み立てています（d = 月曜からの日数。負の値は先週、7以上は来週）。
 * a / b は日本チームなら season の team id、海外チームならチーム名そのまま。
 * 本番では Liquipedia から取得した試合を同じ形（start / a / b / bo / score ...）で入れます。
 * 配信先は大会の streams に入れます（URLは実データ取得時に入れる。モックはラベルのみ）。
 *
 * ※ 最後の「DRX vs T1」は日本勢が出ない試合です。サイト側で自動的に除外される
 *   （表示されない）ことを確かめるために入れています。
 */
(function () {
  window.EOSHI = window.EOSHI || {};

  // 大会（Liquipedia の大会ページ単位）。期間・状態は試合の日付から自動で決まります。
  var EVENTS = [
    { id: "vct-pac", titleId: "valorant", leagueId: "vct-pacific", name: "VCT 2026: Pacific Stage（サンプル）", lpPage: null,
      streams: [{ label: "公式配信（YouTube）" }, { label: "公式配信（Twitch）" }] },
    { id: "lcp", titleId: "lol", leagueId: "lcp", name: "LCP 2026（サンプル）", lpPage: null,
      streams: [{ label: "公式配信（YouTube）" }] },
    { id: "ljl", titleId: "lol", leagueId: "ljl", name: "LJL 2026（サンプル）", lpPage: null,
      streams: [{ label: "公式配信（YouTube）" }] }
  ];
  window.EOSHI.events = EVENTS;

  var RAW = [
    // ---- 先週 ----
    { d: -6, t: "19:00", title: "valorant", event: "vct-pac", stage: "グループステージ 第2週", a: "zeta", b: "DRX", bo: 3, score: [1, 2] },
    { d: -5, t: "18:00", title: "lol", event: "ljl", stage: "第6節", a: "v3", b: "shg", bo: 1, score: [0, 1] },
    { d: -3, t: "17:00", title: "lol", event: "lcp", stage: "第5週", a: "dfm-lol", b: "GAM Esports", bo: 3, score: [2, 0] },
    { d: -2, t: "16:00", title: "valorant", event: "vct-pac", stage: "グループステージ 第2週", a: "dfm-val", b: "Paper Rex", bo: 3, score: [2, 1] },

    // ---- 今週 ----
    { d: 0, t: "19:00", title: "valorant", event: "vct-pac", stage: "グループステージ 第3週", a: "zeta", b: "Paper Rex", bo: 3, score: [2, 1] },
    { d: 1, t: "17:00", title: "lol", event: "ljl", stage: "第7節", a: "shg", b: "v3", bo: 1, score: [1, 0] },
    { d: 1, t: "20:00", title: "lol", event: "lcp", stage: "第6週", a: "dfm-lol", b: "CTBC Flying Oyster", bo: 3, score: [1, 2] },
    { d: 2, t: "18:00", title: "valorant", event: "vct-pac", stage: "グループステージ 第3週", a: "dfm-val", b: "Gen.G", bo: 3, score: [0, 2] },
    { d: 3, t: "19:00", title: "valorant", event: "vct-pac", stage: "グループステージ 第3週", a: "zeta", b: "dfm-val", bo: 3, score: [2, 0], note: "日本勢対決" },
    { d: 4, t: "18:00", title: "lol", event: "ljl", stage: "第8節", a: "v3", b: "shg", bo: 1, score: [1, 0] },
    { d: 5, t: "15:00", title: "valorant", event: "vct-pac", stage: "グループステージ 第3週", a: "zeta", b: "Gen.G", bo: 3, score: [1, 2] },
    { d: 5, t: "18:00", title: "lol", event: "lcp", stage: "第6週", a: "Team Secret Whales", b: "dfm-lol", bo: 3, score: [0, 2] },
    { d: 6, t: "14:00", title: "valorant", event: "vct-pac", stage: "グループステージ 第3週", a: "dfm-val", b: "T1", bo: 3, score: [2, 1] },

    // ---- 来週 ----
    { d: 8, t: "19:00", title: "valorant", event: "vct-pac", stage: "グループステージ 第4週", a: "zeta", b: "T1", bo: 3 },
    { d: 9, t: "17:00", title: "lol", event: "ljl", stage: "第9節", a: "shg", b: "v3", bo: 1 },
    { d: 10, t: "20:00", title: "lol", event: "lcp", stage: "第7週", a: "dfm-lol", b: "GAM Esports", bo: 3 },
    { d: 12, t: "16:00", title: "valorant", event: "vct-pac", stage: "グループステージ 第4週", a: "DRX", b: "dfm-val", bo: 3 },

    // ---- 日本勢が出ない試合（表示されないことの確認用） ----
    { d: 2, t: "15:00", title: "valorant", event: "vct-pac", stage: "グループステージ 第3週", a: "DRX", b: "T1", bo: 3, score: [2, 0] }
  ];

  function mondayOf(date) {
    var x = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    var dow = (x.getDay() + 6) % 7; // 月=0
    x.setDate(x.getDate() - dow);
    return x;
  }

  window.EOSHI.buildMatches = function (now) {
    var mon = mondayOf(now);
    return RAW.map(function (r, i) {
      var hm = r.t.split(":");
      var start = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + r.d, +hm[0], +hm[1]);
      return {
        id: "m" + i,
        start: start,
        titleId: r.title,
        eventId: r.event,
        stage: r.stage,
        a: r.a,
        b: r.b,
        bo: r.bo,
        score: r.score || null,
        note: r.note || null,
        stream: null
      };
    });
  };
})();
