# データベース設計書 (database.md)

- DB: PostgreSQL / ORM: Prisma
- 命名: テーブルは複数形snake_case（`@@map`）、Prismaモデルはパスカル。
- 共通: `id` は `cuid()`、`createdAt` / `updatedAt` を全テーブルに付与。

## 1. ER 概要

```
StaffUser ──< AuditLog
StaffUser ──< CustomerNote (author)

LineUser 1──1 Customer
Customer 1──< Reservation
Customer 1──< Visit
Customer 1──< CustomerNote

Course   1──< Reservation
Table    1──< Reservation (assignedTable, 任意)

Reservation 1──1 Visit           (COMPLETED時に生成)
Reservation 1──< EbicaSyncLog
Reservation 1──< Notification

StoreSetting 1──< BusinessHour
```

指示書のテーブル群（第31項）を以下にマッピング。

| 指示書のテーブル | 本設計 | 備考 |
| --- | --- | --- |
| users / staff_users | `StaffUser` | スタッフ＝認証ユーザーとして統合 |
| customers | `Customer` | 顧客カルテ本体 |
| customer_notes | `CustomerNote` | スタッフ専用メモ |
| reservations / reservation_requests | `Reservation` | 「リクエスト＝status:PENDING」として1テーブルに統合（下記理由） |
| courses | `Course` | |
| tables | `Table` | |
| visits | `Visit` | 来店履歴 |
| line_users | `LineUser` | LINE User ID紐付け |
| notifications | `Notification` | 送信通知ログ |
| ebica_sync_logs | `EbicaSyncLog` | ebica連携の監査 |
| store_settings | `StoreSetting` | |
| business_hours | `BusinessHour` | |
| （追加） | `AuditLog` | 操作監査（第33項） |

> **reservation_requests を独立テーブルにしない理由**: リクエストと確定予約はライフサイクルが連続し、同じ属性（日時/人数/コース/要望）を持つ。別テーブルにすると確定時にデータ移送が必要で二重管理・不整合のリスク。`status` で表現し、`requestedAt`/`confirmedAt` 等のタイムスタンプで局面を記録する方が安全（Rule 3）。
> なお「リクエスト時のお客様入力スナップショット」は編集で失われないよう `Reservation` に保存し、確定時に上書きしない運用とする。

## 2. Enum 定義

```prisma
enum StaffRole {
  ADMIN
  MANAGER
  STAFF
}

enum ReservationStatus {
  PENDING     // 予約リクエスト（未確定）
  CONFIRMED   // 確定（ebica登録成功）
  REJECTED    // スタッフ拒否
  CANCELLED   // キャンセル
  COMPLETED   // 来店完了
  NO_SHOW     // 無断キャンセル
}

enum EbicaSyncStatus {
  NOT_SYNCED
  SYNCING
  SYNCED
  FAILED
}

enum DrinkPreference {
  DRINKS       // お酒を飲む
  NON_DRINKER  // 飲まない
  UNKNOWN
}

enum CompanionType {
  PARTNER      // 恋人・パートナー
  FAMILY       // 家族
  FRIEND       // 友人
  BUSINESS     // 接待・仕事関係
  ALONE        // 一人
  OTHER
}

enum VisitPurpose {
  CASUAL       // 普段の食事
  BIRTHDAY     // 誕生日
  ANNIVERSARY  // 記念日
  DATE         // デート
  ENTERTAINMENT// 接待
  DINING       // 会食
  OTHER
}

enum ServicePreference {
  QUIET        // ゆっくり食事を楽しみたい
  TALKATIVE    // スタッフとの会話も楽しみたい
  OMAKASE      // おすすめをお任せしたい
  SPECIAL      // 特別な対応を希望
  OTHER
}

enum TableStatus {
  AVAILABLE
  RESERVED
  OUT_OF_SERVICE
}

enum NotificationType {
  RESERVATION_RECEIVED   // お客様へ 受付
  RESERVATION_CONFIRMED  // お客様へ 確定
  RESERVATION_REJECTED   // お客様へ 拒否
  STAFF_NEW_REQUEST      // スタッフへ 新規リクエスト
  STAFF_EBICA_ERROR      // スタッフへ ebicaエラー
  REMINDER               // Phase3
}

enum NotificationChannel { LINE EMAIL }
enum NotificationStatus  { PENDING SENT FAILED }
```

