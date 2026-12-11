# 記事を公開する

| リポジトリ | 責務 |
| --- | --- |
| `memo` (Private) | `me/drafts/` に下書き、`me/published/` に公開候補の正本。 |
| `chisen` | Vault を直接編集し、公開差分と本番デザインのプレビューを作る。実原稿は Git に入れない。 |
| `RyuUmehara` (Public) | サイトの実装・デザインと、公開操作のときだけコピーした Markdown・画像。原稿の修正は `memo` 側で行う。 |

## 1. chisen で公開候補を確認する

`chisen` を起動し、書き終えた原稿を「公開候補にする」。公開確認画面で **Markdown・画像の差分** を確認してから「ローカルに書き出す」。「RyuUmehara の公開プレビューを開く」は、その回に生成した `dist/` を配信します。この段階では GitHub にも本番サイトにも送信しません。

Markdown の YAML やコメントなど、HTML に表示されない内容も公開リポジトリには残ります。表示だけでなく原文と画像も確認してください。

## 2. 確認した分だけを公開リポジトリに反映する

`RyuUmehara` のチェックアウトで、`RELEASE` を chisen の書き出し結果に表示された `snapshot/` と `dist/` の共通の親ディレクトリに設定します。

```sh
pnpm run publish:content --snapshot "$RELEASE/snapshot" --input "$RELEASE/dist" --dry-run
pnpm run publish:content --snapshot "$RELEASE/snapshot" --input "$RELEASE/dist" --apply
```

同じ書き出し回であることと、`release.json` に記録した原稿・画像のハッシュを検証します。さらに別の一時ディレクトリで本番ビルドを照合し、確認済みの `dist/` とバイト単位で一致した場合だけ `--apply` で `content/snapshot/publish/` を更新します。削除も反映されます。**確認した `dist/` 自体は上書きしません。** Vault をコマンドに渡さないでください。

```sh
gh repo view --json nameWithOwner,visibility
# new-umechan/RyuUmehara (PUBLIC) であることを確認
git add -A -- content/snapshot/publish
git diff --cached --stat
git diff --cached -- content/snapshot/publish
# 公開してよい変更だけがステージ済みであることを確認
git commit -m "Publish approved content" -- content/snapshot/publish
git push
```

GitHub は公開リポジトリなので、push した原文・画像はデプロイ前でも公開されます。既に公開したファイルを削除しても、Git 履歴からは消えません。

## 3. 同じ `dist/` をデプロイする

[GitHub Pages](deploy-pages.md) に出す場合は、確認済みの公開原稿から Pages 向けにビルドし、公開時と同じパスでその出力を確認してから `gh-pages` に送ります。

[Cloudflare に出す場合](deploy.md)は、`pnpm run deploy --input "$RELEASE/dist"` に chisen で確認した出力を指定します。どちらの場合も、配信するのは静的出力だけです。`memo` リポジトリ全体、Vault、下書き、編集用サーバーは公開しません。
