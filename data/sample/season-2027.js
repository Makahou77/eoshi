/*
 * 2027シーズンの編成（差し替えの見本）
 * ---------------------------------------------
 * 仕様書の補足（2026-12-14 ピトー調査）より：
 *  ・VALORANT の日本パートナーは ZETA と Crazy Raccoon。DFM は日本予選（Challengers Japan）から
 *  ・LoL は LJL から LCP へ進む形に変わる
 * まだ使っていません（config.js の activeSeason は "2026"）。?season=2027 で確認できます。
 * 選手は未確定のため空。2027年の開幕前に Liquipedia から取得して埋めます。
 */
(function () {
  window.EOSHI = window.EOSHI || {};
  window.EOSHI.seasons = window.EOSHI.seasons || {};
  var base = window.EOSHI.seasons["2026"];

  window.EOSHI.seasons["2027"] = {
    label: "2027シーズン（見本）",
    titles: base.titles,
    leagues: [
      { id: "vct-pacific", titleId: "valorant", name: "VCT Pacific" },
      { id: "vcj", titleId: "valorant", name: "VALORANT Challengers Japan" },
      { id: "lcp", titleId: "lol", name: "LCP" },
      { id: "ljl", titleId: "lol", name: "LJL（LCPへの昇格ルート）" }
    ],
    teams: [
      { id: "zeta", titleId: "valorant", leagueId: "vct-pacific", name: "ZETA DIVISION", short: "ZETA", color: "#d9d9d9", lpPage: "ZETA_DIVISION", history: [] },
      { id: "cr", titleId: "valorant", leagueId: "vct-pacific", name: "Crazy Raccoon", short: "CR", color: "#e5397a", lpPage: "Crazy_Raccoon", history: [] },
      { id: "dfm-val", titleId: "valorant", leagueId: "vcj", name: "DetonatioN FocusMe", short: "DFM", color: "#2f6fdb", lpPage: "DetonatioN_FocusMe", history: [] },
      { id: "dfm-lol", titleId: "lol", leagueId: "lcp", name: "DetonatioN FocusMe", short: "DFM", color: "#2f6fdb", lpPage: "DetonatioN_FocusMe", history: [] },
      { id: "shg", titleId: "lol", leagueId: "ljl", name: "Fukuoka SoftBank HAWKS gaming", short: "SHG", color: "#f2c200", lpPage: "Fukuoka_SoftBank_HAWKS_gaming", history: [] },
      { id: "v3", titleId: "lol", leagueId: "ljl", name: "V3 Esports", short: "V3", color: "#8e44ad", lpPage: "V3_Esports", history: [] }
    ],
    players: []
  };
})();
