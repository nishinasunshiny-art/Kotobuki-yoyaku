# ebica連携設計書 (ebica-integration.md)

## ⚠️ 大前提（第2項・Rule 2）

> **ebica API の仕様は現時点で未確定である。**
> 存在しないエンドポイント・パラメータ・レスポンス仕様を**推測して実装してはならない**。
> 本書では「自作システム側のインターフェースと契約」だけを確定させ、
> ebica固有のHTTP詳細（URL/認証/フィールド名）は**すべて TBD（正式仕様確定後に実装）**とする。

## 1. 設計方針

- ebica連携は **Adapter / Service 層として完全に切り離す**。
- 上位（API・UI・ReservationService）は **ebicaの実体を知らない**。`EbicaService` の抽象メソッドだけを使う。
- 初期は `MockEbicaAdapter` を実装。正式仕様確定後に `HttpEbicaAdapter` を追加し、**差し替えるだけ**で移行可能にする。
- 切替は環境変数 `EBICA_ADAPTER=mock|http` で `EbicaService` が注入するアダプタを選択。

```
ReservationService
      │  （ebicaの詳細を知らない）
      ▼
  EbicaService                      ← リトライ/ログ/冪等の共通処理
      │
      ▼
  EbicaAdapter (interface)          ← 契約はこの1点に集約
   ├ MockEbicaAdapter   (Phase1)    ← 決定的な擬似応答
   └ HttpEbicaAdapter   (Phase2)    ← 実API（仕様確定後のみ実装）
```

ディレクトリ:
```
src/server/services/ebica/
  EbicaAdapter.ts     # interface
  MockEbicaAdapter.ts
  HttpEbicaAdapter.ts # Phase2（現時点では未実装スタブ or 不在）
  EbicaService.ts
  types.ts
```

## 2. Adapter インターフェース（指示書 第15項に準拠・確定）

```ts
export interface EbicaAdapter {
  checkAvailability(params: CheckAvailabilityParams): Promise<AvailabilityResult>;
  createReservation(params: CreateReservationParams): Promise<CreateReservationResult>;
  updateReservation(params: UpdateReservationParams): Promise<UpdateReservationResult>;
  cancelReservation(params: CancelReservationParams): Promise<CancelReservationResult>;
  assignTable(params: AssignTableParams): Promise<AssignTableResult>;
}
```

## 3. 型定義（自作システム側の契約 / types.ts）

> これらは**自作システム内部の型**であり、ebicaのフィールド名ではない。
> `HttpEbicaAdapter` 実装時に、正式仕様に合わせて内部↔ebicaのマッピングをAdapter内で行う。

```ts
// 共通
export interface EbicaResultBase {
  success: boolean;
  raw?: unknown;          // ebicaの生レスポンス（監査保存用, EbicaSyncLog.response）
  errorCode?: string;     // 自作システム側で正規化したコード
  errorMessage?: string;
}

// 冪等キー: createReservation は必ず受け取る（二重登録防止, 第20項）
export interface CreateReservationParams {
  idempotencyKey: string;         // 必須。同一確定操作の一意キー
  reservationId: string;          // 自作システムの予約ID（外部照合用）
  reservedAt: string;             // ISO8601（JST→適切に変換はAdapter内）
  partySize: number;
  courseName?: string;
  tableId?: string;               // 自作システムのTable.id（席割当がある場合）
  customer: {
    name: string;
    phone?: string;
    email?: string;
  };
  note?: string;                  // 要望等（ebicaに渡せる範囲は仕様確定後）
}

export interface CreateReservationResult extends EbicaResultBase {
  ebicaReservationId?: string;    // ebica予約ID
  ebicaTableId?: string;          // ebica席ID
  registeredAt?: string;          // ebica側登録日時
}

export interface CheckAvailabilityParams {
  reservedAt: string;
  partySize: number;
  durationMinutes?: number;
}
export interface AvailabilityResult extends EbicaResultBase {
  available?: boolean;
  candidateTableIds?: string[];
}

export interface UpdateReservationParams {
  idempotencyKey: string;
  ebicaReservationId: string;
  reservedAt?: string;
  partySize?: number;
  tableId?: string;
  note?: string;
}
export interface UpdateReservationResult extends EbicaResultBase {}

export interface CancelReservationParams {
  idempotencyKey: string;
  ebicaReservationId: string;
  reason?: string;
}
export interface CancelReservationResult extends EbicaResultBase {}

export interface AssignTableParams {
  idempotencyKey: string;
  ebicaReservationId: string;
  tableId: string;
}
export interface AssignTableResult extends EbicaResultBase {
  ebicaTableId?: string;
}
```

## 4. MockEbicaAdapter（Phase1）

- 実HTTP通信は行わず、**決定的**（同じ入力→同じ結果）に振る舞う。
- `createReservation`:
  - 冪等: 同じ `idempotencyKey` を再受信したら、初回と同じ `ebicaReservationId` を返す（メモリ or DBの `idempotencyKey` で判定）。
  - 成功時: `ebicaReservationId = "MOCK-" + idempotencyKey`、`ebicaTableId`（tableId指定時）、`registeredAt = now` を返す。
  - **障害テスト用**: 特定条件（例: `note` に `#failebica`、または環境変数 `EBICA_MOCK_FAIL=1`）で `success:false` を返し、エラー系フロー（第19項）を検証可能にする。
  - **タイムアウト再現**: `EBICA_MOCK_TIMEOUT=1` で遅延→タイムアウトを再現し、二重登録防止（第20項）を検証。
