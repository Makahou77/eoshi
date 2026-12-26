// 静的なページ（プライバシーポリシー・運営者情報）を作る。中身は下の PAGES に書く。
// 使い方：node tools/pages.mjs  → privacy/index.html・about/index.html を書き出す
import { writeFile, mkdir } from "node:fs/promises";
const root = new URL("../", import.meta.url);
const GA = "G-TH9SKZRJH0";
const UPDATED = "2026年12月26日";
const head = (title, desc, path) => `<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title}｜e推しsports</title>
  <meta name="description" content="${desc}">
  <link rel="canonical" href="https://esports.makahou.jp${path}">
  <link rel="icon" href="/img/favicon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="/img/apple-touch-icon.png">
  <script async src="https://www.googletagmanager.com/gtag/js?id=${GA}"></script>
  <script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${GA}');</script>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:ital,wght@0,600;0,700;0,800;1,700;1,800&family=Noto+Sans+JP:wght@400;500;700;900&display=swap">
  <link rel="stylesheet" href="/css/style.css">
  <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-5402282293945110"
       crossorigin="anonymous"></script>
</head>
<body>
  <header class="site-header">
    <div class="wrap header-inner">
      <a class="logo" href="/#/" aria-label="e推し トップへ"><span class="logo-e">e</span><span class="logo-stamp">推</span><span class="logo-shi">し</span><span class="logo-sub">日本の推しの、次の試合。</span></a>
      <nav class="main-nav"><a href="/#/">ホーム</a><a href="/#/teams">チーム</a><a href="/#/oshi">推し</a></nav>
    </div>
  </header>
  <main class="wrap doc">
`;
const foot = `  </main>
  <footer class="site-footer">
    <div class="wrap">
      <p class="small"><a href="/about/">運営者情報・お問い合わせ</a>　<a href="/privacy/">プライバシーポリシー</a></p>
      <p class="small">© e推しsports　esports.makahou.jp</p>
    </div>
  </footer>
</body>
</html>
`;
const PAGES = {
  "privacy/index.html": head("プライバシーポリシー", "e推しsports のプライバシーポリシー（アクセス解析・広告・Cookie・外部サービスの利用について）", "/privacy/") + `
    <h1>プライバシーポリシー</h1>
    <p>e推しsports（以下「当サイト」）は、利用者の情報を次のとおり取り扱います。</p>

    <h2>1. 集める情報</h2>
    <p>当サイトには会員登録やログインはなく、氏名・メールアドレスなどの個人情報を入力していただく場面は、お問い合わせへの返信先を書いていただく場合だけです。当サイトが扱うのは、次の情報だけです。</p>
    <ul>
      <li>アクセス解析ツールが自動で集める情報（下の「2. アクセス解析」）</li>
      <li>広告の表示や、広告のリンクを通じて広告会社が扱う情報（下の「3. 広告」）</li>
      <li>利用者のブラウザの中にだけ保存する「推し」の登録（下の「4. ブラウザに保存する情報」）</li>
      <li>情報提供フォームに書き込まれた内容（下の「6. 情報提供フォーム」）</li>
      <li>お問い合わせフォームに書き込まれた内容（下の「7. お問い合わせフォーム」）</li>
    </ul>

    <h2>2. アクセス解析（Google アナリティクス）</h2>
    <p>当サイトは、サイトの使われ方を知って改善するために、Google LLC の「Google アナリティクス」を使っています。Google アナリティクスは Cookie を使って、見たページ、滞在時間、押した商品リンク、おおよその地域、使っている端末やブラウザの種類などを、個人を特定しない形で集めます。集められた情報は Google のプライバシーポリシーに基づいて管理されます。</p>
    <ul>
      <li><a href="https://policies.google.com/technologies/partner-sites?hl=ja" target="_blank" rel="noopener">Google のサービスを使用するサイトやアプリから収集した情報の Google による使用</a></li>
      <li><a href="https://policies.google.com/privacy?hl=ja" target="_blank" rel="noopener">Google プライバシーポリシー</a></li>
    </ul>
    <p>集めてほしくない場合は、ブラウザの設定で Cookie を無効にするか、<a href="https://tools.google.com/dlpage/gaoptout?hl=ja" target="_blank" rel="noopener">Google アナリティクス オプトアウト アドオン</a>を使ってください。</p>

    <h2>3. 広告（Google AdSense・アフィリエイト）</h2>
    <p>当サイトでは、Google LLC の広告サービス「Google AdSense」による広告を表示することがあります。広告のために、見ているページの URL、IP アドレス、ブラウザや端末の種類、Cookie などの識別子が Google に送られます。</p>
    <p>Google などの第三者配信事業者は、Cookie を使って、利用者が当サイトやほかのサイトを過去に見たときの情報をもとに、広告を配信することがあります。この広告の出し分けは、<a href="https://adssettings.google.com/" target="_blank" rel="noopener">Google の広告設定</a>で止められます。ほかの事業者の分は、<a href="https://optout.aboutads.info/" target="_blank" rel="noopener">www.aboutads.info</a> で止められます。詳しくは <a href="https://policies.google.com/technologies/ads?hl=ja" target="_blank" rel="noopener">Google の広告に関するポリシー</a>をご覧ください。</p>
    <p>選手ページのデバイス（マウス・キーボードなど）の製品名には、商品を紹介する広告のリンクがあります。リンクから商品を購入されると、当サイトに紹介料が入ることがあります。広告のリンクには「PR」と表示しています。</p>
    <ul>
      <li>当サイトは、Amazon.co.jp を宣伝しリンクすることによってサイトが紹介料を獲得できる手段を提供することを目的に設定されたアフィリエイトプログラムである、Amazon アソシエイト・プログラムの参加者です。Amazonのアソシエイトとして、e推しsportsは適格販売により収入を得ています。</li>
      <li>当サイトは、楽天アフィリエイトに参加しています。</li>
    </ul>
    <p>アフィリエイトの広告会社は、リンクのクリックや購入を確かめるために Cookie を使うことがあります。広告会社による情報の扱いは、各社のプライバシーポリシーをご覧ください（<a href="https://www.amazon.co.jp/gp/help/customer/display.html?nodeId=201909010" target="_blank" rel="noopener">Amazon</a>・<a href="https://privacy.rakuten.co.jp/" target="_blank" rel="noopener">楽天</a>）。</p>
    <p>商品の価格や在庫は、各ストアのページでご確認ください。</p>

    <h2>4. ブラウザに保存する情報</h2>
    <p>「推し」に登録したチームや選手、表示の設定は、利用者のブラウザの中（ローカルストレージ）にだけ保存します。当サイトのサーバーには送られません。ブラウザのデータを消すと、登録も消えます。</p>

    <h2>5. 配信中の選手の表示（Twitch・YouTube）</h2>
    <p>「配信中の選手」は、Twitch の API と YouTube API サービスを使って、選手の公開チャンネルがいま配信しているかを調べて表示しています。この仕組みで利用者の情報を集めたり、外部に送ったりすることはありません。</p>
    <ul>
      <li><a href="https://www.youtube.com/t/terms" target="_blank" rel="noopener">YouTube 利用規約</a>・<a href="https://policies.google.com/privacy?hl=ja" target="_blank" rel="noopener">Google プライバシーポリシー</a></li>
      <li><a href="https://www.twitch.tv/p/ja-jp/legal/privacy-notice/" target="_blank" rel="noopener">Twitch プライバシー通知</a></li>
    </ul>
    <p>配信のサムネイルやアイコンの画像は、Twitch・YouTube から直接読み込みます。</p>

    <h2>6. 情報提供フォーム</h2>
    <p>選手のデバイス情報の提供には Google フォームを使っています。フォームには、デバイスの情報と、その根拠となるページの URL だけを書いていただくようにしています。名前やメールアドレスなどの個人情報は書かないでください。いただいた内容は、根拠を確かめたうえでサイトの情報の更新にだけ使います。</p>

    <h2>7. お問い合わせフォーム</h2>
    <p>お問い合わせには Google フォームを使っています。返信先として書かれたメールアドレスなどの連絡先は、そのお問い合わせへの返信にだけ使います。</p>

    <h2>8. 第三者への提供</h2>
    <p>法令に基づく場合を除き、集めた情報を第三者に提供することはありません。</p>

    <h2>9. 改定</h2>
    <p>このポリシーは、必要に応じて変更することがあります。変更後の内容は、このページに載せた時点から有効になります。</p>

    <h2>10. お問い合わせ</h2>
    <p>このポリシーについてのお問い合わせは、<a href="/about/">運営者情報・お問い合わせ</a>のページからお願いします。</p>

    <p class="muted">制定・最終更新：${UPDATED}</p>
` + foot,

  "about/index.html": head("運営者情報・お問い合わせ", "e推しsports の運営者情報、免責事項、著作権、お問い合わせ", "/about/") + `
    <h1>運営者情報・お問い合わせ</h1>

    <h2>e推しsports について</h2>
    <p>日本のチーム・日本人選手が出る eスポーツの試合日程と、いま配信している選手を、まとめて見られる非公式のファンサイトです。「推しの試合の配信を、いつ見ればいいか」が一発で分かることを目指しています。</p>
    <table class="rec about-table"><tbody>
      <tr><th>サイト名</th><td>e推しsports</td></tr>
      <tr><th>URL</th><td>https://esports.makahou.jp/</td></tr>
      <tr><th>運営</th><td>e推しsports 運営</td></tr>
      <tr><th>お問い合わせ</th><td><a href="https://docs.google.com/forms/d/e/1FAIpQLSdKT2M8jNRjuPD3oX910CSSeRCFWoDRAThxAnRjlFwxup1a-w/viewform" target="_blank" rel="noopener">お問い合わせフォーム（Google フォーム）</a><br><span class="muted">掲載内容の誤り・削除のご依頼、サイトの不具合などはこちらから。返信が必要な場合は、フォームに返信先をお書きください。</span></td></tr>
    </tbody></table>

    <h2>データの出典</h2>
    <p>試合・チーム・選手のデータは、<a href="https://liquipedia.net/" target="_blank" rel="noopener">Liquipedia</a> の情報をもとに自動で作っています（<a href="https://creativecommons.org/licenses/by-sa/3.0/deed.ja" target="_blank" rel="noopener">CC BY-SA 3.0</a>）。e推しsports は Liquipedia の公式サイトではありません。</p>
    <p>選手のデバイス・感度は、各ページに出典を示したうえで、解説サイトや公式の情報などから手作業で調べて載せています。</p>

    <h2>免責事項</h2>
    <ul>
      <li>試合の日時・結果・配信先などは、できるだけ正確になるよう毎時更新していますが、内容の正確さや最新であることは保証できません。大会の公式発表もあわせてご確認ください。</li>
      <li>当サイトの情報を使ったことで生じた損害について、当サイトは責任を負いません。</li>
      <li>当サイトからリンクしている外部のサイトの内容については、責任を負いません。</li>
    </ul>

    <h2>商標・著作権について</h2>
    <p>当サイトは、各ゲームの開発・運営会社、大会の主催者、チーム、選手とは関係のない非公式のサイトです。ゲーム名・大会名・チーム名・ロゴなどの商標や著作物は、それぞれの権利者に帰属します。</p>
    <p>掲載内容に問題がある場合は、お問い合わせからご連絡ください。確認のうえ対応します。</p>

    <h2>プライバシーポリシー</h2>
    <p>アクセス解析・広告・Cookie の扱いについては、<a href="/privacy/">プライバシーポリシー</a>をご覧ください。</p>
` + foot
};
for (const [p, html] of Object.entries(PAGES)) { await mkdir(new URL(p.replace(/\/[^/]+$/, "/"), root), { recursive: true }); await writeFile(new URL(p, root), html); }
console.log("pages:", Object.keys(PAGES).join(", "));
