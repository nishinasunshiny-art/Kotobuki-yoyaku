import { ok, handleError } from "@/lib/api";
import { prisma } from "@/lib/prisma";

// 公開コース一覧（予約フォーム用・認証不要）
export async function GET() {
  try {
    const courses = await prisma.course.findMany({
      where: { isPublished: true },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        name: true,
        description: true,
        priceYen: true,
        minGuests: true,
        maxGuests: true,
        availableDays: true,
        lateNightOnly: true,
      },
    });
    return ok(courses);
  } catch (e) {
    return handleError(e);
  }
}