- `checkAvailability`: 既定では `available:true`（Mockでは席計算せず、自作DB側で人数/席の整合を担保）。
  - **空きなし再現**: `EBICA_MOCK_NO_AVAILABILITY=1` で `available:false` を返し、予約リクエストの事前判定ブロック（下記 5.1）を検証可能にする。
- `updateReservation` / `cancelReservation` / `assignTable`: 成功を返す（冪等）。

## 5. EbicaService（共通処理）

- 役割: アダプタ呼び出しに対する **リトライ方針・タイムアウト・ログ記録・冪等の徹底**。
- `createReservation` フロー:
  1. `EbicaSyncLog`（operation, idempotencyKey, request）を記録。
  2. Adapter呼び出し（タイムアウト設定）。
  3. 結果を `EbicaSyncLog`（response, success）へ更新。
  4. 成否を呼び出し元（ReservationService）へ返す。
- **リトライは慎重に**: `createReservation` はネットワークエラーでも**同じ idempotencyKey**でのみ再試行（二重登録防止）。タイムアウト時は「成功したか不明」として、
  - まず（実仕様確定後は）`idempotencyKey`/外部予約IDで**照合**して既登録を確認、
  - 確認できるまで自作側を勝手に CONFIRMED にしない。
- Phase1（Mock）では冪等キーだけで安全に再試行可能。
- `checkAvailability` フロー: Adapterへ問い合わせ（タイムアウト設定）し `AvailabilityResult` を返す。予約レコード作成前の事前判定のため `EbicaSyncLog` には記録しない。タイムアウト/例外は `success:false`（判定不能）として返す。

### 5.1 予約リクエスト時の空き事前判定

`ReservationService.createReservationRequest` は、PENDING作成の前に `ebicaService.checkAvailability` を呼ぶ（外部I/OなのでDBトランザクション外）。

- `available:false`（明確に空きなし）→ `ReservationError("NO_AVAILABILITY")` で**ブロック**（HTTP 409・お客様へ「空席がございません」を返す）。
- `success:false`（ebica障害/タイムアウト等で**判定不能**）→ **ブロックしない**。通常のリクエスト(PENDING)として受け付け、確定はスタッフ＋ebica登録成功で担保する（お客様をebica障害で弾かない方針）。
- Mock（現用）は既定で常に空きありのため非破壊。正式仕様確定後に `HttpEbicaAdapter.checkAvailability` を実装し `EBICA_ADAPTER=http` にすれば、同フローのまま実ebica判定へ切り替わる。

## 6. 二重登録防止の要点（第20項）

| リスク | 対策 |
| --- | --- |
| スタッフA/Bが同時確定 | DBトランザクション＋行ロック＋`reservations.idempotencyKey @unique`（[database.md](./database.md)） |
| タイムアウトで応答不明→再送で二重 | 同一 `idempotencyKey` を必ず再利用。ebica側は同キー/外部予約IDで冪等 or 照合（実仕様確定後） |
| Mockでの検証 | `EBICA_MOCK_TIMEOUT` / `EBICA_MOCK_FAIL` でフローをテスト |

- `idempotencyKey` の採番: 予約確定操作の開始時に生成（例: `reservationId + ":" + confirmAttemptId`）。同一予約の確定は同キーを再利用。

## 7. 席登録（第16項）

- ebica が席登録に対応するか**未確認**。そのため:
  - 自作システムは `Table`（ID/名称/収容/状態）を独自保持。
  - 確定時に席割当があれば `assignTable` を呼ぶ設計にしておくが、**実装可能範囲は正式仕様確定後に確定**。
  - Mockでは `assignTable` は成功を返すのみ。

## 8. 実装ステータスと移行

| 項目 | Phase1 | Phase2（仕様確定後） |
| --- | --- | --- |
| interface `EbicaAdapter` | 確定・実装 | 変更なし（安定） |
| `MockEbicaAdapter` | 実装 | テスト用途で継続 |
| `HttpEbicaAdapter` | **未実装（推測禁止）** | 正式仕様に基づき実装 |
| 認証/URL/フィールド | TBD | ebicaドキュメントに従い実装 |
| 席登録・空席確認 | Mockのみ | 対応可否を確認して実装 |

## 9. ebica正式仕様確認時に必要な情報（チェックリスト）

- [ ] ベースURL / 環境（本番・検証）
- [ ] 認証方式（APIキー / OAuth / トークン）とヘッダ
- [ ] 予約作成エンドポイントとリクエスト/レスポンススキーマ
- [ ] 冪等性の仕組み（Idempotency-Key対応可否）／外部予約ID照合の可否
- [ ] 予約更新・キャンセルのエンドポイント
- [ ] 席・テーブル登録/割当の可否とスキーマ
- [ ] 空席確認の可否
- [ ] エラーコード体系・レート制限・タイムアウト推奨値
- [ ] Webhook（ebica側変更の通知）有無
