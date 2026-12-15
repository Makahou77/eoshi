/*
 * 大谷枠：海外チームに所属する人気日本人選手
 * ---------------------------------------------
 * 判定はリスト制：ピトーが候補を足し（approved: null）、本人が○×する。
 * approved: true の選手だけサイトに出ます（false・null は出ない）。
 *
 * 2026-12-14 時点：VALORANT・LoL とも該当なし（空のまま公開OK）。
 *  ・LoL の Evi は2026年限りで引退発表済み
 *  ・VALORANT の Dep は国内 REJECT 所属（＝通常の日本チームとして扱う）
 *
 * 書式の例：
 * {
 *   id: "ow-example",            // 一意のID
 *   approved: true,              // 本人の○× （true=○ / false=× / null=未判定）
 *   titleId: "valorant",         // valorant / lol
 *   handle: "Example",
 *   role: "デュエリスト",
 *   country: "JP",
 *   teamName: "Paper Rex",       // 所属する海外チーム名（試合データの表記と合わせる）
 *   teamLpPage: "Paper_Rex",
 *   lpPage: "Example",
 *   history: [], devices: [], settings: [], changes: []
 * }
 */
window.EOSHI = window.EOSHI || {};
window.EOSHI.overseas = [];
