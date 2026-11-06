# アーキテクチャ設計書 (architecture.md)

## 1. 技術スタック（採用と理由）

指示書の第一候補をベースに、2026年時点での妥当性を踏まえて確定する。

| 分類 | 採用 | 理由 |
| --- | --- | --- |
| フレームワーク | **Next.js (App Router) + TypeScript** | 管理画面(SSR/CSR)・LINE Webhook・LIFF配信・API を1リポジトリで完結。Route Handlers でWebhook実装が容易 |
| DB | **PostgreSQL** | トランザクション・行ロック・一意制約が堅牢。二重予約防止(第17項)に必須 |
| ORM | **Prisma** | 型安全なスキーマ・マイグレーション・トランザクションAPI |
| バリデーション | **Zod** | フォーム/API入出力の型安全な検証（Rule 4/5）。Prisma型と併用 |
| スタイル | **Tailwind CSS** | 管理画面の高速なUI構築 |
| UIコンポーネント | shadcn/ui（任意） | Tailwindベースで一貫したUI。導入は任意 |
| 認証 | **Auth.js (NextAuth v5) / Credentials** | スタッフ認証。将来ロール拡張に対応。詳細は security.md |
| LINE | **LINE Messaging API + LIFF** | 予約入口・通知。SDK: `@line/bot-sdk` |
| 実行環境 | **Docker (Compose)** | Postgres＋Appをローカル/本番で再現。CI容易 |
| テスト | **Vitest**（単体）/ **Playwright**（E2E, 任意） | 重要処理のテスト（Rule 7） |

> 変更点/補足: 認証は指示書の「NextAuthまたは適切な認証方式」に沿って **Auth.js v5 (Credentials Provider)** を採用。管理画面は少人数のスタッフ用途のため外部IdPは必須とせず、後からOAuth追加も可能。

## 2. システム全体構成

```
        ┌──────────────┐         ┌─────────────────────────────┐
        │   お客様      │         │        店舗スタッフ           │
        │ (LINEアプリ)  │         │   (PC / タブレット ブラウザ)   │
        └──────┬───────┘         └───────────────┬─────────────┘
               │ ①友だち/トーク                    │ ⑤管理画面
        ┌──────▼───────┐                          │
        │ LINE Platform │                          │
        │ Messaging API │◀───────⑥通知────────┐   │
        └──────┬───────┘                      │   │
   ②Webhook    │  ③LIFF(予約フォーム)          │   │
               ▼                              │   ▼
   ┌───────────────────────────────────────────────────────────┐
   │                    Next.js アプリ (App Router)               │
   │                                                             │
   │  Route Handlers            React (管理画面 / LIFFページ)     │
   │  ├ /api/line/webhook       ├ /admin/*  (スタッフ)           │
   │  ├ /api/reservations       └ /liff/*    (お客様フォーム)     │
   │  ├ /api/customers                                           │
   │  └ /api/courses ...                                         │
   │                                                             │
   │  ┌──────────────── アプリケーション層 (services) ─────────┐ │
   │  │ ReservationService   CustomerService  NotifyService    │ │
   │  │ CourseService        AuditService                      │ │
   │  │ ┌─────────── ebica 連携（切り離し）─────────────────┐  │ │
   │  │ │ EbicaService → EbicaAdapter (interface)          │  │ │
   │  │ │   ├ MockEbicaAdapter   (Phase1)                  │  │ │
   │  │ │   └ HttpEbicaAdapter   (Phase2/仕様確定後)        │  │ │
   │  │ └──────────────────────────────────────────────────┘  │ │
   │  └──────────────────────────────────────────────────────┘ │
   │                        │ Prisma                            │
   └────────────────────────┼──────────────────────────────────┘
                            ▼
                    ┌────────────────┐        ┌──────────────┐
                    │  PostgreSQL     │        │  ebica API    │
                    │  (予約/顧客/履歴)│        │ (外部・未確定) │
                    └────────────────┘        └──────────────┘
```

## 3. レイヤリング（依存方向）

```
UI (React ページ / LIFF)                 ← 表示・入力
  ↓
API層 (Route Handlers)                    ← 認証/入力検証(Zod)/権限チェック
  ↓
アプリケーション層 (services/*)            ← ビジネスロジック・トランザクション
  ↓
├ Repository (Prisma)                     ← DBアクセス
└ 外部連携 Adapter (ebica / LINE)          ← 外部I/Oを抽象化
```

