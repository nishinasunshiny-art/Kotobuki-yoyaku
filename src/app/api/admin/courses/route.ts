import type { NextRequest } from "next/server";
import { handleError, ok } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { courseSchema } from "@/lib/validation/course";
import { requireStaff } from "@/server/auth/rbac";
import { recordAudit } from "@/server/services/audit/AuditService";

export async function GET() {
  try {
    await requireStaff("STAFF");
    const courses = await prisma.course.findMany({
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });
    return ok(courses);
  } catch (e) {
    return handleError(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const staff = await requireStaff("MANAGER");
    const input = courseSchema.parse(await req.json());
    const course = await prisma.course.create({ data: input });
    await recordAudit({
      actorId: staff.id,
      action: "COURSE_UPSERT",
      targetType: "Course",
      targetId: course.id,
    });
    return ok({ id: course.id }, 201);
  } catch (e) {
    return handleError(e);
  }
}
