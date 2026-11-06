import type { NextRequest } from "next/server";
import { fail, handleError, ok } from "@/lib/api";
import { createReservationSchema } from "@/lib/validation/reservation";
import { createReservationRequest } from "@/server/services/reservation/ReservationService";
import { verifyLineIdToken } from "@/server/services/line/verifyIdToken";

// お客様の予約リクエスト作成（LIFFから呼び出す想定）。
//
// セキュリティ: クライアント申告の lineUserId は信用しない。LIFFの idToken を
// サーバ側でLINEに検証依頼し、検証済みの sub(=lineUserId) のみを採用する
// （なりすまし防止・docs/line-integration.md 第4章 / production-readiness.md A項）。
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const input = createReservationSchema.parse(body);

    // idTokenが提示されたら検証。LINE未設定環境では null（LINE識別なし）として続行する。
    let lineUserId: string | undefined;
    if (input.idToken) {
      const verified = await verifyLineIdToken(input.idToken);
      if (!verified) {
        return fail("LINE_AUTH_FAILED", "LINE認証に失敗しました", 401);
      }
      lineUserId = verified.lineUserId;
    }

    const reservation = await createReservationRequest({ ...input, lineUserId });
    return ok(
      { reservationId: reservation.id, status: reservation.status },
      201,
    );
  } catch (e) {
    return handleError(e);
  }
}
