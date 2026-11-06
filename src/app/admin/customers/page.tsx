import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { formatDateJst } from "@/lib/date";

export const dynamic = "force-dynamic";

export default async function CustomersPage({
  searchParams,
}: PageProps<"/admin/customers">) {
  const sp = await searchParams;
  const q = (typeof sp.q === "string" ? sp.q : "").trim();

  const where: Prisma.CustomerWhereInput = q
    ? {
        OR: [
          { name: { contains: q, mode: "insensitive" } },
          { phone: { contains: q } },
          { email: { contains: q, mode: "insensitive" } },
          { lineUserId: { contains: q } },
          { id: q },
        ],
      }
    : {};

  const customers = await prisma.customer.findMany({
    where,
    orderBy: { updatedAt: "desc" },
    take: 100,
  });

  return (
    <div>
      <h1 className="text-lg font-bold mb-4">顧客カルテ</h1>

      <form className="mb-4" action="/admin/customers" method="get">
        <input
          type="text"
          name="q"
          defaultValue={q}
          placeholder="氏名 / 電話 / メール / LINE / 顧客ID で検索"
          className="w-full max-w-md rounded-lg border border-gray-300 px-3 py-2 text-sm"
        />
      </form>

      {customers.length === 0 ? (
        <p className="text-gray-500 text-sm py-8 text-center">
          該当する顧客はいません
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-gray-600">
              <tr>
                <th className="px-4 py-2 text-left">氏名</th>
                <th className="px-4 py-2 text-left">電話</th>
                <th className="px-4 py-2 text-left">来店</th>
                <th className="px-4 py-2 text-left">最終来店</th>
                <th className="px-4 py-2 text-left">アレルギー</th>
                <th className="px-4 py-2"></th>
              </tr>
            </thead>
            <tbody>
              {customers.map((c) => (
                <tr
                  key={c.id}
                  className="border-t border-gray-100 hover:bg-gray-50"
                >
                  <td className="px-4 py-2 font-medium">
                    {c.name}
                    {c.visitCount >= 1 && (
                      <span className="ml-2 text-xs text-amber-600">
                        ★リピーター
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-2">{c.phone ?? "-"}</td>
                  <td className="px-4 py-2">{c.visitCount}回</td>
                  <td className="px-4 py-2">
                    {c.lastVisitAt ? formatDateJst(c.lastVisitAt) : "-"}
                  </td>
                  <td className="px-4 py-2">
                    {c.allergies.length > 0 ? (
                      <span className="text-red-700">
                        ⚠ {c.allergies.join("、")}
                      </span>
                    ) : (
                      "なし"
                    )}
                  </td>
                  <td className="px-4 py-2 text-right">
                    <Link
                      href={`/admin/customers/${c.id}`}
                      className="font-medium text-gray-900 hover:underline"
                    >
                      カルテ →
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
