// 電話番号の名寄せ用キー。表示用の値とは別に、比較・一致判定のため数字のみへ正規化する。
// 例: "090-1234-5678" / "09012345678" / "+81 90-1234-5678" → すべて "09012345678"
export function normalizePhone(raw?: string | null): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  if (!digits) return null;
  // 国際表記(+81...)が混ざった場合の保険。日本の国番号81を先頭0へ戻す。
  if (digits.startsWith("81") && digits.length >= 11) {
    return "0" + digits.slice(2);
  }
  return digits;
}
