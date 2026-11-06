# セキュリティ設計書 (security.md)

個人情報（氏名・電話・メール・LINE・来店嗜好・アレルギー等）を扱うため、セキュリティを最重視する（第32・33項）。

## 1. 秘匿情報の管理

- すべての秘匿情報は **環境変数**で管理し、**Gitにコミットしない**。
- コミットするのは `.env.example`（値は空/ダミー）のみ。`.env` は `.gitignore`。
- 対象:
  ```
  DATABASE_URL
  NEXTAUTH_SECRET / AUTH_SECRET
  LINE_CHANNEL_SECRET
  LINE_CHANNEL_ACCESS_TOKEN
  LINE_LIFF_ID
  LINE_STAFF_NOTIFY_TARGET
  EBICA_ADAPTER            # mock|http
  EBICA_BASE_URL           # 実仕様確定後
  EBICA_API_KEY            # 実仕様確定後（Gitに絶対コミットしない）
  ```
- 本番はシークレットマネージャ/環境変数注入を利用。ソース・ログに秘匿情報を出さない。

## 2. 認証・認可

- **スタッフ認証**: Auth.js (NextAuth v5) Credentials。セッションはHTTP-only, Secure, SameSite=Lax/Strict Cookie。
- **パスワード**: **平文保存禁止**。`bcrypt`（または `argon2`）でハッシュ化して `passwordHash` に保存。
- **ロール権限**（第4項）: `StaffRole = ADMIN | MANAGER | STAFF`。各API/画面で権限チェック関数を必須通過。
  - 例: コース/店舗設定は MANAGER+、監査ログ・スタッフ管理は ADMIN。
- **管理画面全体を認証必須**（未認証は `/admin/login` へ）。
- **お客様(LIFF)**: LINE IDトークンをサーバ検証。**本人の予約のみ**参照可（他人の予約はアクセス不可）。
- パスワードリセット・アカウント作成はスタッフが画面操作で行い、**AIやコードが勝手にアカウント作成/パスワード投入は行わない**。

## 3. Web脆弱性対策（第32項）

| 脅威 | 対策 |
| --- | --- |
| SQL Injection | Prisma（パラメタライズド）。生SQLは `$queryRaw` のパラメタバインドのみ |
| XSS | Reactの自動エスケープ。`dangerouslySetInnerHTML` 不使用。入力は保存前検証 |
| CSRF | Auth.jsのCSRF＋SameSite Cookie。状態変更APIはPOST/PATCH＋セッション必須 |
| 入力検証 | 全APIで **Zod** による厳格検証（型・範囲・形式）。フロントとサーバ両方 |
| 認可欠落 | すべての管理APIで権限チェック。オブジェクトレベル認可（本人/店舗）を確認 |
| クリックジャッキング | `X-Frame-Options`/CSP（LIFFはLINE内表示のため要調整） |
| セキュリティヘッダ | CSP, HSTS, `X-Content-Type-Options: nosniff` 等 |

## 4. LINE Webhook / LIFF の検証

- Webhook: `x-line-signature` を Channel Secret で HMAC-SHA256 検証。不一致は破棄。
- LIFF: クライアント申告のUser IDは信用せず、**IDトークンをサーバ検証**して User ID を確定。
- 詳細は [line-integration.md](./line-integration.md)。

## 5. ログと個人情報（第33項）

- **監査ログ (AuditLog)** に以下の操作を記録:
  - 予約確定 / キャンセル / 拒否 / 完了
  - 顧客情報編集
  - スタッフメモ変更
  - ebica連携実行
  - ログイン/権限変更（Phase2）
- 記録内容: 操作者ID・操作種別・対象種別/ID・日時・（必要なら差分）・IP。
- **ログに生の個人情報を残さない**: 氏名/電話/メール/アレルギー等はIDで参照。エラーログにも個人情報・トークンを出力しない。
- `EbicaSyncLog` に保存する `raw` レスポンスも、個人情報が含まれる場合はマスキング方針を検討。

## 6. データ保護

- スタッフメモ (`CustomerNote`) は**お客様に絶対に表示しない**（APIでお客様向けレスポンスに含めない）。
- 個人情報の物理削除は避け、将来は論理削除・匿名化を用意。
- バックアップ暗号化・アクセス制限（運用）。

## 7. 二重処理・整合性のセキュリティ観点

- 予約確定は idempotencyKey ＋ トランザクション ＋ 行ロックで多重実行を防止（[ebica-integration.md](./ebica-integration.md)）。
- ステート遷移はサーバ側で厳格に検証（例: CONFIRMED済みを再確定できない）。

## 8. 依存関係・運用

- 依存パッケージは定期的に更新・脆弱性スキャン（`npm audit` 等）。
- 本番はHTTPS必須。DBは非公開ネットワーク。
- 最小権限の原則（DBユーザー・APIキーのスコープ）。

## 9. コンプライアンス（要確認）

- 個人情報保護法に基づく利用目的の明示・同意取得（予約フォームにプライバシーポリシー同意）。
- 保有期間・開示/削除請求への対応方針（運用ルールとして別途整備）。