## 3. Prisma スキーマ（ドラフト）

```prisma
// ---------- 認証・スタッフ ----------
model StaffUser {
  id           String    @id @default(cuid())
  email        String    @unique
  name         String
  passwordHash String                        // 平文保存しない（security.md）
  role         StaffRole @default(STAFF)
  isActive     Boolean   @default(true)
  lastLoginAt  DateTime?
  createdAt    DateTime  @default(now())
  updatedAt    DateTime  @updatedAt

  notes        CustomerNote[]
  auditLogs    AuditLog[]

  @@map("staff_users")
}

// ---------- LINE ユーザー ----------
model LineUser {
  id           String   @id @default(cuid())
  lineUserId   String   @unique            // LINEの userId (U...)
  displayName  String?
  pictureUrl   String?
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt

  customer     Customer?

  @@map("line_users")
}

// ---------- 顧客（カルテ本体） ----------
model Customer {
  id             String   @id @default(cuid())
  // storeId      String?                    // 複数店舗対応の余地（要確認）
  lineUserId     String?  @unique
  lineUser       LineUser? @relation(fields: [lineUserId], references: [lineUserId])

  name           String
  phone          String?
  email          String?

  firstVisitAt   DateTime?
  lastVisitAt    DateTime?
  visitCount     Int      @default(0)       // 来店回数(COMPLETED)
  reservationCount Int    @default(0)       // 累計予約回数

  // 嗜好（カルテ）
  likes          String[]  @default([])     // 好きな食材
  dislikes       String[]  @default([])     // 苦手な食材（アレルギーと別）
  allergies      String[]  @default([])     // アレルギー（重要・独立）
  drinkPreference DrinkPreference @default(UNKNOWN)

  servicePreference ServicePreference?      // 接客希望（代表値）
  typicalCompanion  String?                 // 同伴者情報（例:「妻との来店が多い」）
  anniversary       DateTime?               // 記念日
  birthday          DateTime?

  createdAt      DateTime @default(now())
  updatedAt      DateTime @updatedAt

  reservations   Reservation[]
  visits         Visit[]
  notes          CustomerNote[]

  @@index([phone])
  @@index([email])
  @@index([name])
  @@map("customers")
}

// ---------- スタッフ専用メモ（顧客非表示） ----------
model CustomerNote {
  id         String   @id @default(cuid())
  customerId String
  customer   Customer @relation(fields: [customerId], references: [id], onDelete: Cascade)
  authorId   String?
  author     StaffUser? @relation(fields: [authorId], references: [id])
  body       String                        // お客様には絶対に表示しない
  createdAt  DateTime @default(now())
  updatedAt  DateTime @updatedAt

  @@index([customerId])
  @@map("customer_notes")
}

// ---------- コース ----------
model Course {
  id              String   @id @default(cuid())
  name            String
  description     String?
  priceYen        Int
  durationMinutes Int?                       // 所要時間
  minGuests       Int      @default(1)
  maxGuests       Int?
  availableDays   Int[]    @default([])      // 0=日..6=土 空=全日
  isPublished     Boolean  @default(true)    // 公開/非公開
  sortOrder       Int      @default(0)       // 表示順
  createdAt       DateTime @default(now())
  updatedAt       DateTime @updatedAt

  reservations    Reservation[]

  @@map("courses")
}

// ---------- 席（自作システム側でも保持） ----------
model Table {
  id        String      @id @default(cuid())
  name      String                          // 例: カウンター1, 個室A
  capacity  Int
  status    TableStatus @default(AVAILABLE)
  ebicaTableId String?                       // ebica側テーブルID（判明後に紐付け）
  createdAt DateTime    @default(now())
  updatedAt DateTime    @updatedAt

  reservations Reservation[]

  @@map("tables")
}

// ---------- 予約（リクエスト〜確定〜完了） ----------
model Reservation {
  id            String   @id @default(cuid())
  // storeId    String?

  customerId    String
  customer      Customer @relation(fields: [customerId], references: [id])
  courseId      String?
  course        Course?  @relation(fields: [courseId], references: [id])
  assignedTableId String?
  assignedTable Table?   @relation(fields: [assignedTableId], references: [id])

  // 予約内容
  reservedDate  DateTime                    // 来店希望日（日付）
  reservedTime  String                      // "19:00"（表示・入力用）
  reservedAt    DateTime                    // 日時結合（重複判定・ソート用, UTC保存）
  partySize     Int

  status        ReservationStatus @default(PENDING)

  // お客様入力スナップショット（確定後も保持）
  companionType     CompanionType?
  companionNote     String?                 // 「妻」など自由記述
  purpose           VisitPurpose?
  servicePreference ServicePreference?
  requestNote       String?                 // その他要望（自由記述）
  mealNote          String?                 // その他食事要望
  // 入力時点のアレルギー/苦手/好き（顧客カルテと別に予約時点の申告を保持）
  allergiesAtRequest String[] @default([])
  dislikesAtRequest  String[] @default([])
  likesAtRequest     String[] @default([])

  // ebica連携
  ebicaSyncStatus     EbicaSyncStatus @default(NOT_SYNCED)
  ebicaReservationId  String?               // ebica予約ID
  ebicaTableId        String?               // ebica席ID
  ebicaRegisteredAt   DateTime?             // ebica側登録日時
  ebicaResponse       Json?                 // APIレスポンス保存
  idempotencyKey      String?  @unique      // 確定処理の冪等キー（二重登録防止）

  // ライフサイクル
  requestedAt   DateTime  @default(now())
  confirmedAt   DateTime?
  rejectedAt    DateTime?
  cancelledAt   DateTime?
  completedAt   DateTime?
  confirmedById String?                     // 確定操作者(StaffUser.id, 監査用)

  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt

  visit         Visit?
  syncLogs      EbicaSyncLog[]
  notifications Notification[]

  @@index([customerId])
  @@index([status])
  @@index([reservedAt])
  @@index([ebicaSyncStatus])
  // 二重予約防止の部分ユニーク（下記「4. 制約」参照。Prismaでは生SQL/migrationで付与）
  @@map("reservations")
}

// ---------- 来店履歴 ----------
model Visit {
  id            String   @id @default(cuid())
  customerId    String
  customer      Customer @relation(fields: [customerId], references: [id])
  reservationId String?  @unique
  reservation   Reservation? @relation(fields: [reservationId], references: [id])

  visitedAt     DateTime
  partySize     Int
  courseName    String?                     // 履歴表示用に名称スナップショット
  companionNote String?
  purpose       VisitPurpose?
  summary       String?                     // 「日本酒を注文」等の履歴メモ
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt

  @@index([customerId])
  @@map("visits")
}

// ---------- 通知ログ ----------
model Notification {
  id            String   @id @default(cuid())
  type          NotificationType
  channel       NotificationChannel @default(LINE)
  status        NotificationStatus  @default(PENDING)
  toLineUserId  String?
  reservationId String?
  reservation   Reservation? @relation(fields: [reservationId], references: [id])
  payload       Json?
  error         String?
  sentAt        DateTime?
  createdAt     DateTime @default(now())

  @@index([reservationId])
  @@map("notifications")
}

// ---------- ebica同期ログ ----------
model EbicaSyncLog {
  id            String   @id @default(cuid())
  reservationId String
  reservation   Reservation @relation(fields: [reservationId], references: [id])
  operation     String                      // createReservation / cancel / assignTable ...
  idempotencyKey String?
  request       Json?
  response      Json?
  success       Boolean
  errorMessage  String?
  createdAt     DateTime @default(now())

  @@index([reservationId])
  @@map("ebica_sync_logs")
}

// ---------- 店舗設定 ----------
model StoreSetting {
  id                 String   @id @default(cuid())
  storeName          String
  closedDays         Int[]    @default([])  // 定休日 0=日..6=土
  reservationOpenTime  String?              // 予約受付開始時間 "17:00"
  reservationCloseTime String?              // 予約受付終了時間 "23:00"
  lastReservationTime  String?              // 最終予約時間 "22:00"
  bookableDaysAhead    Int    @default(30)  // 予約可能日数
  cutoffMinutes        Int    @default(60)  // 予約締切（何分前まで）
  createdAt          DateTime @default(now())
  updatedAt          DateTime @updatedAt

  businessHours      BusinessHour[]

  @@map("store_settings")
}

// ---------- 営業時間（曜日別） ----------
model BusinessHour {
  id            String   @id @default(cuid())
  storeSettingId String
  storeSetting  StoreSetting @relation(fields: [storeSettingId], references: [id], onDelete: Cascade)
  dayOfWeek     Int                          // 0=日..6=土
  openTime      String                       // "17:00"
  closeTime     String                       // "23:00"
  isClosed      Boolean  @default(false)
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt

  @@unique([storeSettingId, dayOfWeek])
  @@map("business_hours")
}

// ---------- 監査ログ ----------
model AuditLog {
  id         String   @id @default(cuid())
  actorId    String?
  actor      StaffUser? @relation(fields: [actorId], references: [id])
  action     String                          // RESERVATION_CONFIRM / CUSTOMER_UPDATE ...
  targetType String                          // "Reservation" / "Customer" ...
  targetId   String?
  metadata   Json?                           // 変更差分など（個人情報は最小限）
  ip         String?
  createdAt  DateTime @default(now())

  @@index([targetType, targetId])
  @@index([actorId])
  @@map("audit_logs")
}
```

