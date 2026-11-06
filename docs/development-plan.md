# 開発計画書 (development-plan.md)

## 0. 開発ルール（第39項・厳守）

- Rule 1: いきなり大量のコードを書かない。要件→構成→DB→API→画面→計画を先に作る（**本docs群で完了**）。
- Rule 2: 不明仕様を勝手に決めない（特に **ebica API は推測禁止**）。
- Rule 3: 後から機能追加しやすい設計。
- Rule 4: 型安全（TypeScript + Zod + Prisma）。
- Rule 5: バリデーション必須。
- Rule 6: エラー処理必須。
- Rule 7: 重要処理にテスト。

## 1. マイルストーン

### Phase 0 — 設計レビュー（現在地）
- [x] `/docs` 9文書作成
- [ ] **ステークホルダー確認（この設計で問題ないか）** ← ここで一旦停止
- [ ] オープン事項（requirements 第10項）の回答取得

### Phase 1 — MVP実装
指示書の1〜13を対象。ebicaは **Mock**。

推奨実装順:
1. プロジェクト基盤: Next.js + TS + Tailwind + Prisma + Docker(compose: app+postgres) + `.env.example`
2. Prismaスキーマ実装＋初回マイグレーション＋seed（管理者/店舗設定/コース/席）
3. スタッフ認証（Auth.js Credentials）＋ 権限チェック層 ＋ `/admin` ガード
4. コース管理（CRUD, 公開/非公開/表示順）
5. 店舗設定・営業時間・席管理
6. LIFF予約フォーム ＋ `POST /api/reservations`（Zod検証, 営業時間/締切/コース整合）
7. Customer upsert（LINE User ID紐付け）
8. 予約一覧・予約詳細（顧客/今回/過去情報）
9. 顧客カルテ（嗜好・アレルギー・履歴・メモ）＋ スタッフメモ（内部専用）
10. 予約確定フロー（トランザクション＋ロック＋idempotencyKey）→ **MockEbicaAdapter** 連携
11. LINE通知: 受付 / 確定 / 拒否 / スタッフ新規 / エラー（NotifyService）
12. ダッシュボード集計
13. 監査ログ記録・閲覧
14. テスト: 予約確定・二重確定防止・ebica失敗時フロー・Zod検証

**Phase 1 完了条件（Definition of Done）**
- お客様がLIFFで予約リクエスト → スタッフ通知 → お客様受付通知。
- スタッフが確定 → Mock ebica成功 → CONFIRMED/SYNCED → お客様確定通知。
- ebica失敗（Mock強制失敗）時、確定にせず・お客様へ確定通知せず・スタッフへエラー通知。
- スタッフA/B同時確定でも二重登録されない（テストで担保）。
- スタッフメモがお客様に一切表示されない。
- 秘匿情報がGitに含まれない。管理画面が認証必須。

### Phase 2 — 実ebica連携・整合性強化
指示書14〜20。**ebica正式仕様の入手が前提**。
1. ebica仕様レビュー（[ebica-integration.md](./ebica-integration.md) 第9項チェックリスト）
2. `HttpEbicaAdapter` 実装（認証/マッピング/エラー正規化）
3. 席登録 (`assignTable`) / 空席確認 (`checkAvailability`) の対応範囲確定・実装
4. 予約変更 (`updateReservation`) / キャンセル (`cancelReservation`) 連携
5. エラーハンドリング強化（タイムアウト時の照合・再試行方針）
6. 二重予約防止の本番強化（部分ユニークインデックス・冪等照合）
7. `EBICA_ADAPTER=http` へ切替、Mockはテスト用に保持

### Phase 3 — 体験・分析・AI
指示書21〜25。
- 来店前リマインド / 来店後お礼LINE / 誕生日・記念日リマインド
- 顧客分析（常連/新規/休眠、キャンセル率、売上）
- AI接客提案（蓄積データから「今回の接客ポイント」生成）
- VIP/顧客ランク管理

## 2. 将来拡張の設計上の布石（第36・37項）

- **AI**: 予約/顧客/履歴/メモを構造化保存済み → `AiSuggestionService` を後付け。今回はデータ蓄積を最優先。
- **複数店舗**: `storeId` 列を見据えた設計（要確認事項の回答で確定）。
- **通知拡張**: `NotifyService` 抽象化でリマインド等を追加容易に。
- **ロール**: `role` ＋権限関数で段階拡張。

## 3. テスト方針（Rule 7）

| 対象 | 種別 | 重点 |
| --- | --- | --- |
| 予約確定 | 単体/結合 | 状態遷移・トランザクション |
| 二重確定/二重登録防止 | 結合 | 同時実行・idempotencyKey・部分ユニーク |
| ebica失敗フロー | 単体 | 確定にしない・通知制御 |
| Zod検証 | 単体 | 境界値・不正入力 |
| 権限チェック | 単体 | ロール別アクセス |
| Webhook署名検証 | 単体 | 改ざん検知 |

- 単体: Vitest。E2E（任意/Phase後半）: Playwright。

## 4. リスクと対応

| リスク | 対応 |
| --- | --- |
| ebica仕様が長期未確定 | Mockで全フロー完成させ、業務価値をPhase1で先行提供 |
| タイムアウトで二重予約 | idempotencyKey＋照合方針（Phase2で実仕様に合わせ確定） |
| 個人情報漏えい | [security.md](./security.md) の対策・ログ最小化・権限徹底 |
| LINE通知未達 | Notificationログ・再送・ダッシュボード可視化 |

## 5. 見積り（粗い目安・要調整）

- Phase 1: 基盤〜MVP。まとまった実装期間が必要（詳細はレビュー後にタスク分解して提示）。
- Phase 2: ebica仕様入手後に確定。
- Phase 3: 順次。

## 6. 次アクション

1. 本設計（docs 9文書）のレビュー・承認。
2. オープン事項（requirements 第10項）の回答。
3. 承認後、Phase 1 の「1. プロジェクト基盤」から実装開始。
