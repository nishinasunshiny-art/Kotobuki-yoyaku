# API 設計書 (api.md)

- 実装: Next.js App Router の Route Handlers (`src/app/api/**/route.ts`)
- 入出力は **Zod** で検証（Rule 5）。エラーは統一フォーマット（Rule 6）。
- 認証: 管理APIは Auth.js セッション必須＋ロール権限チェック。LINE Webhookは署名検証。

## 1. 共通仕様

### レスポンス形式

成功:
```json
{ "ok": true, "data": { ... } }
```
失敗:
```json
{ "ok": false, "error": { "code": "VALIDATION_ERROR", "message": "…", "details": [ ... ] } }
```

### 共通エラーコード

| code | HTTP | 意味 |
| --- | --- | --- |
| `VALIDATION_ERROR` | 400 | Zod検証失敗 |
| `UNAUTHORIZED` | 401 | 未認証 |
| `FORBIDDEN` | 403 | 権限不足 |
| `NOT_FOUND` | 404 | 対象なし |
| `CONFLICT` | 409 | 二重予約/二重確定/楽観ロック衝突 |
| `EBICA_SYNC_FAILED` | 502 | ebica登録失敗（予約は確定にしない） |
| `RATE_LIMITED` | 429 | レート制限 |
| `INTERNAL` | 500 | サーバ内部エラー |

## 2. お客様向け API（LIFF）

### `POST /api/reservations` 予約リクエスト作成

- 認証: LIFFのIDトークン検証（LINE User ID取得）。
- Body (Zod):
```ts
{
  // 基本（必須）
  name: string,
  phone: string,          // 日本の電話番号形式
  email: string,          // email
  reservedDate: string,   // "2026-09-15"
  reservedTime: string,   // "19:00"
  partySize: number,      // >=1
  courseId: string,
  // 任意
  companionType?: CompanionType,
  companionNote?: string,
  purpose?: VisitPurpose,
  servicePreference?: ServicePreference,
  requestNote?: string,
  // 食事
  allergies?: string[],
  dislikes?: string[],
  likes?: string[],
  drinkPreference?: DrinkPreference,
  mealNote?: string
}
```
- 処理: Customer を LINE User ID で upsert → Reservation(PENDING) 作成 → スタッフ通知＋お客様受付通知。
- 200: `{ reservationId, status: "PENDING" }`
- 検証: 営業時間・定休日・締切・コースの予約可能曜日/人数（`StoreSetting`/`Course`）。範囲外は`VALIDATION_ERROR`。

### `GET /api/reservations/mine` 自分の予約一覧

- 認証: LIFF IDトークン。自分（LINE User ID）の予約のみ返す。
- 返却: 予約サマリ配列（日時/人数/コース/status）。

### `GET /api/reservations/:id` 予約内容確認（お客様）

- 認証: LIFF。**本人の予約のみ**閲覧可（他人の予約は404）。
- 返却: 予約内容。**スタッフメモ・内部情報は返さない**。

### `POST /api/reservations/:id/cancel` キャンセル依頼（Phase2）

- 本人確認 → 締切内ならキャンセル依頼。確定済みは ebica 側キャンセル連携（Phase2）。

## 3. LINE Webhook

### `POST /api/line/webhook`

- **署名検証必須**（`x-line-signature` を Channel Secret で検証。詳細 [line-integration.md](./line-integration.md)）。
- follow / message / postback を処理（友だち追加時のLineUser登録、予約導線など）。
- 常に 200 を返し、処理は非同期化（LINEの再送対策）。

## 4. スタッフ向け 管理API（認証＋権限必須）

### 認証

- `POST /api/auth/[...nextauth]`（Auth.js）。Credentials（email + password）。
- 全 `/api/admin/*` はセッション必須。権限は各エンドポイントで `role` チェック。

### 予約

