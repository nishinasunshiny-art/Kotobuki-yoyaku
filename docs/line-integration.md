# LINE連携設計書 (line-integration.md)

- 利用: **LINE Messaging API**（通知）＋ **LIFF**（予約フォーム）
- SDK: `@line/bot-sdk`
- 秘匿情報（Channel Secret / Access Token / LIFF ID）は環境変数管理・Git非コミット（[security.md](./security.md)）。

## 1. 全体像

```
お客様のLINE
  ├ リッチメニュー/トーク「予約する」
  │     ↓ LIFF起動
  │  LIFFフォーム(/liff/reserve) ── IDトークン ──▶ /api/reservations
  │
  └ 各種通知（受付/確定/拒否）◀── Push Message ── NotifyService

店舗スタッフ（公式LINEの通知先: グループ or 個別）
  └ 新規リクエスト/エラー通知 ◀── Push Message ── NotifyService
```

## 2. 関係モデル（第27項）

```
LINE User ID → LineUser → Customer → Reservation → Visit
```

- 友だち追加(follow)時に `LineUser` を作成/更新。
- 予約時、LIFFのIDトークンから得た LINE User ID で `Customer` を upsert し紐付け。

## 3. Webhook

### エンドポイント: `POST /api/line/webhook`

- **署名検証必須**: リクエストヘッダ `x-line-signature` を Channel Secret で HMAC-SHA256 検証。不一致は 401。
- 冪等・高速応答: LINEは失敗時に再送するため、受信後すぐ200を返し、重い処理は非同期実行。
- 扱うイベント（初期）:
  | event | 処理 |
  | --- | --- |
  | `follow` | LineUser作成/更新。ウェルカム＋予約導線 |
  | `unfollow` | LineUserにフラグ（任意） |
  | `message` | 「予約」等キーワードで予約LIFF案内。問い合わせ受け（Phase2） |
  | `postback` | 予約状況確認・キャンセル導線（Phase2） |

## 4. LIFF（予約フォーム）

- LIFFアプリを1つ作成し、`/liff/reserve` を表示。
- クライアントで `liff.init()` → `liff.getIDToken()` を取得し、API呼び出し時に送付。
- サーバは **IDトークンを検証**（LINEの検証エンドポイント/公開鍵）し、LINE User ID を確定。改ざん防止のため、クライアント申告のUser IDは信用しない。
- フォーム項目・ステップは [screens.md](./screens.md) L-1。

## 5. 通知メッセージ（Push）

`NotifyService` が Messaging API の Push Message で送信。送信結果は `Notification` に記録。

### 5.1 スタッフへ: 新規予約リクエスト（第12項）

```
【予約リクエスト】

山田 太郎様
9月15日 19:00 / 2名 / おまかせコース

利用目的：誕生日
同伴者：妻
ご要望：妻の誕生日なので、可能であれば少し特別な対応をお願いしたいです。

▼顧客カルテを見る（管理画面リンク）
▼予約内容を見る（管理画面リンク）
```

- リンクは管理画面の該当URL（認証必須）。

### 5.2 お客様へ: 予約受付（確定ではない）（第30項）

```
【予約リクエストを承りました】
ご予約内容を店舗で確認のうえ、改めて確定のご連絡をいたします。

日時：9月15日 19:00
人数：2名
コース：おまかせコース
```

- **この段階で「確定」と誤認させない**。

### 5.3 お客様へ: 予約確定（第29項）

```
【ご予約確定のお知らせ】
山田 太郎様
この度はご予約ありがとうございます。

9月15日（火）19:00 / 2名様 / おまかせコース

にて承りました。当日のご来店をスタッフ一同お待ちしております。
```

- **ebica登録成功後のみ送信**（[ebica-integration.md](./ebica-integration.md) 参照）。

### 5.4 スタッフへ: ebicaエラー（第19項）

```
【重要】ebicaへの予約登録に失敗しました。
お客様：山田 太郎様
日時：9/15 19:00
エラー：<エラー概要>
ebica側の予約状況を確認してください。
```

### 5.5 お客様へ: 予約拒否

- 丁重な文面で満席等を通知（テンプレート化）。

## 6. 通知の信頼性

- 送信は `Notification`（PENDING→SENT/FAILED）で記録し、失敗時は再送/スタッフ画面に表示。
- 確定通知の送信失敗は「予約はCONFIRMEDだが通知未達」を検知できるようにする（ダッシュボードに表示候補）。

## 7. 必要な環境変数

```
LINE_CHANNEL_SECRET=
LINE_CHANNEL_ACCESS_TOKEN=
LINE_LIFF_ID=
LINE_STAFF_NOTIFY_TARGET=   # スタッフ通知先(グループID等・要確認)
```

## 8. 要確認事項

- スタッフ通知先はグループLINEか個別か（requirements 第10項）。
- 公式アカウントのプラン（Push上限・Messaging API可否）。
- リッチメニュー構成（Phase2: 予約/状況確認/問い合わせ）。
