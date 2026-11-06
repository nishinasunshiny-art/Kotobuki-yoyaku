import type { NextRequest } from "next/server";
import { handleError, ok } from "@/lib/api";
import { rejectReservationSchema } from "@/lib/validation/reservation";
import { requireStaff } from "@/server/auth/rbac";
import { rejectReservation } from "@/server/services/reservation/ReservationService";

export async function POST(
  req: NextRequest,
  ctx: RouteContext<"/api/admin/reservations/[id]/reject">,
) {
  try {
    const staff = await requireStaff("STAFF");
    const { id } = await ctx.params;
    const body = await req.json().catch(() => ({}));
    const { reason } = rejectReservationSchema.parse(body);

    const updated = await rejectReservation({
      reservationId: id,
      staffId: staff.id,
      reason,
    });
    return ok({ reservationId: updated.id, status: updated.status });
  } catch (e) {
    return handleError(e);
  }
}
