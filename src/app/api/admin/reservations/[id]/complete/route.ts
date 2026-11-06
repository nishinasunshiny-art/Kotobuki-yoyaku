import type { NextRequest } from "next/server";
import { z } from "zod";
import { handleError, ok } from "@/lib/api";
import { requireStaff } from "@/server/auth/rbac";
import { completeReservation } from "@/server/services/reservation/ReservationService";

const schema = z.object({ summary: z.string().max(1000).optional() });

export async function POST(
  req: NextRequest,
  ctx: RouteContext<"/api/admin/reservations/[id]/complete">,
) {
  try {
    const staff = await requireStaff("STAFF");
    const { id } = await ctx.params;
    const body = await req.json().catch(() => ({}));
    const { summary } = schema.parse(body);

    const updated = await completeReservation({
      reservationId: id,
      staffId: staff.id,
      summary,
    });
    return ok({ reservationId: updated.id, status: updated.status });
  } catch (e) {
    return handleError(e);
  }
}
