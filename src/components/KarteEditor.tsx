"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { DRINK_LABELS, SERVICE_LABELS } from "@/lib/enums";

interface KarteData {
  likes: string[];
  dislikes: string[];
  allergies: string[];
  drinkPreference: string;
  servicePreference: string | null;
  typicalCompanion: string | null;
}

// カンマ/読点/改行区切りを配列へ
function toArray(s: string): string[] {
  return s
    .split(/[,、\n]/)
    .map((v) => v.trim())
    .filter(Boolean);
}

export function KarteEditor({
  customerId,
  initial,
}: {
  customerId: string;
  initial: KarteData;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [likes, setLikes] = useState(initial.likes.join("、"));
  const [dislikes, setDislikes] = useState(initial.dislikes.join("、"));
  const [allergies, setAllergies] = useState(initial.allergies.join("、"));
  const [drink, setDrink] = useState(initial.drinkPreference);
  const [service, setService] = useState(initial.servicePreference ?? "");
  const [companion, setCompanion] = useState(initial.typicalCompanion ?? "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/customers/${customerId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          likes: toArray(likes),
          dislikes: toArray(dislikes),
          allergies: toArray(allergies),
          drinkPreference: drink,
          servicePreference: service || undefined,
          typicalCompanion: companion,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json?.error?.message ?? "保存に失敗しました");
        return;
      }
      setOpen(false);
      router.refresh();
    } catch {
      setError("通信エラーが発生しました");
    } finally {
      setLoading(false);
    }
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="text-xs text-gray-500 hover:text-gray-900 hover:underline"
      >
        カルテを編集
      </button>
    );
  }

  return (
    <div className="mt-3 space-y-3 rounded-lg bg-gray-50 p-3">
      {error && (
        <div className="rounded bg-red-50 border border-red-200 px-2 py-1 text-xs text-red-700">
          {error}
        </div>
      )}
      <Field label="好きな食材（読点区切り）" value={likes} onChange={setLikes} />
      <Field
        label="苦手な食材（読点区切り）"
        value={dislikes}
        onChange={setDislikes}
      />
      <Field
        label="⚠アレルギー（読点区切り）"
        value={allergies}
        onChange={setAllergies}
      />
      <div>
        <label className="block text-xs text-gray-500 mb-1">お酒</label>
        <select
          value={drink}
          onChange={(e) => setDrink(e.target.value)}
          className="w-full rounded border border-gray-300 px-2 py-1.5 text-sm"
        >
          {Object.entries(DRINK_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="block text-xs text-gray-500 mb-1">接客希望</label>
        <select
          value={service}
          onChange={(e) => setService(e.target.value)}
          className="w-full rounded border border-gray-300 px-2 py-1.5 text-sm"
        >
          <option value="">未設定</option>
          {Object.entries(SERVICE_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </div>
      <Field
        label="同伴者情報（例：妻との来店が多い）"
        value={companion}
        onChange={setCompanion}
      />
      <div className="flex gap-2">
        <button
          onClick={save}
          disabled={loading}
          className="rounded-lg bg-gray-900 px-4 py-1.5 text-sm text-white hover:bg-gray-700 disabled:opacity-50"
        >
          {loading ? "保存中..." : "保存"}
        </button>
        <button
          onClick={() => setOpen(false)}
          className="rounded-lg border border-gray-300 px-4 py-1.5 text-sm hover:bg-gray-100"
        >
          キャンセル
        </button>
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <label className="block text-xs text-gray-500 mb-1">{label}</label>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded border border-gray-300 px-2 py-1.5 text-sm"
      />
    </div>
  );
}