- **UI・API は ebica の実装詳細を知らない**（`EbicaService` 経由のみ）。
- 外部連携は必ず interface で抽象化し、Mock/実装を差し替え可能にする。

## 4. ディレクトリ構成（案）

```
src/
  app/
    (admin)/                 # スタッフ管理画面（認証必須）
      dashboard/page.tsx
      reservations/[id]/page.tsx
      customers/[id]/page.tsx
      courses/page.tsx
      settings/page.tsx
      login/page.tsx
    liff/                    # お客様向けLIFFフォーム
      reserve/page.tsx
      status/page.tsx
    api/
      line/webhook/route.ts  # LINE Webhook受信
      reservations/route.ts
      reservations/[id]/confirm/route.ts
      customers/route.ts
      courses/route.ts
      ...
  server/
    services/
      reservation/ReservationService.ts
      customer/CustomerService.ts
      course/CourseService.ts
      notify/NotifyService.ts       # LINE通知
      audit/AuditService.ts
      ebica/
        EbicaAdapter.ts             # interface
        MockEbicaAdapter.ts
        HttpEbicaAdapter.ts         # Phase2（仕様確定後）
        EbicaService.ts
        types.ts
    repositories/                   # Prismaラッパ（任意）
    auth/                           # Auth.js設定・権限チェック
    line/                           # LINE SDKラッパ・署名検証
  lib/
    validation/                     # Zodスキーマ（共有）
    prisma.ts                       # PrismaClientシングルトン
    idempotency.ts
  components/                       # UI部品
prisma/
  schema.prisma
  migrations/
  seed.ts
docs/                               # 本設計書群
docker-compose.yml
Dockerfile
.env.example
```

## 5. 主要データフロー

### 5.1 予約リクエスト作成（お客様）

```
LIFFフォーム送信
 → POST /api/reservations (Zod検証)
 → ReservationService.createRequest()
     ├ Customer を LINE User ID で検索 or 作成/更新
     ├ Reservation(PENDING, ebicaSyncStatus=NOT_SYNCED) 作成
     └ トランザクションでコミット
 → NotifyService: スタッフへLINE通知 ＋ お客様へ「受付」通知
```

### 5.2 予約確定（スタッフ）— 二重登録防止つき

```
POST /api/reservations/[id]/confirm  (idempotencyKey 付与)
 → 権限チェック
 → ReservationService.confirm()  ★prisma.$transaction
     1. SELECT ... FOR UPDATE 相当（対象予約 + 同時間帯の重複チェック）
     2. 既に CONFIRMED/SYNCING ならスキップ（冪等）
     3. status=SYNCING に更新（ロック内でステート前進）
     4. EbicaService.createReservation()（Adapter）
          成功 → status=CONFIRMED, ebicaSyncStatus=SYNCED, ebicaIDs保存
          失敗 → status=PENDING維持, ebicaSyncStatus=FAILED, ログ記録
     5. 監査ログ記録
 → 成功: お客様へ確定通知 / 失敗: スタッフへエラー通知（お客様へは送らない）
```

二重登録・二重確定の防止（第17・20項）は [database.md](./database.md) の一意制約＋
[ebica-integration.md](./ebica-integration.md) の idempotency key で担保。

## 6. 環境・実行構成

- **開発**: `docker compose up`（app + postgres）。`.env` で LINE/ebica/DB を注入。
- **秘匿情報**: `.env`（Git管理外）。`.env.example` のみコミット。詳細は [security.md](./security.md)。
- **マイグレーション**: `prisma migrate`。初期データは `seed.ts`（管理者・サンプルコース）。
- **Adapter切替**: 環境変数 `EBICA_ADAPTER=mock|http` で `EbicaService` が注入する実装を切替。

## 7. 拡張性の考え方（Rule 3 / 第37項）

- **複数店舗**: 主要テーブルに `storeId` を持たせる余地を残す（Phase1は単一店舗でも列は用意 or 後付けマイグレーション）。要確認事項（requirements 第10項）で方針確定。
- **ロール**: `staff_users.role` ＋ 権限チェック関数で段階的に拡張。
- **AI接客提案**: 予約/顧客/履歴/メモを構造化保存しておき、後から `AiSuggestionService` を追加するだけで生成可能にする（第36項）。DB蓄積を最優先。
- **通知拡張**: `NotifyService` を抽象化し、リマインド・お礼・誕生日等を後から追加。
