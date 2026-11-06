import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { AddNoteForm } from "@/components/AddNoteForm";
import { KarteEditor } from "@/components/KarteEditor";
import { StatusBadge } from "@/components/Badge";
import { formatDateJst, formatDateTimeJst } from "@/lib/date";
import { DRINK_LABELS, PURPOSE_LABELS, SERVICE_LABELS } from "@/lib/enums";

export const dynamic = "force-dynamic";

export default async function CustomerKartePage({
  params,
}: PageProps<"/admin/customers/[id]">) {
  const { id } = await params;
  const customer = await prisma.customer.findUnique({ where: { id } });
  if (!customer) notFound();

  const [upcoming, visits, notes] = await Promise.all([
    prisma.reservation.findMany({
      where: {
        customerId: id,
        status: { in: ["PENDING", "CONFIRMED"] },
      },
      include: { course: true },
      orderBy: { reservedAt: "asc" },
      take: 5,
    }),
    prisma.visit.findMany({
      where: { customerId: id },
      orderBy: { visitedAt: "desc" },
      take: 20,
    }),
    prisma.customerNote.findMany({
      where: { customerId: id },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  return (
    <div>
      <Link
        href="/admin/customers"
        className="text-sm text-gray-500 hover:text-gray-900"
      >
        ← 顧客一覧
      </Link>

      {/* ヘッダー */}
      <div className="mt-3 mb-4 rounded-xl border border-gray-200 bg-white p-4">
        <div className="flex items-baseline gap-3">
          <h1 className="text-xl font-bold">{customer.name}</h1>
          {customer.visitCount >= 1 && (
            <span className="text-sm text-amber-600 font-medium">
              ★リピーター
            </span>
          )}
        </div>
        <div className="mt-1 text-sm text-gray-600">
          来店 {customer.visitCount}回 / 累計予約 {customer.reservationCount}回
          {customer.lastVisitAt &&
            ` / 最終来店 ${formatDateJst(customer.lastVisitAt)}`}
        </div>
        <div className="mt-1 text-sm text-gray-500">
          {customer.phone && <>TEL: {customer.phone}　</>}
          {customer.email && <>Mail: {customer.email}　</>}
          {customer.lineUserId && <>LINE連携済み</>}
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        {/* 今回の予約 */}
        <section className="rounded-xl border border-gray-200 bg-white p-4">
          <h2 className="font-bold mb-2">今回・今後の予約</h2>
          {upcoming.length === 0 ? (
            <p className="text-sm text-gray-500">予定はありません</p>
          ) : (
            <ul className="space-y-2">
              {upcoming.map((r) => (
                <li key={r.id} className="text-sm">
                  <Link
                    href={`/admin/reservations/${r.id}`}
                    className="hover:underline"
                  >
                    {formatDateTimeJst(r.reservedAt)} / {r.partySize}名
                    {r.course ? ` / ${r.course.name}` : ""}
                    {r.purpose ? ` / ${PURPOSE_LABELS[r.purpose]}` : ""}
                  </Link>{" "}
                  <StatusBadge status={r.status} />
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* お客様について（カルテ） */}
        <section className="rounded-xl border border-gray-200 bg-white p-4">
          <div className="flex items-center justify-between mb-2">
            <h2 className="font-bold">お客様について</h2>
            <KarteEditor
              customerId={customer.id}
              initial={{
                likes: customer.likes,
                dislikes: customer.dislikes,
                allergies: customer.allergies,
                drinkPreference: customer.drinkPreference,
                servicePreference: customer.servicePreference,
                typicalCompanion: customer.typicalCompanion,
              }}
            />
          </div>
          <dl className="text-sm space-y-1">
            <Item label="同伴" value={customer.typicalCompanion} />
            <Item label="好き" value={customer.likes.join("、")} />
            <Item label="苦手" value={customer.dislikes.join("、") || "なし"} />
            <Item
              label="アレルギー"
              value={
                customer.allergies.length > 0 ? (
                  <span className="text-red-700 font-medium">
                    ⚠ {customer.allergies.join("、")}
                  </span>
                ) : (
                  "なし"
                )
              }
            />
            <Item
              label="お酒"
              value={DRINK_LABELS[customer.drinkPreference]}
            />
            <Item
              label="接客希望"
              value={
                customer.servicePreference
                  ? SERVICE_LABELS[customer.servicePreference]
                  : null
              }
            />
          </dl>
        </section>

        {/* 過去の来店 */}
        <section className="rounded-xl border border-gray-200 bg-white p-4">
          <h2 className="font-bold mb-2">過去の来店</h2>
          {visits.length === 0 ? (
            <p className="text-sm text-gray-500">来店履歴はありません</p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {visits.map((v) => (
                <li key={v.id} className="py-2 text-sm">
                  {formatDateJst(v.visitedAt)} / {v.partySize}名
                  {v.courseName ? ` / ${v.courseName}` : ""}
                  {v.companionNote ? ` / ${v.companionNote}` : ""}
                  {v.summary ? (
                    <div className="text-gray-500">{v.summary}</div>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* スタッフメモ */}
        <section className="rounded-xl border border-gray-200 bg-white p-4">
          <h2 className="font-bold mb-1">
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
                  <div className="mt-1 text-xs text-gray-400">
                    {formatDateJst(n.createdAt)}
                  </div>
                </li>
              ))}
            </ul>
          )}
          <AddNoteForm customerId={customer.id} />
        </section>
      </div>
    </div>
  );
}

function Item({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="flex gap-3">
      <dt className="w-20 shrink-0 text-gray-500">{label}</dt>
      <dd className="flex-1">{value || "-"}</dd>
    </div>
  );
}
