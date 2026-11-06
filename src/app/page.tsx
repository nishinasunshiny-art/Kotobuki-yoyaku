import Link from "next/link";
import Image from "next/image";

export default function Home() {
  return (
    <main className="flex-1 flex flex-col items-center justify-center gap-6 p-8">
      <Image
        src="/logo.png"
        alt="しゃぶ郎 ことぶき"
        width={1126}
        height={422}
        priority
        className="w-full max-w-sm h-auto"
      />
      <p className="text-gray-600 text-center max-w-md">
        LINE予約・顧客カルテ・ebica連携システム（Phase 1 / Mock ebica）
      </p>
      <div className="flex gap-4">
        <Link
          href="/admin/dashboard"
          className="rounded-lg bg-gray-900 px-5 py-2.5 text-white font-medium hover:bg-gray-700"
        >
          スタッフ管理画面
        </Link>
        <Link
          href="/liff/reserve"
          className="rounded-lg border border-gray-300 bg-white px-5 py-2.5 font-medium hover:bg-gray-100"
        >
          予約フォーム（お客様）
        </Link>
      </div>
    </main>
  );
}
