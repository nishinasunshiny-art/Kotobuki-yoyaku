import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { jstDayRange, jstRangeDays } from "@/lib/date";

export const dynamic = "force-dynamic";

function Card({
  label,
  value,
  href,
  tone = "default",
}: {
  label: string;
  value: number | string;
  href?: string;
  tone?: "default" | "warn" | "danger";
}) {
  const toneClass =
    tone === "danger"
      ? "border-red-300 bg-red-50"
      : tone === "warn"
        ? "border-amber-300 bg-amber-50"
        : "border-gray-200 bg-white";
  const body = (
    <div className={`rounded-xl border p-4 ${toneClass}`}>
      <div className="text-sm text-gray-600">{label}</div>
      <div className="mt-1 text-2xl font-bold">{value}</div>
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

export default async function DashboardPage() {
  const today = jstDayRange(0);
  const tomorrow = jstDayRange(1);
  const week = jstRangeDays(7);
  const month = jstRangeDays(30);

  const [
    todayCount,
    tomorrowCount,
    pendingCount,
    weekCount,
    monthCount,
    newCustomers,
    repeaters,
    attention,
    syncErrors,
  ] = await Promise.all([
    prisma.reservation.count({
      where: {
        reservedAt: { gte: today.start, lt: today.end },
        status: { in: ["CONFIRMED", "PENDING"] },
      },
    }),
    prisma.reservation.count({
      where: {
        reservedAt: { gte: tomorrow.start, lt: tomorrow.end },
        status: { in: ["CONFIRMED", "PENDING"] },
      },
    }),
    prisma.reservation.count({ where: { status: "PENDING" } }),
    prisma.reservation.count({
      where: {
        reservedAt: { gte: week.start, lt: week.end },
        status: { in: ["CONFIRMED", "COMPLETED"] },
      },
    }),
    prisma.reservation.count({
      where: {
        reservedAt: { gte: month.start, lt: month.end },
        status: { in: ["CONFIRMED", "COMPLETED"] },
      },
    }),
    prisma.customer.count({ where: { visitCount: 0 } }),
    prisma.customer.count({ where: { visitCount: { gte: 1 } } }),
    // 要注意: 未来の未確定/確定でアレルギーor特別対応
    prisma.reservation.count({
      where: {
        reservedAt: { gte: today.start },
        status: { in: ["PENDING", "CONFIRMED"] },
        OR: [
          { allergiesAtRequest: { isEmpty: false } },
          { servicePreference: "SPECIAL" },
        ],
      },
    }),
    prisma.reservation.count({ where: { ebicaSyncStatus: "FAILED" } }),
  ]);

  return (
    <div>
      <h1 className="text-lg font-bold mb-4">ダッシュボード</h1>

      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        <Card
          label="未確認予約"
          value={pendingCount}
          href="/admin/reservations?tab=pending"
          tone={pendingCount > 0 ? "warn" : "default"}
        />
        <Card
          label="今日の予約"
          value={todayCount}
          href="/admin/reservations?tab=today"
        />
        <Card
          label="明日の予約"
          value={tomorrowCount}
          href="/admin/reservations?tab=tomorrow"
        />
        <Card label="今週の予約数" value={weekCount} />
        <Card label="今月の予約数" value={monthCount} />
        <Card label="新規顧客" value={newCustomers} href="/admin/customers" />
        <Card label="リピーター" value={repeaters} href="/admin/customers" />
        <Card
          label="要注意予約"
          value={attention}
          tone={attention > 0 ? "warn" : "default"}
        />
        <Card
          label="ebica同期エラー"
          value={syncErrors}
          href="/admin/reservations?tab=sync_error"
          tone={syncErrors > 0 ? "danger" : "default"}
        />
      </div>
    </div>
  );
}
