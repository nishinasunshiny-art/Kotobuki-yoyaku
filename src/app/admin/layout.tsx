import Link from "next/link";
import { auth } from "@/server/auth/auth";
import { SignOutButton } from "@/components/SignOutButton";
import { STAFF_ROLE_LABELS } from "@/lib/enums";

const NAV = [
  { href: "/admin/dashboard", label: "ダッシュボード" },
  { href: "/admin/reservations", label: "予約" },
  { href: "/admin/customers", label: "顧客カルテ" },
  { href: "/admin/courses", label: "コース" },
];

export default async function AdminLayout({
  children,
}: LayoutProps<"/admin">) {
  const session = await auth();

  // 未認証（ログインページ等）はシェルなしで表示（ガードはmiddleware）
  if (!session?.user) {
    return <>{children}</>;
  }

  return (
    <div className="flex-1 flex flex-col">
      <header className="border-b border-gray-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-6">
            <Link href="/admin/dashboard" className="font-bold">
              ことぶき 予約
            </Link>
            <nav className="flex gap-4 text-sm">
              {NAV.map((n) => (
                <Link
                  key={n.href}
                  href={n.href}
                  className="text-gray-600 hover:text-gray-900"
                >
                  {n.label}
                </Link>
              ))}
            </nav>
          </div>
          <div className="flex items-center gap-4 text-sm">
            <span className="text-gray-600">
              {session.user.name}（
              {STAFF_ROLE_LABELS[session.user.role] ?? session.user.role}）
            </span>
            <SignOutButton />
          </div>
        </div>
      </header>
      <main className="flex-1 mx-auto w-full max-w-6xl px-4 py-6">
        {children}
      </main>
    </div>
  );
}
