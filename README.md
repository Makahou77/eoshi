# e推し（e推しsports）モック

日本チーム／日本人選手に絞った eスポーツ日程・選手データサイトのモック。
置き場所の想定：`https://esports.makahou.jp/`（静的ファイルのみ・サーバー処理なし）

## 見る

```
node tools/serve.mjs
```
→ http://localhost:5178/ （`index.html` を直接開いても動きます）

## 画面

| URL | 内容 |
|---|---|
| `#/` | トップ：推しの次の試合／今週の試合（日本勢のみ・タイトル絞り込み・推しだけ）／開催中の大会 |
| `#/week/1` `#/week/-1` | 来週・先週 |
| `#/game/valorant` `#/game/apex` など | ゲーム別トップ：大会一覧・今後の日程・チーム一覧 |
| `#/event/valorant%3ARed_Bull%2FHome_Ground%2F2026` | 大会ページ：期間・状態・配信先・日本勢の日程と結果 |
| `#/teams` | チーム一覧＋海外で戦う日本人選手（大谷枠） |
| `#/team/zeta` | チームページ：所属選手・これからの試合・最近の結果・遍歴 |
| `#/player/valorant-absol` | 選手ページ：基本情報・所属と遍歴・次の試合・大会成績・使用デバイス・設定・変更履歴 |
| `#/oshi` | 推し一覧（ブラウザ保存のみ・ログインなし） |

選手ページのデバイス・設定は全項目「確認日」「出典」つき。分からない項目は「不明」（いまは全員空）。

仕様書：Drive「e推し」フォルダ「12-14_イザーク_作って_eスポーツ日程・選手データサイト_仕様とデータ調査」（末尾の v2決定事項・補足が優先）

## データ（本物・Liquipedia）

```
node tools/build-data.mjs            # キャッシュ（tools/.cache）があれば使う
node tools/build-data.mjs --refresh  # 全部取り直す（parse は30秒に1回なので10分以上かかる）
```
→ `data/generated/live.js` を作る（自動生成・手で直さない）

- 取得は Liquipedia の MediaWiki API のみ（LPDB・PandaScore は使わない）。User-Agent の連絡先メールは環境変数 `EOSHI_CONTACT` から読む（ファイルにも公開データにも書かない）
- ロスター：各チームのトップページ（表示済み HTML）の「Active」表
- 試合：VALORANT は `チーム/Matches`。`matchesSince` 以降のみ
- 大会：試合に出てくる大会と、チームページの「Upcoming Tournaments」。名前・期間・配信先は大会ページの Infobox
- 日本勢が出ない試合・大会は表示しない

## 編成の差し替え

- `tools/lineup.json` … チーム一覧と、シーズンごとのリーグ割り当て（2026 / 2027 定義済み）
- リーグに `sources`（Liquipedia の大会ページ名）を書くと、その参加チームから日本のチーム（チームページが location=Japan）を自動で拾う（`tools/league-teams.mjs`）。新しいチームは略称・色を仮で自動登録する。
  - `partnerOnly: true` … パートナー枠だけ（VCT Pacific など）
  - `teams` … 手で必ず入れるチーム ／ `exclude` … 入れないチーム
  - Liquipedia にチームページがないチーム（例：大会用の臨時チーム）は拾えない。ログに「拾えなかった」と出る
- シーズンはタイトルごとに自動で切り替わる（`activeSeason: "auto"`）。そのシーズン年の大会（例 `VCT/2027/...`）が始まった日が開始日。VALORANT は 2026/12/2
- 開始日を手で決めたいときは `lineup.json` のシーズンに `"starts": { "apex": "2027-01-01" }` のように書く
- `?season=2026` などを付けると全タイトルをそのシーズンに固定して表示できる
- `data/overseas.js` … 大谷枠（いまは空。`approved: true` の選手だけ出る）
- `data/sample/` … 最初のモック用サンプル（いまは読み込んでいない）

## 推し登録

`localStorage` の `eoshi:v1` に保存（チーム・選手・タイトル絞り込み・推しだけ表示）。
推し選手を登録すると、その選手の所属チームの試合も「推しの試合」として強調される。

## 公開と自動更新

- GitHub Actions（`.github/workflows/update.yml`）が毎時7分に Liquipedia から取り直し、`data/generated/live.js` をこのリポジトリに保存する。
- Cloudflare Pages はこのリポジトリとつないであり、保存されるたびに自動で公開し直す（ビルドコマンド `sh tools/dist.sh`、出力 `dist`）。
- 手元から push するときは、先に `git pull --rebase`（毎時のデータ更新コミットが入っているため）。

- LoL は 2026/12/15 にやめた（見ないため）。戻すときは git の履歴から lineup.json の lol のタイトル・リーグ・チームを戻す
