import type { NextRequest } from "next/server";
import { handleError, ok } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { courseSchema } from "@/lib/validation/course";
import { requireStaff } from "@/server/auth/rbac";
import { recordAudit } from "@/server/services/audit/AuditService";

export async function PATCH(
  req: NextRequest,
  ctx: RouteContext<"/api/admin/courses/[id]">,
) {
  try {
    const staff = await requireStaff("MANAGER");
    const { id } = await ctx.params;
    const input = courseSchema.partial().parse(await req.json());
    const course = await prisma.course.update({ where: { id }, data: input });
    await recordAudit({
      actorId: staff.id,
      action: "COURSE_UPSERT",
      targetType: "Course",
      targetId: course.id,
    });
    return ok({ id: course.id });
  } catch (e) {
    return handleError(e);
  }
}
