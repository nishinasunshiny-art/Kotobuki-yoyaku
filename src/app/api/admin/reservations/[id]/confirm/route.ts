import type { NextRequest } from "next/server";
import { handleError, ok } from "@/lib/api";
import { confirmReservationSchema } from "@/lib/validation/reservation";
import { requireStaff } from "@/server/auth/rbac";
import { confirmReservation } from "@/server/services/reservation/ReservationService";

// 予約確定（ebica登録）。二重確定防止のため Idempotency-Key を受け取る。
export async function POST(
  req: NextRequest,
  ctx: RouteContext<"/api/admin/reservations/[id]/confirm">,
) {
  try {
    const staff = await requireStaff("STAFF");
    const { id } = await ctx.params;
    const body = await req.json().catch(() => ({}));
    const { assignedTableId } = confirmReservationSchema.parse(body);

    const idempotencyKey =
      req.headers.get("Idempotency-Key") ?? `${id}:confirm`;

    const result = await confirmReservation({
      reservationId: id,
      assignedTableId,
      staffId: staff.id,
      idempotencyKey,
    });

    return ok({
      reservationId: result.reservation.id,
      status: result.reservation.status,
      ebicaSyncStatus: result.reservation.ebicaSyncStatus,
      alreadyConfirmed: result.alreadyConfirmed,
    });
  } catch (e) {
    return handleError(e);
  }
}
