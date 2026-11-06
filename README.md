# ことぶき 予約システム

飲食店向け「LINE予約受付 ＋ 店舗スタッフ確認 ＋ 顧客カルテ ＋ ebica連携システム」

- 目的: 予約管理ではなく **お客様を理解し接客品質を高める** ためのシステム
- 設計書: [`docs/`](./docs/) 参照
- 現在: **Phase 1（MVP）実装済み / ebica は Mock**

## 技術スタック

Next.js 16 (App Router) / TypeScript / PostgreSQL / Prisma 6 / Tailwind CSS v4 /
Auth.js v5 (Credentials) / Zod / @line/bot-sdk / Vitest

## セットアップ

前提: Node.js・PostgreSQL（Homebrew等）。

```bash
# 1. 依存インストール
npm install

# 2. 環境変数
cp .env.example .env   # DATABASE_URL / AUTH_SECRET などを設定

# 3. DBマイグレーション＋初期データ
npm run db:migrate
npm run db:seed        # 管理者・店舗設定・コース・席を投入

# 4. 開発サーバ
npm run dev            # http://localhost:3000
```

初期管理者は `.env` の `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`。

## 主な画面

| URL | 内容 |
| --- | --- |
| `/liff/reserve` | お客様の予約フォーム（LIFF） |
| `/admin/login` | スタッフログイン |
| `/admin/dashboard` | ダッシュボード（未確認/今日/同期エラー 等） |
| `/admin/reservations` | 予約一覧（今日/明日/未確認/同期エラー/全期間） |
| `/admin/reservations/[id]` | 予約詳細・確定/拒否/来店完了 |
| `/admin/customers` | 顧客検索 |
| `/admin/customers/[id]` | 顧客カルテ（嗜好/履歴/スタッフメモ） |
| `/admin/courses` | コース管理 |

## テスト

```bash
npm test                                   # 単体（DB不要）
RUN_DB_TESTS=1 npx vitest run \
  src/server/services/reservation/confirm.test.ts   # 統合（要DB）
```

統合テストで検証している重要フロー:
確定成功 / 冪等 / **ebica失敗時はPENDING維持** / **二重予約防止**。

## ebica連携（重要）

- ebica API 仕様は未確定のため **推測実装していない**（[docs/ebica-integration.md](./docs/ebica-integration.md)）。
- `src/server/services/ebica/` に Adapter を切り離し。
  - `MockEbicaAdapter`（Phase 1・現用）
  - `HttpEbicaAdapter`（Phase 2・仕様確定後に実装）
- 切替は `.env` の `EBICA_ADAPTER=mock|http`。
- 障害テスト: `EBICA_MOCK_FAIL=1` / `EBICA_MOCK_TIMEOUT=1`。

## 設計上の要点

- 予約は **リクエスト(PENDING)** から始まり、スタッフ確定＋ebica登録成功で **CONFIRMED**。
- ebica登録失敗時は確定にせず、お客様へ確定通知を送らず、スタッフへエラー通知。
- 二重確定/二重登録防止: トランザクション＋行ロック(`FOR UPDATE`)＋`idempotencyKey`＋部分ユニークインデックス。
- スタッフメモは内部専用（お客様向けAPI/画面に一切含めない）。
- 「アレルギー」と「苦手」は別管理。
