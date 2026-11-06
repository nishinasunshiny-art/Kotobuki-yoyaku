"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface Course {
  id: string;
  name: string;
  description: string | null;
  priceYen: number;
  durationMinutes: number | null;
  minGuests: number;
  maxGuests: number | null;
  isPublished: boolean;
  sortOrder: number;
}

const EMPTY = {
  name: "",
  description: "",
  priceYen: 0,
  durationMinutes: 120,
  minGuests: 1,
  maxGuests: 8,
  sortOrder: 0,
  isPublished: true,
};

export function CoursesManager({ courses }: { courses: Course[] }) {
  const router = useRouter();
  const [form, setForm] = useState({ ...EMPTY });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/courses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json?.error?.message ?? "作成に失敗しました");
        return;
      }
      setForm({ ...EMPTY });
      router.refresh();
    } catch {
      setError("通信エラーが発生しました");
    } finally {
      setLoading(false);
    }
  }

  async function togglePublish(c: Course) {
    await fetch(`/api/admin/courses/${c.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isPublished: !c.isPublished }),
    });
    router.refresh();
  }

  return (
    <div className="grid md:grid-cols-2 gap-4">
      <section className="rounded-xl border border-gray-200 bg-white p-4">
        <h2 className="font-bold mb-3">コース一覧</h2>
        {courses.length === 0 ? (
          <p className="text-sm text-gray-500">コースがありません</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {courses.map((c) => (
              <li key={c.id} className="py-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-medium">{c.name}</span>
                    <span className="ml-2 text-sm text-gray-500">
                      ¥{c.priceYen.toLocaleString()} / {c.minGuests}
                      {c.maxGuests ? `〜${c.maxGuests}` : "〜"}名
                    </span>
                  </div>
                  <button
                    onClick={() => togglePublish(c)}
                    className={`rounded-full px-3 py-0.5 text-xs font-medium border ${
                      c.isPublished
                        ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                        : "bg-gray-100 text-gray-500 border-gray-300"
                    }`}
                  >
                    {c.isPublished ? "公開中" : "非公開"}
                  </button>
                </div>
                {c.description && (
                  <p className="mt-1 text-sm text-gray-500">{c.description}</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-xl border border-gray-200 bg-white p-4">
        <h2 className="font-bold mb-3">コースを追加</h2>
        {error && (
          <div className="mb-3 rounded bg-red-50 border border-red-200 px-2 py-1 text-sm text-red-700">
            {error}
          </div>
        )}
        <form onSubmit={create} className="space-y-3 text-sm">
          <div>
            <label className="block text-gray-500 mb-1">コース名</label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full rounded border border-gray-300 px-2 py-1.5"
            />
          </div>
          <div>
            <label className="block text-gray-500 mb-1">説明</label>
            <textarea
              value={form.description}
              onChange={(e) =>
                setForm({ ...form, description: e.target.value })
              }
              rows={2}
              className="w-full rounded border border-gray-300 px-2 py-1.5"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-gray-500 mb-1">金額（円）</label>
              <input
                type="number"
                value={form.priceYen}
                onChange={(e) =>
                  setForm({ ...form, priceYen: Number(e.target.value) })
                }
                className="w-full rounded border border-gray-300 px-2 py-1.5"
              />
            </div>
            <div>
              <label className="block text-gray-500 mb-1">所要（分）</label>
              <input
                type="number"
                value={form.durationMinutes}
                onChange={(e) =>
                  setForm({ ...form, durationMinutes: Number(e.target.value) })
                }
                className="w-full rounded border border-gray-300 px-2 py-1.5"
              />
            </div>
            <div>
              <label className="block text-gray-500 mb-1">最小人数</label>
              <input
                type="number"
                value={form.minGuests}
                onChange={(e) =>
                  setForm({ ...form, minGuests: Number(e.target.value) })
                }
                className="w-full rounded border border-gray-300 px-2 py-1.5"
              />
            </div>
            <div>
              <label className="block text-gray-500 mb-1">最大人数</label>
              <input
                type="number"
                value={form.maxGuests}
                onChange={(e) =>
                  setForm({ ...form, maxGuests: Number(e.target.value) })
                }
                className="w-full rounded border border-gray-300 px-2 py-1.5"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="rounded-lg bg-gray-900 px-4 py-2 text-white hover:bg-gray-700 disabled:opacity-50"
          >
            {loading ? "追加中..." : "追加"}
          </button>
        </form>
      </section>
    </div>
  );
}
