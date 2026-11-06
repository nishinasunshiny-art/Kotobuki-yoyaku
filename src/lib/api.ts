import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AuthzError } from "@/server/auth/rbac";
import { ReservationError } from "@/server/services/reservation/ReservationService";

// 統一レスポンス。設計書: docs/api.md 第1章
export function ok<T>(data: T, init?: number) {
  return NextResponse.json({ ok: true, data }, { status: init ?? 200 });
}

export function fail(
  code: string,
  message: string,
  status: number,
  details?: unknown,
) {
  return NextResponse.json(
    { ok: false, error: { code, message, details } },
    { status },
  );
}

// 例外を統一エラーレスポンスへ変換
export function handleError(e: unknown) {
  if (e instanceof ZodError) {
    return fail("VALIDATION_ERROR", "入力値が不正です", 400, e.flatten());
  }
  if (e instanceof AuthzError) {
    return fail(e.code, e.message, e.code === "UNAUTHORIZED" ? 401 : 403);
  }
  if (e instanceof ReservationError) {
    const map: Record<string, number> = {
      NOT_FOUND: 404,
      IN_PROGRESS: 409,
      DOUBLE_BOOKING: 409,
      NO_AVAILABILITY: 409,
      INVALID_STATE: 409,
      EBICA_SYNC_FAILED: 502,
      COURSE_NOT_FOUND: 400,
      PARTY_TOO_SMALL: 400,
      PARTY_TOO_LARGE: 400,
      INVALID_DATETIME: 400,
      PAST_DATETIME: 400,
      COURSE_TIME_MISMATCH: 400,
    };
    return fail(e.code, e.message, map[e.code] ?? 400);
  }
  console.error("[api] unexpected error:", e);
  return fail("INTERNAL", "サーバー内部エラーが発生しました", 500);
}
