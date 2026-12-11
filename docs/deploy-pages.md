# GitHub Pages に公開する

公開 URL は `https://new-umechan.github.io/RyuUmehara/` です。GitHub Pages は `gh-pages` ブランチの静的ファイルを配信します。`main` を更新するだけではサイトは変わりません。

## ビルドと確認

記事なしで確認する場合:

```sh
STAGE=$(mktemp -d)
pnpm build --empty --base-path /RyuUmehara --output "$STAGE/RyuUmehara"
pnpm preview --output "$STAGE"
```

`http://127.0.0.1:4173/RyuUmehara/` で生成物を確認します。記事を出すときは、[記事の公開手順](content-publishing.md)で確認・反映した `content/snapshot` を使い、同じコマンドで `--empty` を `--snapshot ./content/snapshot` に置き換えます。GitHub Pages 向けにビルドしたものを、改めてこのURLで確認します。

## 配信ファイルの更新

`gh-pages` ブランチの別の作業ツリーで、前回の生成物を確認済みの `"$STAGE/RyuUmehara/"` の中身に置き換え、コミットして push します。`.nojekyll` も含めます。Vault、Markdown、chisen の編集画面、ソースコードはこのブランチに入れません。

公開できたかは `gh api repos/new-umechan/RyuUmehara/pages --jq '.status'` と公開 URL で確認できます。
