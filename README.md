
# web-Go
Webブラウザで遊べる囲碁ゲーム。

こちらからプレイできます。
https://web-go-poo8.onrender.com


![Game Screen](Image/Screenshot_menu.png)
![Game Screen](Image/Screenshot_match.png)


## 特徴
- CPU対戦がきる。(とても弱い)
- 棋譜の読み込み、保存、再生が可能。
- アカウントを作成することで、サーバー上に棋譜の保存が可能。

## 開発環境

Node.js 20 以上と PostgreSQL が必要です。`.env.example` を `.env` に複製し、値を設定してから起動します。`.env` はコミットしません。

```powershell
npm ci
npx prisma migrate deploy
npm start
```

設定する環境変数は次のとおりです。

- `DATABASE_URL`: PostgreSQL の接続URL
- `JWT_SECRET`: 長くランダムなアプリケーション秘密鍵。本番で変更すると既存JWTは無効になるため、全利用者が再ログインします。
- `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET`: GitHub OAuth App の認証情報
- `GITHUB_CALLBACK_URL`: GitHub OAuth App に登録する Authorization callback URL（例: `http://localhost:3000/api/auth/github/callback`）
- `GITHUB_POST_LOGIN_REDIRECT_URL`: GitHubログイン完了後に戻す同一オリジンのURL

GitHub OAuth App の callback URL は、`GITHUB_CALLBACK_URL` と完全に一致させてください。`GITHUB_CLIENT_SECRET`、`JWT_SECRET`、実運用の`DATABASE_URL`をリポジトリへ保存しないでください。

### テスト

```powershell
npm test
npm run test:coverage
npm run test:db
```

`test:db` は `DATABASE_URL` に接続できるPostgreSQLを使用する統合テストです。ローカルDBを用意できない環境ではスキップされます。GitHub Actionsでは通常テストと実DB統合テストを実行します。

### データベースの移行

新しい空のデータベースでは、次を実行します。

```powershell
npx prisma migrate deploy
```

以前に `prisma db push` で作成した既存DBを移行履歴へ合わせる場合は、内容が初期スキーマと一致することを確認した上で一度だけ次を実行します。

```powershell
npx prisma migrate resolve --applied 20260821000000_init
npx prisma migrate deploy
```

### UIのロールバック

Bootstrapによる見た目の変更は専用コミットに分けています。UIだけ戻す必要がある場合は、そのコミットを `git revert <UIコミットSHA>` で取り消せます。認証・テスト基盤のサーバー側コミットには影響しません。

## 今後の予定
- [ ] CPUの思考エンジンの強化
- [ ] 終局時の地計算機能の自動化
- [ ] 手筋、格言集の追加
- [ ] 定跡集の追加

## ライセンス
[MIT](LICENSE)

