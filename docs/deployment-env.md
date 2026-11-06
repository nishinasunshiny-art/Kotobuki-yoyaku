# Vercel 環境変数一覧 (deployment-env.md)

本番デプロイ（Vercel + Neon）で設定する環境変数のリファレンス。
Vercel の **Project → Settings → Environment Variables** で設定する。
関連: [production-readiness.md](./production-readiness.md)

凡例: 🔴必須 / 🟡任意（未設定でも動作） / ⚙設定時のみ
Env欄: Vercelの適用環境（Production / Preview / Development）。特記なければ Production に設定。

---

## 1. 必須（これが無いと動かない）

| 変数 | 値・取得元 | Env | 備考 |
| --- | --- | --- | --- |
| `DATABASE_URL` 🔴 | Neon の接続文字列 | Production | **Pooled接続**を使う（下記注意）。末尾に `?sslmode=require` が必要 |
| `AUTH_SECRET` 🔴 | `openssl rand -base64 32` で生成 | Production / Preview | Auth.js のセッション署名鍵。環境ごとに別の値でよい |

### `DATABASE_URL` の注意（Vercel + Neon）
- Vercelはサーバーレスで接続が多発するため、Neonの **Pooled connection**（ホスト名に `-pooler` が付くもの）を使う。
  例: `postgresql://USER:PASSWORD@ep-xxxx-pooler.ap-southeast-1.aws.neon.tech/kotobuki?sslmode=require`
- マイグレーション実行（`prisma migrate deploy`）は**プール無しの直結URL**が推奨。必要なら一時的に直結URLで実行する。

---

## 2. 初期管理者シード（一度だけ・実行環境に設定）

`npm run db:seed` を**本番DBに対して一度だけ**実行して、管理者・コース・席などを投入する。
Vercelの常時env化は不要。**シードを実行する端末**（例: 本番 `DATABASE_URL` を一時設定したローカル）にだけ設定する。

| 変数 | 値 | 備考 |
| --- | --- | --- |
| `SEED_ADMIN_EMAIL` ⚙ | 管理者ログイン用メール | 本番用の実アドレス |
| `SEED_ADMIN_PASSWORD` ⚙ | **強固なパスワード** | シードの初期値を使い回さない（🔴運用必須） |
| `SEED_ADMIN_NAME` ⚙ | 表示名（例: 管理者） | |

> 投入後はこの値を使い回さない。パスワードは初回ログイン後に変更運用とする。

---

## 3. プライバシーポリシー

| 変数 | 値 | Env | 備考 |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_PRIVACY_POLICY_URL` 🔴 | ポリシー掲載URL | Production / Preview / Development | 予約フォームの同意チェックのリンク先。**ビルド時に埋め込まれる**（`NEXT_PUBLIC_`）ので、変更後は再デプロイが必要。未設定時は `/privacy` を指す |

---

## 4. LINE（LIFF確定後に追加・それまでは未設定でOK）

未設定でもシステムは動作する（LINE識別なし・電話番号名寄せのみ、通知はログ出力のみ）。
本番ドメイン確定 → LIFFアプリ作成 → 下記を追加して再デプロイ、の順が手戻りがない。
取得元: [LINE Developers Console](https://developers.line.biz/console/)（公式アカウント @kakijun に連携されたチャネル）

| 変数 | 取得場所 | Env | 備考 |
| --- | --- | --- | --- |
| `LINE_CHANNEL_SECRET` 🟡 | Messaging APIチャネル → Basic settings | Production | |
| `LINE_CHANNEL_ACCESS_TOKEN` 🟡 | Messaging API設定 → Channel access token（長期） | Production | お客様・スタッフへの通知送信に使用 |
| `LINE_LIFF_ID` 🟡 | LIFFタブ → アプリ作成後に発行 | Production | 予約フォームをLINE内で開く |
| `LINE_LOGIN_CHANNEL_ID` 🟡 | LIFFが属するLINEログインチャネルのChannel ID（数値） | Production | **IDトークン検証の鍵**。未設定だと検証スキップ（電話番号名寄せのみ） |
| `LINE_STAFF_NOTIFY_TARGET` 🟡 | 通知を受けるグループID or ユーザーID | Production | 空ならスタッフ通知はログ出力のみ |

> LIFFアプリのエンドポイントURLには本番URL（例: `https://<本番ドメイン>/liff/reserve`）を設定する。

---

## 5. ebica（Phase 2・現状はMockのまま）

| 変数 | 値 | Env | 備考 |
| --- | --- | --- | --- |
| `EBICA_ADAPTER` 🟡 | `mock` | Production | 正式仕様確定後に `http` へ切替 |
| `EBICA_BASE_URL` ⚙ | （空） | Production | `http`時のみ・仕様確定後 |
| `EBICA_API_KEY` ⚙ | （空） | Production | `http`時のみ・仕様確定後 |

> **本番では検証用フラグを設定しない**：`EBICA_MOCK_FAIL` / `EBICA_MOCK_TIMEOUT` / `EBICA_MOCK_NO_AVAILABILITY` はテスト専用。本番Vercelには入れないこと（入れると予約が擬似的に失敗/満席になる）。

---

## 6. env以外の本番設定（重要）

### Prisma Client の生成（Vercelビルド）
`package.json` に `"postinstall": "prisma generate"` を**設定済み**のため、Vercelのビルド（npm install時）で Prisma Client が自動生成される。追加設定は不要。

### 本番DBマイグレーション（初回・スキーマ変更時）
デプロイ前（またはビルド時）に本番DBへマイグレーションを適用:
```bash
# 本番 DATABASE_URL を指定して実行
DATABASE_URL="<Neon直結URL>" npx prisma migrate deploy
```

### 初回セットアップ順（まとめ）
1. Neonでプロジェクト作成 → `DATABASE_URL` 取得
2. `prisma migrate deploy`（本番DBにテーブル作成）
3. `npm run db:seed`（管理者・コース・席を投入。強固なSEED値で）
4. Vercelに環境変数を設定（1・3・5 と、ドメイン確定後に4）
5. デプロイ → 動作確認 → 管理者ログイン

---

## セキュリティ注意
- `.env` はコミットしない（`.gitignore`済み）。秘密値はVercelの環境変数画面にのみ入力する。
- `AUTH_SECRET` と `SEED_ADMIN_PASSWORD` は必ず新規の強固な値にする。
- `NEXT_PUBLIC_` 接頭辞の変数はクライアントに露出する。秘密情報を入れない（現状はポリシーURLのみ）。