| メソッド | パス | 権限 | 説明 |
| --- | --- | --- | --- |
| GET | `/api/admin/reservations` | STAFF+ | 一覧（filter: date, status, keyword） |
| GET | `/api/admin/reservations/:id` | STAFF+ | 詳細（顧客/今回/過去/メモ含む） |
| POST | `/api/admin/reservations/:id/confirm` | STAFF+ | **予約確定（ebica登録）** |
| POST | `/api/admin/reservations/:id/reject` | STAFF+ | 拒否 (REJECTED) |
| POST | `/api/admin/reservations/:id/cancel` | STAFF+ | キャンセル |
| POST | `/api/admin/reservations/:id/complete` | STAFF+ | 来店完了→Visit生成・カルテ更新 |
| POST | `/api/admin/reservations/:id/no-show` | STAFF+ | NO_SHOW |
| PATCH | `/api/admin/reservations/:id` | STAFF+ | 席割当・内容修正 |

#### `POST /api/admin/reservations/:id/confirm`（最重要）

- Header: `Idempotency-Key`（必須。二重確定防止・第20項）。
- Body: `{ assignedTableId?: string }`
- 処理（[architecture.md](./architecture.md) 5.2）:
  1. `prisma.$transaction` ＋ 行ロックで対象取得。既に CONFIRMED/SYNCING → 冪等に現状態を返す。
  2. 同席・同時間帯の重複チェック（`CONFLICT`なら中断）。
  3. `SYNCING` に前進 → `EbicaService.createReservation()`。
  4. 成功: `CONFIRMED / SYNCED` ＋ ebica ID等保存 → お客様へ確定通知。
  5. 失敗: `PENDING` 維持 / `FAILED` 記録 → スタッフへエラー通知（`EBICA_SYNC_FAILED`）。**お客様へ確定通知しない**。
- 監査ログ記録（AuditService）。

### 顧客・カルテ

| メソッド | パス | 権限 | 説明 |
| --- | --- | --- | --- |
| GET | `/api/admin/customers` | STAFF+ | 検索（氏名/電話/LINE/メール/顧客ID） |
| GET | `/api/admin/customers/:id` | STAFF+ | カルテ（嗜好/来店履歴/メモ） |
| PATCH | `/api/admin/customers/:id` | STAFF+ | カルテ編集（好み/アレルギー等） |
| GET | `/api/admin/customers/:id/visits` | STAFF+ | 来店履歴 |
| GET | `/api/admin/customers/:id/notes` | STAFF+ | スタッフメモ一覧（内部専用） |
| POST | `/api/admin/customers/:id/notes` | STAFF+ | メモ追加 |
| PATCH | `/api/admin/notes/:noteId` | STAFF+ | メモ編集 |
| DELETE | `/api/admin/notes/:noteId` | MANAGER+ | メモ削除 |

### コース

| メソッド | パス | 権限 |
| --- | --- | --- |
| GET/POST | `/api/admin/courses` | MANAGER+ |
| PATCH/DELETE | `/api/admin/courses/:id` | MANAGER+ |

（`isPublished`, `sortOrder`, `availableDays`, 人数, 金額, 所要時間を管理）

### 店舗設定・営業時間

| メソッド | パス | 権限 |
| --- | --- | --- |
| GET/PUT | `/api/admin/settings/store` | MANAGER+ |
| GET/PUT | `/api/admin/settings/business-hours` | MANAGER+ |
| GET/POST/PATCH/DELETE | `/api/admin/tables` | MANAGER+ |

### ダッシュボード

| メソッド | パス | 説明 |
| --- | --- | --- |
| GET | `/api/admin/dashboard` | 今日/明日/未確認/週/月/新規/リピーター/要注意/同期エラー の集計 |

### 監査ログ

| メソッド | パス | 権限 |
| --- | --- | --- |
| GET | `/api/admin/audit-logs` | ADMIN |

## 5. ebica連携の内部呼び出し（外部公開しない）

- API層は ebica を直接呼ばず、必ず `EbicaService` 経由。インターフェースは [ebica-integration.md](./ebica-integration.md)。

## 6. バリデーション方針

- Zodスキーマは `src/lib/validation/` に集約し、フォーム(LIFF)とAPIで共有。
- 日付/時刻は保存はUTC、表示はJST。`reservedAt` で重複判定。
- 電話・メールは形式検証。人数はコースの`min/maxGuests`と突き合わせ。

## 7. レート制限・保護

- LIFFの予約作成は同一LINEユーザーの短時間連投を制限（スパム/二重送信対策）。
- 管理APIはセッション＋CSRF対策（Auth.js/SameSite）。詳細 [security.md](./security.md)。
