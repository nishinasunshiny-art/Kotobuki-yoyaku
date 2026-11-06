import { z } from "zod";

// Enum値（Prismaのenumと一致）
const CompanionType = z.enum([
  "PARTNER",
  "FAMILY",
  "FRIEND",
  "BUSINESS",
  "ALONE",
  "OTHER",
]);
const VisitPurpose = z.enum([
  "CASUAL",
  "BIRTHDAY",
  "ANNIVERSARY",
  "DATE",
  "ENTERTAINMENT",
  "DINING",
  "OTHER",
]);
const ServicePreference = z.enum([
  "QUIET",
  "TALKATIVE",
  "OMAKASE",
  "SPECIAL",
  "OTHER",
]);
const DrinkPreference = z.enum(["DRINKS", "NON_DRINKER", "UNKNOWN"]);
const DishExplanation = z.enum(["NEEDED", "NOT_NEEDED"]);

// 日本の電話番号（ハイフン有無どちらも許容、10〜11桁）
const phoneRegex = /^0\d{1,4}-?\d{1,4}-?\d{3,4}$/;

// お客様の予約リクエスト入力
export const createReservationSchema = z.object({
  // LIFFのIDトークン。サーバ側でLINEに検証を依頼し、信頼できる lineUserId を得る。
  // クライアント申告の lineUserId は受け取らない（なりすまし防止・🔴）。
  idToken: z.string().min(1).optional(),

  // プライバシーポリシー同意（個人情報取得の同意・🔴必須）。true以外は拒否。
  agreedToPrivacy: z
    .boolean()
    .refine((v) => v === true, "プライバシーポリシーへの同意が必要です"),

  // 基本（必須）
  name: z.string().min(1, "氏名は必須です").max(100),
  phone: z
    .string()
    .regex(phoneRegex, "電話番号の形式が正しくありません")
    .max(20),
  email: z.string().email("メールアドレスの形式が正しくありません").max(200),
  reservedDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "日付はYYYY-MM-DD形式です"),
  reservedTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "時刻はHH:MM形式です"),
  partySize: z.coerce.number().int().min(1, "人数は1名以上").max(50),
  courseId: z.string().min(1, "コースを選択してください"),

  // 任意
  companionType: CompanionType.optional(),
  companionNote: z.string().max(200).optional(),
  purpose: VisitPurpose.optional(),
  servicePreference: ServicePreference.optional(),
  dishExplanation: DishExplanation.optional(),
  requestNote: z.string().max(1000).optional(),

  // 食事に関する情報（アレルギーと苦手は別）
  allergies: z.array(z.string().max(100)).max(50).optional().default([]),
  dislikes: z.array(z.string().max(100)).max(50).optional().default([]),
  likes: z.array(z.string().max(100)).max(50).optional().default([]),
  drinkPreference: DrinkPreference.optional(),
  mealNote: z.string().max(1000).optional(),
});

export type CreateReservationInput = z.infer<typeof createReservationSchema>;

// スタッフの予約確定
export const confirmReservationSchema = z.object({
  assignedTableId: z.string().min(1).optional(),
});

// スタッフの拒否
export const rejectReservationSchema = z.object({
  reason: z.string().max(500).optional(),
});
