/*
 * 2026シーズンの編成データ（タイトル・リーグ・チーム・選手）
 * ---------------------------------------------
 * ・日本チーム／日本人選手だけを登録します。対戦相手の海外チームは登録しません。
 * ・チーム名は実在チーム、選手・遍歴はモック用の架空データです（sample: true）。
 *   本番では tools/fetch-liquipedia.mjs で取得した内容に置き換えます。
 * ・lpPage は Liquipedia のページ名（出典リンクに使います）。
 *
 * 選手の devices / settings / changes は手で登録する欄です（最初は空で公開）。
 *   devices:  [{ type: "マウス", product: "製品名", checkedAt: "2026-12-01", sourceUrl: "https://...", sourceLabel: "本人の配信",
 *                affiliate: { amazon: "https://...", rakuten: "https://..." } }]
 *   settings: [{ field: "DPI", value: "800", checkedAt: "...", sourceUrl: "...", sourceLabel: "..." }]
 *   changes:  [{ date: "2026-11", text: "大会前に感度を 0.35 → 0.32 に変更", sourceUrl: "..." }]
 */
(function () {
  window.EOSHI = window.EOSHI || {};
  window.EOSHI.seasons = window.EOSHI.seasons || {};

  function squad(teamId, teamName, list) {
    return list.map(function (p) {
      return {
        id: teamId + "-" + p[0].toLowerCase(),
        teamId: teamId,
        handle: p[0],
        role: p[1],
        country: "JP",
        history: [{ period: (p[2] || "2025") + "〜", team: teamName }].concat(p[3] ? [{ period: p[3], team: p[4] }] : []),
        devices: [],
        settings: [],
        changes: [],
        lpPage: null,        // 架空選手のため出典ページなし
        sample: true
      };
    });
  }

  window.EOSHI.seasons["2026"] = {
    label: "2026シーズン",

    titles: [
      { id: "valorant", name: "VALORANT", short: "VAL", lpWiki: "valorant", color: "#ff4655" },
      { id: "lol", name: "League of Legends", short: "LoL", lpWiki: "leagueoflegends", color: "#c8aa6e" }
    ],

    leagues: [
      { id: "vct-pacific", titleId: "valorant", name: "VCT Pacific" },
      { id: "lcp", titleId: "lol", name: "LCP" },
      { id: "ljl", titleId: "lol", name: "LJL" }
    ],

    teams: [
      { id: "zeta", titleId: "valorant", leagueId: "vct-pacific", name: "ZETA DIVISION", short: "ZETA", color: "#d9d9d9", lpPage: "ZETA_DIVISION",
        history: [{ period: "2023〜", text: "VCT Pacific パートナーチーム（サンプル）" }, { period: "2022", text: "Masters Reykjavík 3位（サンプル）" }] },
      { id: "dfm-val", titleId: "valorant", leagueId: "vct-pacific", name: "DetonatioN FocusMe", short: "DFM", color: "#2f6fdb", lpPage: "DetonatioN_FocusMe",
        history: [{ period: "2023〜", text: "VCT Pacific パートナーチーム（サンプル）" }] },
      { id: "dfm-lol", titleId: "lol", leagueId: "lcp", name: "DetonatioN FocusMe", short: "DFM", color: "#2f6fdb", lpPage: "DetonatioN_FocusMe",
        history: [{ period: "2025〜", text: "LCP 参戦（サンプル）" }, { period: "〜2024", text: "LJL 所属（サンプル）" }] },
      { id: "shg", titleId: "lol", leagueId: "ljl", name: "Fukuoka SoftBank HAWKS gaming", short: "SHG", color: "#f2c200", lpPage: "Fukuoka_SoftBank_HAWKS_gaming",
        history: [{ period: "2020〜", text: "LJL 所属（サンプル）" }] },
      { id: "v3", titleId: "lol", leagueId: "ljl", name: "V3 Esports", short: "V3", color: "#8e44ad", lpPage: "V3_Esports",
        history: [{ period: "2018〜", text: "LJL 所属（サンプル）" }] }
    ],

    players: [].concat(
      squad("zeta", "ZETA DIVISION", [["Hayate", "デュエリスト", "2024", "2022〜2023", "（国内チーム・サンプル）"], ["Kiri", "イニシエーター"], ["Sora", "コントローラー"], ["Tsubame", "センチネル"], ["Rin", "フレックス", "2026"]]),
      squad("dfm-val", "DetonatioN FocusMe", [["Akari", "デュエリスト"], ["Ginga", "イニシエーター"], ["Hotaru", "コントローラー"], ["Kagero", "センチネル"], ["Nagi", "フレックス"]]),
      squad("dfm-lol", "DetonatioN FocusMe", [["Iwao", "Top"], ["Mori", "Jungle"], ["Hikaru", "Mid"], ["Yumi", "Bot"], ["Kaze", "Support"]]),
      squad("shg", "Fukuoka SoftBank HAWKS gaming", [["Takumi", "Top"], ["Shin", "Jungle"], ["Ren", "Mid"], ["Kou", "Bot"], ["Mio", "Support"]]),
      squad("v3", "V3 Esports", [["Daichi", "Top"], ["Seiji", "Jungle"], ["Yuu", "Mid"], ["Haru", "Bot"], ["Aoi", "Support"]])
    )
  };

  // 選手1人だけ、デバイス・設定・変更履歴が入った状態の見本（表示確認用のサンプル値）
  var demo = window.EOSHI.seasons["2026"].players.filter(function (p) { return p.id === "zeta-hayate"; })[0];
  demo.devices = [
    { type: "マウス", product: "（サンプル）軽量ワイヤレスマウス", checkedAt: "2026-11-20", sourceLabel: "本人の配信（サンプル）", sourceUrl: null, affiliate: { amazon: "#", rakuten: "#" } }
  ];
  demo.settings = [
    { field: "DPI", value: "800", checkedAt: "2026-11-20", sourceLabel: "本人の配信（サンプル）", sourceUrl: null }
  ];
  demo.changes = [
    { date: "2026-11", text: "（サンプル）大会前にゲーム内感度を変更" }
  ];
})();
