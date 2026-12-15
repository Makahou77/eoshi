/*
 * e推し サイト設定
 * ---------------------------------------------
 * activeSeason："auto" ならタイトルごとに今のシーズンを自動で選ぶ（VALORANT は12月の予選から翌年、など）。
 * "2026" や "2027" を入れると全タイトルをそのシーズンに固定します。
 * 編成の中身は tools/lineup.json（シーズンごとのリーグとチーム）。2027年の編成は定義済みで、
 * ここを "2027" にするだけで切り替わります（URLに ?season=2027 を付けても試せます）。
 */
window.EOSHI_CONFIG = {
  siteName: "e推し",
  siteNameLong: "e推しsports",
  tagline: "日本の推しの、次の試合が一発で分かる",
  siteUrl: "https://esports.makahou.jp/",
  activeSeason: "auto",

  // 出典（Liquipedia / CC BY-SA 3.0）
  source: {
    name: "Liquipedia",
    baseUrl: "https://liquipedia.net/",
    license: "CC BY-SA 3.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0/deed.ja"
  },

  // 選手ページの「使用デバイス」「設定」の項目（タイトル別）。
  // 各項目は 製品名/値・確認日・出典URL が必須。分からない項目は「不明」と表示する。
  deviceTypes: {
    valorant: ["マウス", "キーボード", "マウスパッド", "ヘッドセット", "モニター"],
    apex: ["コントローラー", "マウス", "キーボード", "マウスパッド", "ヘッドセット", "モニター"],
    overwatch: ["マウス", "キーボード", "マウスパッド", "ヘッドセット", "モニター"],
    sf6: ["アケコン", "コントローラー", "ヘッドセット", "モニター"]
  },
  settingFields: {
    valorant: ["DPI", "ゲーム内感度", "eDPI", "ズーム感度", "ADS感度", "Windows感度", "ポーリングレート", "解像度"],
    apex: ["視点感度（パッド）", "ADS感度（パッド）", "レスポンスカーブ", "視点デッドゾーン", "移動デッドゾーン", "振動", "デッドゾーン（詳細）", "入力範囲の限界", "反応曲線（詳細）", "DPI", "ゲーム内感度", "エイム時感度", "ADS感度", "eDPI", "ポーリングレート", "FOV", "解像度"],
    overwatch: ["DPI", "ゲーム内感度", "eDPI", "ズーム感度", "ポーリングレート", "解像度"],
    sf6: ["操作タイプ", "使用キャラ"]
  },

  // 楽天アフィリエイトID（楽天アフィリエイトの「アフィリエイトID」。リンクに入る公開の値で、秘密ではない）。空ならリンクを出さない
  rakutenAffiliateId: "5af41c15.2fc98928.5af41c16.c78f890d",

  // Amazon アソシエイトのトラッキングID（xxxxx-22 の形。リンクに入る公開の値）。空ならリンクを出さない
  amazonTag: "makahou-22",

  // デバイス・感度の情報提供フォーム（Google フォーム）。番号は各質問の entry ID（事前入力に使う）
  gearForm: {
    url: "https://docs.google.com/forms/d/e/1FAIpQLSfG5CJgFJu9Nk2E23ljrR8lpIbO8GNrGnmi29RvCp_ZOnUdlg/viewform",
    game: "944451397", player: "1519107294", team: "2009545352"
  },

  // モック表示中は true（公開時に false）
  sampleMode: false, // true で「試作版」の表示を出す

  // 推し登録の保存先（ブラウザの localStorage のみ・ログインなし）
  storageKey: "eoshi:v1"
};

// URLの ?season=XXXX で編成を一時的に切り替え（確認用）
(function () {
  var m = location.search.match(/[?&]season=(\d{4})/);
  if (m) window.EOSHI_CONFIG.activeSeason = m[1];
})();
