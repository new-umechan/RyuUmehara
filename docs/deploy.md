# Cloudflare Workers Static Assets への公開

このコマンドは、ビルドとブラウザでの確認が済んだ静的出力だけを公開します。ビルド・プレビュー起動・ログインは行いません。Vault、`snapshot/`、ローカル比較ページの `preview/` は渡さないでください。

## 1. ローカルで公開対象を確認する

chisen の確認画面でその回専用の `dist/` を開き、[公開手順](content-publishing.md)で対応するスナップショットを確認します。手元の静的出力を直接見る場合は `pnpm preview --output ./dist` を使います。どちらも再ビルドせず、確認した同じ `dist/` を指定します。

```sh
pnpm run deploy --name local-deploy-check --input ./dist --dry-run
```

`--name` と `--input` は必須です。`--dry-run` を省略しても、`--apply` がなければローカル確認だけです。対象のパス、ファイル数、サイズを表示します。Wrangler・認証・ネットワーク接続は不要です。これは Cloudflare 側の権限・制約を確認するコマンドではありません。

出力にはルートの `index.html` が必要です。HTML・CSS・ブラウザ用 JS・画像・フォントと、ルートの `_headers`・`robots.txt`、所定のフォントライセンスだけを許可します。Markdown、隠しファイル、シンボリックリンクなどが混ざっていたら中止します。このチェックはファイルの内容が公開可能かまでは判定しません。入力は公開専用に生成・確認したものに限り、確認から公開完了まで再ビルドや変更をしないでください。

## 2. 公開先を確定してからアップロードする

インストール済みの Wrangler v4（4.110.0 の CLI で確認）を PATH に置きます。Cloudflare で、専用の Worker 名、32 文字の 16 進数のアカウント ID、利用可能な `workers.dev` サブドメインを確認してください。公開権限のある API トークンは、シェルやエディタのシークレット管理から環境変数 `CLOUDFLARE_API_TOKEN` として渡します。引数、リポジトリ、成果物には書きません。

確定した Worker 名とアカウント ID を `WORKER_NAME` と `CLOUDFLARE_ACCOUNT_ID` に設定して実行します。

```sh
pnpm run deploy --name "$WORKER_NAME" --input ./dist --account-id "$CLOUDFLARE_ACCOUNT_ID" --apply
```

このコマンドは指定アカウント・指定名の Worker を作成または更新します。既存のアプリ用 Worker の名前は指定しないでください。専用の一時ディレクトリに検査済みファイルと静的アセット専用の Wrangler 設定を置き、終了時に削除します。既存の Wrangler 設定の読み込み、自動ビルド、スキルのインストールは行いません。Worker のバージョン別プレビュー URL は無効にします。独自ドメインやルートの設定は対象外です。

成功時は Wrangler が出力した `workers.dev` URL を開き、トップページ・下層ページ・画像を確認してください。エディタなどからは同じ引数を付けてこのコマンドを呼びます。通常はドライラン、公開を明示的に選んだ場合だけ `--apply` を付けてください。

ローカルのテストは `node --test test/deploy.test.mjs`。公開呼び出しの確認には Wrangler の代わりにローカルのスタブを使用します。
