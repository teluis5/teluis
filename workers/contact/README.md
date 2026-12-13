# teluis お問い合わせフォーム

各ブログの `/contact/` が Worker の `POST /contact` に送信します。Worker は Turnstile を確認し、送信元サイト名を件名に入れて Cloudflare Email Sending で運営者に通知します。

## Worker の設定

`workers/contact` で `npx wrangler deploy` を実行すると、受付用の Worker を公開できます。メール送信元は `form@contact-mail.tavi-navi.net` です。送信元を変更する場合は Cloudflare Email Sending に登録し、`wrangler.jsonc` を更新します。受信先は Cloudflare の Destination Addresses で確認します。

- `TURNSTILE_SECRET_KEY` に共通ウィジェットの秘密鍵を設定します。
- `CONTACT_TO` に通知先を設定します。

どちらも Cloudflare ダッシュボードか `npx wrangler secret put <名前>` で設定します。

## サイトの追加・更新

1. `index.mjs` の `sites` に公開オリジンと件名に入れるサイト名を登録します。同じホスト名を Cloudflare Turnstile のウィジェットにも登録し、Worker をデプロイします。
2. `6_shared_ui/components/ContactForm.astro` を正本として、共通ワークスペースで `node 5_script/sync_ui.mjs --component=ContactForm.astro --project=<プロジェクト名>` を実行します。
3. 各サイトの `src/pages/contact.astro` からコンポーネントを呼び出し、公開ページを確認します。

フォームの送信先 URL と Turnstile のサイトキーは共通コンポーネントで管理します。秘密鍵と通知先は Worker のシークレットに保存します。
