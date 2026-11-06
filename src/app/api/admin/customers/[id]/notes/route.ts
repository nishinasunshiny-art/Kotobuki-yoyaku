import type { NextRequest } from "next/server";
import { z } from "zod";
import { handleError, ok } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { requireStaff } from "@/server/auth/rbac";
import { recordAudit } from "@/server/services/audit/AuditService";

const schema = z.object({ body: z.string().min(1, "内容は必須です").max(2000) });

// スタッフメモ追加（内部専用・お客様非表示）
export async function POST(
  req: NextRequest,
  ctx: RouteContext<"/api/admin/customers/[id]/notes">,
) {
  try {
    const staff = await requireStaff("STAFF");
    const { id } = await ctx.params;
    const { body } = schema.parse(await req.json());

    const customer = await prisma.customer.findUnique({ where: { id } });
    if (!customer) return handleError(new Error("NOT_FOUND"));

    const note = await prisma.customerNote.create({
      data: { customerId: id, authorId: staff.id, body },
    });

    await recordAudit({
      actorId: staff.id,
      action: "CUSTOMER_NOTE_CREATE",
      targetType: "Customer",
      targetId: id,
    });

    return ok({ id: note.id }, 201);
  } catch (e) {
    return handleError(e);
  }
}
