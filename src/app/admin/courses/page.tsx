import { prisma } from "@/lib/prisma";
import { CoursesManager } from "@/components/CoursesManager";

export const dynamic = "force-dynamic";

export default async function CoursesPage() {
  const courses = await prisma.course.findMany({
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });

  return (
    <div>
      <h1 className="text-lg font-bold mb-4">コース管理</h1>
      <CoursesManager courses={courses} />
    </div>
  );
}
