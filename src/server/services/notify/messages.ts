import { PURPOSE_LABELS, COMPANION_LABELS } from "@/lib/enums";

// 日付フォーマット（JST）
const WD = ["日", "月", "火", "水", "木", "金", "土"];

export function formatJa(date: Date): string {
  const d = new Date(date);
  const m = d.getMonth() + 1;
  const day = d.getDate();
  const w = WD[d.getDay()];
  return `${m}月${day}日（${w}）`;
}

export interface ReservationMessageData {
  customerName: string;
  reservedAt: Date;
  reservedTime: string;
  partySize: number;
  courseName?: string | null;
  purpose?: string | null;
  companionType?: string | null;
  companionNote?: string | null;
  requestNote?: string | null;
  allergies?: string[];
  visitNumber?: number | null;
  adminUrl?: string;
}

// お客様へ: 予約受付（確定ではない）— 設計書 line-integration.md 5.2
export function customerReceivedMessage(d: ReservationMessageData): string {
  return [
    "【予約リクエストを承りました】",
    "ご予約内容を店舗で確認のうえ、改めて確定のご連絡をいたします。",
    "",
    `日時：${formatJa(d.reservedAt)} ${d.reservedTime}`,
    `人数：${d.partySize}名`,
    d.courseName ? `コース：${d.courseName}` : "",
    "",
    "※この時点ではご予約は確定しておりません。",
  ]
    .filter(Boolean)
    .join("\n");
}

// お客様へ: 予約確定 — 設計書 line-integration.md 5.3
export function customerConfirmedMessage(d: ReservationMessageData): string {
  return [
    "【ご予約確定のお知らせ】",
    `${d.customerName}様`,
    "この度はご予約ありがとうございます。",
    "",
    `${formatJa(d.reservedAt)} ${d.reservedTime}`,
    `${d.partySize}名様`,
    d.courseName ? `${d.courseName}` : "",
    "",
    "にて承りました。当日のご来店をスタッフ一同お待ちしております。",
  ]
    .filter(Boolean)
    .join("\n");
}

// お客様へ: 予約拒否
export function customerRejectedMessage(d: ReservationMessageData): string {
  return [
    "【ご予約に関するお知らせ】",
    `${d.customerName}様`,
    "誠に申し訳ございませんが、ご希望の日時はご予約をお承りできませんでした。",
    "",
    `ご希望日時：${formatJa(d.reservedAt)} ${d.reservedTime}`,
    "",
    "別の日時でのご予約を心よりお待ちしております。",
  ].join("\n");
}

// スタッフへ: 新規予約リクエスト — 設計書 line-integration.md 5.1
export function staffNewRequestMessage(d: ReservationMessageData): string {
  const lines = [
    "【予約リクエスト】",
    "",
    `${d.customerName}様`,
    `${formatJa(d.reservedAt)} ${d.reservedTime} / ${d.partySize}名${
      d.courseName ? ` / ${d.courseName}` : ""
    }`,
  ];
  if (d.visitNumber != null) {
    lines.push(
      d.visitNumber <= 1
        ? "ご来店：初めてのお客様です"
        : `ご来店：${d.visitNumber}回目`,
    );
  }
  if (d.purpose) lines.push("", `利用目的：${PURPOSE_LABELS[d.purpose] ?? d.purpose}`);
  const companion =
    d.companionNote ??
    (d.companionType ? COMPANION_LABELS[d.companionType] : undefined);
  if (companion) lines.push(`同伴者：${companion}`);
  if (d.allergies && d.allergies.length > 0)
    lines.push(`⚠アレルギー：${d.allergies.join("、")}`);
  if (d.requestNote) lines.push("", `ご要望：${d.requestNote}`);
  if (d.adminUrl) lines.push("", `▼予約内容を見る\n${d.adminUrl}`);
  return lines.join("\n");
}

// スタッフへ: ebicaエラー — 設計書 line-integration.md 5.4
export function staffEbicaErrorMessage(
  d: ReservationMessageData & { error: string },
): string {
  return [
    "【重要】ebicaへの予約登録に失敗しました。",
    `お客様：${d.customerName}様`,
    `日時：${formatJa(d.reservedAt)} ${d.reservedTime}`,
    `エラー：${d.error}`,
    "ebica側の予約状況を確認してください。",
  ].join("\n");
}
