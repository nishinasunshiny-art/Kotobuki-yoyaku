import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { StatusBadge, SyncBadge } from "@/components/Badge";
import { formatDateTimeJst } from "@/lib/date";
import { jstDayRange } from "@/lib/date";
import { PURPOSE_LABELS, visitNumberLabel } from "@/lib/enums";

export const dynamic = "force-dynamic";

const TABS = [
  { key: "today", label: "今日" },
  { key: "tomorrow", label: "明日" },
  { key: "pending", label: "未確認" },
  { key: "sync_error", label: "同期エラー" },
  { key: "all", label: "全期間" },
];

function whereForTab(tab: string): Prisma.ReservationWhereInput {
  switch (tab) {
    case "today": {
      const r = jstDayRange(0);
      return { reservedAt: { gte: r.start, lt: r.end } };
    }
    case "tomorrow": {
      const r = jstDayRange(1);
      return { reservedAt: { gte: r.start, lt: r.end } };
    }
    case "pending":
      return { status: "PENDING" };
    case "sync_error":
      return { ebicaSyncStatus: "FAILED" };
    default:
      return {};
  }
}

export default async function ReservationsPage({
  searchParams,
}: PageProps<"/admin/reservations">) {
  const sp = await searchParams;
  const tab = (typeof sp.tab === "string" ? sp.tab : "today") || "today";

  const reservations = await prisma.reservation.findMany({
    where: whereForTab(tab),
    include: { customer: true, course: true },
    orderBy: { reservedAt: "asc" },
    take: 200,
  });

  return (
    <div>
      <h1 className="text-lg font-bold mb-4">予約一覧</h1>

      <div className="mb-4 flex gap-1 border-b border-gray-200">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={`/admin/reservations?tab=${t.key}`}
            className={`px-4 py-2 text-sm -mb-px border-b-2 ${
              tab === t.key
                ? "border-gray-900 font-medium text-gray-900"
                : "border-transparent text-gray-500 hover:text-gray-800"
            }`}
          >
            {t.label}
          </Link>
        ))}
      </div>

      {reservations.length === 0 ? (
        <p className="text-gray-500 text-sm py-8 text-center">
          該当する予約はありません
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-gray-600">
              <tr>
                <th className="px-4 py-2 text-left">日時</th>
                <th className="px-4 py-2 text-left">お客様</th>
                <th className="px-4 py-2 text-left">人数</th>
                <th className="px-4 py-2 text-left">コース</th>
                <th className="px-4 py-2 text-left">目的</th>
                <th className="px-4 py-2 text-left">状態</th>
                <th className="px-4 py-2"></th>
              </tr>
            </thead>
            <tbody>
              {reservations.map((r) => (
                <tr
                  key={r.id}
                  className="border-t border-gray-100 hover:bg-gray-50"
                >
                  <td className="px-4 py-2 whitespace-nowrap">
                    {formatDateTimeJst(r.reservedAt)}
                  </td>
                  <td className="px-4 py-2">
                    <div className="flex items-center gap-1.5">
                      <span>{r.customer.name}</span>
                      {r.allergiesAtRequest.length > 0 && (
                        <span className="text-red-600" title="アレルギーあり">
                          ⚠
                        </span>
                      )}
                      {r.visitNumber != null && (
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-xs font-medium ${
                            r.visitNumber <= 1
                              ? "bg-amber-100 text-amber-800"
                              : "bg-blue-100 text-blue-800"
                          }`}
                        >
                          {visitNumberLabel(r.visitNumber)}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-2">{r.partySize}名</td>
                  <td className="px-4 py-2">{r.course?.name ?? "-"}</td>
                  <td className="px-4 py-2">
                    {r.purpose ? (PURPOSE_LABELS[r.purpose] ?? r.purpose) : "-"}
                  </td>
                  <td className="px-4 py-2">
                    <div className="flex flex-col gap-1">
                      <StatusBadge status={r.status} />
                      {r.ebicaSyncStatus !== "NOT_SYNCED" && (
                        <SyncBadge status={r.ebicaSyncStatus} />
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-2 text-right">
                    <Link
                      href={`/admin/reservations/${r.id}`}
                      className="text-sm font-medium text-gray-900 hover:underline"
                    >
                      詳細 →
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
