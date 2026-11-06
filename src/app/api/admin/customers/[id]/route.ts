import type { NextRequest } from "next/server";
import { z } from "zod";
import { handleError, ok } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { requireStaff } from "@/server/auth/rbac";
import { recordAudit } from "@/server/services/audit/AuditService";

const schema = z.object({
  name: z.string().min(1).max(100).optional(),
  phone: z.string().max(20).optional(),
  email: z.string().email().max(200).optional().or(z.literal("")),
  likes: z.array(z.string().max(100)).max(50).optional(),
  dislikes: z.array(z.string().max(100)).max(50).optional(),
  allergies: z.array(z.string().max(100)).max(50).optional(),
  drinkPreference: z.enum(["DRINKS", "NON_DRINKER", "UNKNOWN"]).optional(),
  servicePreference: z
    .enum(["QUIET", "TALKATIVE", "OMAKASE", "SPECIAL", "OTHER"])
    .optional(),
  typicalCompanion: z.string().max(200).optional(),
});

// 顧客カルテ更新
export async function PATCH(
  req: NextRequest,
  ctx: RouteContext<"/api/admin/customers/[id]">,
) {
  try {
    const staff = await requireStaff("STAFF");
    const { id } = await ctx.params;
    const data = schema.parse(await req.json());

    const updated = await prisma.customer.update({
      where: { id },
      data: {
        ...data,
        email: data.email === "" ? null : data.email,
      },
    });

    await recordAudit({
      actorId: staff.id,
      action: "CUSTOMER_UPDATE",
      targetType: "Customer",
      targetId: id,
      metadata: { fields: Object.keys(data) },
    });

    return ok({ id: updated.id });
  } catch (e) {
    return handleError(e);
  }
}