## 4. 二重予約・二重登録防止のためのDB制約（第17・20項）

Prisma標準の`@@unique`に加え、migrationで以下を付与する。

1. **確定予約の重複防止（同席・同時間帯）**
   - 部分ユニークインデックス（PostgreSQL）:
     ```sql
     CREATE UNIQUE INDEX uniq_confirmed_table_slot
       ON reservations ("assignedTableId", "reservedAt")
       WHERE status = 'CONFIRMED' AND "assignedTableId" IS NOT NULL;
     ```
   - 席未割当運用の場合は、確定処理内で「同時間帯の合計人数 ≤ 収容能力」をトランザクションで検証。
2. **確定処理の冪等性**
   - `reservations.idempotencyKey @unique`。同一確定操作の再送は同キーで弾く（第20項）。
3. **ebica予約IDの一意化**
   - ebica予約ID確定後は `ebicaReservationId` にユニーク制約を付与（実仕様確定後、Phase2）。
4. **行ロック**
   - 確定時は `prisma.$transaction` 内で対象行を `SELECT ... FOR UPDATE`（Prismaは`$queryRaw`併用）し、
     スタッフA/Bの同時確定を直列化。

## 5. 初期データ (seed)

- `StaffUser`: 管理者1名（`ADMIN`、パスワードはハッシュ化。初期値は`.env`から）。
- `StoreSetting` + `BusinessHour`: しゃぶ邸 ことぶきの営業時間雛形。
- `Course`: サンプル（おまかせコース 等）。
- `Table`: サンプル席（カウンター/個室）。

## 6. 保持・削除ポリシー（個人情報）

- 顧客/予約の物理削除は行わず、必要に応じて論理削除・匿名化を将来追加（`deletedAt`/匿名化）。
- ログ（AuditLog / EbicaSyncLog / Notification）には**氏名・電話等の生の個人情報を極力残さない**（IDで参照）。詳細は [security.md](./security.md)。
