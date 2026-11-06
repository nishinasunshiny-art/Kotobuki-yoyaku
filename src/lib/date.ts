// JST(UTC+9)基準の日付ユーティリティ

const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

// 現在のJST日付 "YYYY-MM-DD"
export function todayJst(base: Date = new Date()): string {
  const jst = new Date(base.getTime() + JST_OFFSET_MS);
  return jst.toISOString().slice(0, 10);
}

// JST日付文字列(YYYY-MM-DD)＋日数オフセット → その日のJST 00:00 の瞬間(Date)
export function jstStartOf(dateStr: string, addDays = 0): Date {
  const d = new Date(`${dateStr}T00:00:00+09:00`);
  d.setUTCDate(d.getUTCDate() + addDays);
  return d;
}

// [start, end) のJST日レンジ（addDays日後の1日）
export function jstDayRange(addDays = 0): { start: Date; end: Date } {
  const start = jstStartOf(todayJst(), addDays);
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  return { start, end };
}

// 今日から days 日間のレンジ [start, end)
export function jstRangeDays(days: number): { start: Date; end: Date } {
  const start = jstStartOf(todayJst(), 0);
  const end = new Date(start.getTime() + days * 24 * 60 * 60 * 1000);
  return { start, end };
}

// 表示用: Date → "M/D(曜) HH:MM"（JST）
const WD = ["日", "月", "火", "水", "木", "金", "土"];
export function formatDateTimeJst(date: Date): string {
  const jst = new Date(new Date(date).getTime() + JST_OFFSET_MS);
  const m = jst.getUTCMonth() + 1;
  const d = jst.getUTCDate();
  const w = WD[jst.getUTCDay()];
  const hh = String(jst.getUTCHours()).padStart(2, "0");
  const mm = String(jst.getUTCMinutes()).padStart(2, "0");
  return `${m}/${d}(${w}) ${hh}:${mm}`;
}

export function formatDateJst(date: Date): string {
  const jst = new Date(new Date(date).getTime() + JST_OFFSET_MS);
  return `${jst.getUTCFullYear()}/${jst.getUTCMonth() + 1}/${jst.getUTCDate()}`;
}
