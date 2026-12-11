# RyuUmehara

個人サイトの公開リポジトリです。公開サイトの実装・デザインと、公開時に確定した Markdown・画像のコピーを管理します。原稿の正本は Private の `memo/me/published/` にあり、`chisen` が Vault を直接編集します。このリポジトリから Vault への書き戻しはしません。

## ローカル確認

```sh
pnpm install
pnpm dev
```

`http://127.0.0.1:4173/` を開きます。これは記事のない確認用ビルドです。

ローカル比較ページは、[クリック演出](http://127.0.0.1:4173/_preview/click-motion/)、[ナビの下線](http://127.0.0.1:4173/_preview/nav-hover/)、[Worksタグのホバー](http://127.0.0.1:4173/_preview/works-hover/)、[Worksのモーション比較](http://127.0.0.1:4173/_preview/works-motion/)、[Aboutのマイクログラフィック](http://127.0.0.1:4173/_preview/about-micrographic/)、[micrographicsの立体ホバー比較](http://127.0.0.1:4173/_preview/micrographic-hover/)。ローカルサーバー専用で、公開用の `dist/` には入りません。

[タブの切り替えモーション比較](http://127.0.0.1:4173/_preview/tab-motion/) では、Thoughtsの左の行とWorksの上のタグを実寸で操作し、枠の切り替え方を比較できます。Thoughtsを試すには下記の公開記事入りビルドを使ってください。

### 公開記事を含めて確認する

公開操作でコピーされた `content/snapshot/publish/` がある場合、公開済みの原稿・画像を含めて再ビルドできます。初回公開前は `pnpm dev` の記事なしビルドを使います。Vaultを直接指定しないでください。

```sh
pnpm build --snapshot ./content/snapshot
pnpm preview --output ./dist
```

出力は `dist/`。プレビューが起動済みなら、再ビルド後はブラウザの更新だけで確認できます。元 Markdown・編集UI・Vault は `dist/` に入りません。公開する場合は [Cloudflare への公開手順](docs/deploy.md) を参照してください。

ロゴはIllustratorで編集したデータを別名SVGに書き出し、ブラウザで形を確認してから `src/assets/ru.svg` を置き換えます。ローカルサーバーはこのSVGだけをソースから直接配信します。実際の公開出力 `dist/` とFigmaのロゴは自動更新されないため、それぞれ再ビルド・差し替えが必要です。

クリックで文字が赤くなる演出は、記事本文・Aboutの内容・Worksの作品説明には適用しません。新しく追加する読み物や作品説明も、親要素に `data-no-click-ink` を付けて同じ扱いにします。

サイトの演出は端末の「動きを減らす」設定で切り替えません。操作後は途中の動きを残し、最終位置に瞬時に切り替えないようにします。

## chisen で記事を書く

```sh
chisen
```

Vault の設定がなければ同梱のダミーを使います。記事編集画面は、公開版と同じ `src/pages.mjs` の記事テンプレートと `src/site.css` を読み込みます。日付の隣の「編集」でタイトル・日付・本文を変更し、「完了」で閲覧に戻ります。画像は本文にドロップするか貼り付けます。ツールバーと保存処理は chisen 側です。

新規記事は Vault の下書きとして保存されます。「公開候補にする」→「公開を確認」→「ローカルに書き出す」と、その回専用の `dist/` を生成し、確認画面のリンクからその成果物を見られます。この時点では公開リポジトリにも本番にも反映しません。公開すると決めた場合だけ、[公開手順](docs/content-publishing.md)で原稿・画像を一方向にコピーし、確認した同じ `dist/` をデプロイします。

## 編集場所

- レイアウト：`src/pages.mjs`
- スタイル：`src/site.css`。このサイトで「白」と言うときは、純白ではなく BG（`--paper`、`#F2EEEE`）を指します。
- 名前・外部リンク・About原稿：`src/content/site.json`。原稿欄は空なら表示しません。フッターのSNSはURLを設定した場合だけリンクになります。
- Worksの作品データ：`src/content/works.json`。HomeとWorksで同じデータを読みます。将来 chisen に作品編集を足す場合は、記事Markdownと別のフォームで作品データを編集し、公開前のプレビューと静的出力の導線を共用します。現時点では編集画面はありません。
- 欧文フォント：同梱の Latin WOFF2 は [Zen Kaku Gothic New の Google Fonts 原本](https://github.com/google/fonts/tree/main/ofl/zenkakugothicnew) から欧文・欧文約物を抽出したものです。ライセンスはフォントと同梱しています。
- Thoughts一覧のグラフ：`src/browser/blog.js`（公開記事同士のリンクで強調表示。広い画面で追従し、一覧の末端で止まります）。日付はMarkdownの先頭のYAMLに `date: 2026-12-07` のような記入日がある場合だけ表示し、未設定時は空欄にします。

スマホのHome・Works・Thoughts・Aboutは、Figmaの `RyuUmehara` にある `Mobile ｜ 390px・確定` に合わせています。スマホのHomeは「文字デカプログラム縦長」の表紙から始まり、流線がゆっくり形を変え、スクロールすると表紙の輪をくぐるように視点が近づきます。そのあと白いruが下のナビに移ります。Worksのプレビューは2件です。PCでは既存の表紙からヘッダーへのスクロール演出と作品の横スクロールを維持します。Worksの絞り込みはFigmaのフラットなタグ表示に合わせ、写真はホバー時に元の彩度を表示します。記事詳細の表紙にはFigmaの干渉線を使用し、本文・右パネルは既存機能を引き継いでいます。

```sh
pnpm test
```
