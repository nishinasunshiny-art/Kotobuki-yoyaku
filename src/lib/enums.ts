// Enumの日本語ラベル。UI/通知で共通利用する。

// 「何回目の来店か」の表示ラベル。1=初回。未算出(null)は "-"。
export function visitNumberLabel(n?: number | null): string {
  if (n == null) return "-";
  return n <= 1 ? "初回" : `${n}回目`;
}

export const COMPANION_LABELS: Record<string, string> = {
  PARTNER: "恋人・パートナー",
  FAMILY: "家族",
  FRIEND: "友人",
  BUSINESS: "接待・仕事関係",
  ALONE: "一人",
  OTHER: "その他",
};

export const PURPOSE_LABELS: Record<string, string> = {
  CASUAL: "普段の食事",
  BIRTHDAY: "誕生日",
  ANNIVERSARY: "記念日",
  DATE: "デート",
  ENTERTAINMENT: "接待",
  DINING: "会食",
  OTHER: "その他",
};

export const SERVICE_LABELS: Record<string, string> = {
  QUIET: "ゆっくり食事を楽しみたい",
  TALKATIVE: "スタッフとの会話も楽しみたい",
  OMAKASE: "おすすめをお任せしたい",
  SPECIAL: "特別な対応を希望",
  OTHER: "その他",
};

export const DISH_EXPLANATION_LABELS: Record<string, string> = {
  NEEDED: "料理の説明が必要",
  NOT_NEEDED: "料理の説明は不要",
};

export const DRINK_LABELS: Record<string, string> = {
  DRINKS: "お酒を飲む",
  NON_DRINKER: "飲まない",
  UNKNOWN: "未回答",
};

export const RESERVATION_STATUS_LABELS: Record<string, string> = {
  PENDING: "リクエスト（未確認）",
  CONFIRMED: "確定",
  REJECTED: "拒否",
  CANCELLED: "キャンセル",
  COMPLETED: "来店完了",
  NO_SHOW: "無断キャンセル",
};

export const EBICA_SYNC_LABELS: Record<string, string> = {
  NOT_SYNCED: "未同期",
  SYNCING: "同期中",
  SYNCED: "同期済み",
  FAILED: "同期失敗",
};

export const STAFF_ROLE_LABELS: Record<string, string> = {
  ADMIN: "管理者",
  MANAGER: "店長",
  STAFF: "スタッフ",
};

// ステータスバッジの色（Tailwindクラス）
export const RESERVATION_STATUS_STYLE: Record<string, string> = {
  PENDING: "bg-amber-100 text-amber-800 border-amber-300",
  CONFIRMED: "bg-emerald-100 text-emerald-800 border-emerald-300",
  REJECTED: "bg-gray-100 text-gray-600 border-gray-300",
  CANCELLED: "bg-gray-100 text-gray-600 border-gray-300",
  COMPLETED: "bg-blue-100 text-blue-800 border-blue-300",
  NO_SHOW: "bg-red-100 text-red-800 border-red-300",
};

export const EBICA_SYNC_STYLE: Record<string, string> = {
  NOT_SYNCED: "bg-gray-100 text-gray-600 border-gray-300",
  SYNCING: "bg-amber-100 text-amber-800 border-amber-300",
  SYNCED: "bg-emerald-100 text-emerald-800 border-emerald-300",
  FAILED: "bg-red-100 text-red-800 border-red-300",
};
