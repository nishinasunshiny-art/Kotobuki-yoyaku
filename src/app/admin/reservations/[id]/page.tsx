import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { StatusBadge, SyncBadge } from "@/components/Badge";
import { ReservationActions } from "@/components/ReservationActions";
import { formatDateTimeJst, formatDateJst } from "@/lib/date";
import {
  COMPANION_LABELS,
  DISH_EXPLANATION_LABELS,
  PURPOSE_LABELS,
  SERVICE_LABELS,
  visitNumberLabel,
} from "@/lib/enums";

export const dynamic = "force-dynamic";

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex gap-3 py-1.5 text-sm">
      <div className="w-28 shrink-0 text-gray-500">{label}</div>
      <div className="flex-1">{value ?? "-"}</div>
    </div>
  );
}

export default async function ReservationDetailPage({
  params,
}: PageProps<"/admin/reservations/[id]">) {
  const { id } = await params;
  const r = await prisma.reservation.findUnique({
    where: { id },
    include: { customer: true, course: true, assignedTable: true },
  });
  if (!r) notFound();

  const [tables, pastVisits, notes] = await Promise.all([
    prisma.table.findMany({
      where: { status: "AVAILABLE" },
      orderBy: { name: "asc" },
    }),
    prisma.visit.findMany({
      where: { customerId: r.customerId },
      orderBy: { visitedAt: "desc" },
      take: 10,
    }),
    prisma.customerNote.findMany({
      where: { customerId: r.customerId },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
  ]);

  const companion =
    r.companionNote ??
    (r.companionType ? COMPANION_LABELS[r.companionType] : null);

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <Link
          href="/admin/reservations"
          className="text-sm text-gray-500 hover:text-gray-900"
        >
          ← 予約一覧
        </Link>
        <div className="flex gap-2">
          <StatusBadge status={r.status} />
          <SyncBadge status={r.ebicaSyncStatus} />
        </div>
      </div>

      {r.ebicaSyncStatus === "FAILED" && (
        <div className="mb-4 rounded-lg bg-red-50 border border-red-300 px-4 py-3 text-sm text-red-800">
          <strong>【重要】</strong>{" "}
          ebica登録に失敗しています。予約は確定していません。ebica側の予約状況を確認してください。
        </div>
      )}

      <div className="grid md:grid-cols-3 gap-4">
        {/* 左: 予約情報＋今回の情報 */}
        <div className="md:col-span-2 space-y-4">
          <section className="rounded-xl border border-gray-200 bg-white p-4">
            <h2 className="font-bold mb-2">予約情報</h2>
            <Row label="日時" value={formatDateTimeJst(r.reservedAt)} />
            <Row
              label="ご来店"
              value={
                <span
                  className={
                    (r.visitNumber ?? 0) <= 1
                      ? "inline-block rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800"
                      : "inline-block rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-800"
                  }
                >
                  {visitNumberLabel(r.visitNumber)}
                  {(r.visitNumber ?? 0) <= 1 ? "（初めてのご来店）" : "のご来店"}
                </span>
              }
            />
            <Row label="人数" value={`${r.partySize}名`} />
            <Row label="コース" value={r.course?.name} />
            <Row label="席" value={r.assignedTable?.name} />
            <Row
              label="ebica予約ID"
              value={r.ebicaReservationId ?? "（未登録）"}
            />
          </section>

          <section className="rounded-xl border border-gray-200 bg-white p-4">
            <h2 className="font-bold mb-2">今回の情報</h2>
            <Row label="同伴者" value={companion} />
            <Row
              label="利用目的"
              value={r.purpose ? PURPOSE_LABELS[r.purpose] : null}
            />
            <Row
              label="接客希望"
              value={
                r.servicePreference ? SERVICE_LABELS[r.servicePreference] : null
              }
            />
            <Row
              label="料理の説明"
              value={
                r.dishExplanation
                  ? DISH_EXPLANATION_LABELS[r.dishExplanation]
                  : null
              }
            />
            <Row
              label="アレルギー"
              value={
                r.allergiesAtRequest.length > 0 ? (
                  <span className="text-red-700 font-medium">
                    ⚠ {r.allergiesAtRequest.join("、")}
                  </span>
                ) : (
                  "なし"
                )
              }
            />
            <Row
              label="苦手な食材"
              value={r.dislikesAtRequest.join("、") || "なし"}
            />
            <Row
              label="好きな食材"
              value={r.likesAtRequest.join("、") || "-"}
            />
            <Row label="ご要望" value={r.requestNote} />
            <Row label="食事の要望" value={r.mealNote} />
          </section>

          <section className="rounded-xl border border-gray-200 bg-white p-4">
            <h2 className="font-bold mb-2">過去の来店履歴</h2>
            {pastVisits.length === 0 ? (
              <p className="text-sm text-gray-500">履歴はありません</p>
            ) : (
              <ul className="divide-y divide-gray-100">
                {pastVisits.map((v) => (
                  <li key={v.id} className="py-2 text-sm">
                    {formatDateJst(v.visitedAt)} / {v.partySize}名
                    {v.courseName ? ` / ${v.courseName}` : ""}
                    {v.summary ? ` — ${v.summary}` : ""}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* 右: 顧客情報＋操作＋メモ */}
        <div className="space-y-4">
          <section className="rounded-xl border border-gray-200 bg-white p-4">
            <h2 className="font-bold mb-2">顧客情報</h2>
            <Row label="名前" value={r.customer.name} />
            <Row label="電話" value={r.customer.phone} />
            <Row label="来店回数" value={`${r.customer.visitCount}回`} />
            <Row
              label="最終来店"
              value={
                r.customer.lastVisitAt
                  ? formatDateJst(r.customer.lastVisitAt)
                  : "-"
              }
            />
            <Link
              href={`/admin/customers/${r.customerId}`}
              className="mt-2 inline-block text-sm font-medium text-gray-900 hover:underline"
            >
              顧客カルテを見る →
            </Link>
          </section>

          <ReservationActions
            reservationId={r.id}
            status={r.status}
            tables={tables}
          />

          <section className="rounded-xl border border-gray-200 bg-white p-4">
            <h2 className="font-bold mb-2">
              スタッフメモ{" "}
              <span className="text-xs font-normal text-gray-400">
                （内部専用・お客様非表示）
              </span>
            </h2>
            {notes.length === 0 ? (
              <p className="text-sm text-gray-500">メモはありません</p>
            ) : (
              <ul className="space-y-2">
                {notes.map((n) => (
                  <li
                    key={n.id}
                    className="rounded-lg bg-gray-50 px-3 py-2 text-sm whitespace-pre-wrap"
                  >
                    {n.body}
                  </li>
                ))}
              </ul>
            )}
            <Link
              href={`/admin/customers/${r.customerId}`}
              className="mt-2 inline-block text-xs text-gray-500 hover:underline"
            >
              カルテでメモを追加 →
            </Link>
          </section>
        </div>
      </div>
    </div>
  );
}
