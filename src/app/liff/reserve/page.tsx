"use client";

import { useEffect, useState } from "react";
import {
  COMPANION_LABELS,
  DISH_EXPLANATION_LABELS,
  PURPOSE_LABELS,
  SERVICE_LABELS,
} from "@/lib/enums";

interface Course {
  id: string;
  name: string;
  priceYen: number;
  minGuests: number;
  maxGuests: number | null;
  lateNightOnly: boolean;
}

// 21:00以降かどうか（HH:MM文字列は0埋め24hなので辞書順比較でOK）
function isLateNight(time: string): boolean {
  return time >= "21:00";
}

// プライバシーポリシーの掲載先。本番は NEXT_PUBLIC_PRIVACY_POLICY_URL で指定する。
const PRIVACY_POLICY_URL =
  process.env.NEXT_PUBLIC_PRIVACY_POLICY_URL ?? "/privacy";

// LIFF予約フォーム（お客様）。
// 注: 本番ではLIFF SDKでlineUserIdを取得しIDトークン検証する（docs/line-integration.md）。
//     MVPでは lineUserId は任意入力（デモ用）。
export default function ReservePage() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [f, setF] = useState({
    name: "",
    phone: "",
    email: "",
    reservedDate: "",
    reservedTime: "19:00",
    partySize: 2,
    courseId: "",
    companionType: "",
    purpose: "",
    servicePreference: "",
    requestNote: "",
    allergies: "",
    dislikes: "",
    drinkPreference: "UNKNOWN",
    dishExplanation: "",
    mealNote: "",
  });
  const [agreedToPrivacy, setAgreedToPrivacy] = useState(false);

  useEffect(() => {
    fetch("/api/public/courses")
      .then((r) => r.json())
      .then((j) => {
        if (j.ok) setCourses(j.data);
      })
      .catch(() => {});
  }, []);

  // 選択中の時間帯で表示するコースを絞り込む
  // 21:00以降 → 21時以降限定コースのみ / 21:00より前 → 通常コースのみ
  const late = isLateNight(f.reservedTime);
  const visibleCourses = courses.filter((c) =>
    late ? c.lateNightOnly : !c.lateNightOnly,
  );

  // 時間帯変更などで選択中コースが表示対象外になったら先頭へ寄せる
  useEffect(() => {
    if (visibleCourses.length === 0) return;
    if (!visibleCourses.some((c) => c.id === f.courseId)) {
      setF((p) => ({ ...p, courseId: visibleCourses[0].id }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f.reservedTime, courses]);

  function toArr(s: string) {
    return s
      .split(/[,、\n]/)
      .map((v) => v.trim())
      .filter(Boolean);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!agreedToPrivacy) {
      setError("プライバシーポリシーへの同意が必要です");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const body = {
        name: f.name,
        phone: f.phone,
        email: f.email,
        reservedDate: f.reservedDate,
        reservedTime: f.reservedTime,
        partySize: Number(f.partySize),
        courseId: f.courseId,
        companionType: f.companionType || undefined,
        purpose: f.purpose || undefined,
        servicePreference: f.servicePreference || undefined,
        requestNote: f.requestNote || undefined,
        allergies: toArr(f.allergies),
        dislikes: toArr(f.dislikes),
        drinkPreference: f.drinkPreference,
        dishExplanation: f.dishExplanation || undefined,
        mealNote: f.mealNote || undefined,
        agreedToPrivacy,
        // 本番LIFF: ここで liff.getIDToken() の値を idToken として付与し、サーバで検証する。
      };
      const res = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json?.error?.message ?? "送信に失敗しました");
        return;
      }
      setDone(true);
    } catch {
      setError("通信エラーが発生しました");
    } finally {
      setLoading(false);
    }
  }

  if (done) {
    return (
      <main className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-xl bg-white p-6 border border-gray-200 text-center">
          <h1 className="text-lg font-bold mb-2">
            予約リクエストを承りました
          </h1>
          <p className="text-sm text-gray-600">
            ご予約内容を店舗で確認のうえ、改めて確定のご連絡をいたします。
            <br />
            <span className="text-amber-700 font-medium">
              ※この時点ではご予約は確定しておりません。
            </span>
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="flex-1 p-4">
      <form
        onSubmit={submit}
        className="mx-auto w-full max-w-md space-y-4 rounded-xl bg-white p-5 border border-gray-200"
      >
        <h1 className="text-lg font-bold">ご予約フォーム</h1>
        <p className="text-xs text-gray-500">
          しゃぶ邸 ことぶき / ご予約は店舗確認後に確定します
        </p>

        {error && (
          <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">
            {error}
          </div>
        )}

        <Section title="基本情報（必須）">
          <Input
            label="お名前"
            value={f.name}
            onChange={(v) => setF({ ...f, name: v })}
            required
          />
          <Input
            label="電話番号"
            value={f.phone}
            onChange={(v) => setF({ ...f, phone: v })}
            required
            placeholder="09012345678"
          />
          <Input
            label="メールアドレス"
            type="email"
            value={f.email}
            onChange={(v) => setF({ ...f, email: v })}
            required
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="来店希望日"
              type="date"
              value={f.reservedDate}
              onChange={(v) => setF({ ...f, reservedDate: v })}
              required
            />
            <Input
              label="時間"
              type="time"
              value={f.reservedTime}
              onChange={(v) => setF({ ...f, reservedTime: v })}
              required
            />
          </div>
          <Input
            label="人数"
            type="number"
            value={String(f.partySize)}
            onChange={(v) => setF({ ...f, partySize: Number(v) })}
            required
          />
          <div>
            <Label>コース</Label>
            <select
              value={f.courseId}
              onChange={(e) => setF({ ...f, courseId: e.target.value })}
              required
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            >
              {visibleCourses.length === 0 && (
                <option value="">選択できるコースがありません</option>
              )}
              {visibleCourses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}（¥{c.priceYen.toLocaleString()}）
                </option>
              ))}
            </select>
            {late && (
              <p className="mt-1 text-xs text-amber-700">
                21:00以降のご来店のため、ショートコースのみご予約いただけます。
              </p>
            )}
          </div>
        </Section>

        <Section title="ご来店について（任意）">
          <Select
            label="どなたと来店されますか？"
            value={f.companionType}
            onChange={(v) => setF({ ...f, companionType: v })}
            options={COMPANION_LABELS}
          />
          <Select
            label="ご利用目的"
            value={f.purpose}
            onChange={(v) => setF({ ...f, purpose: v })}
            options={PURPOSE_LABELS}
          />
          <Select
            label="どのように過ごしたいですか？"
            value={f.servicePreference}
            onChange={(v) => setF({ ...f, servicePreference: v })}
            options={SERVICE_LABELS}
          />
          <Textarea
            label="その他ご要望"
            value={f.requestNote}
            onChange={(v) => setF({ ...f, requestNote: v })}
            placeholder="例：妻の誕生日で利用します。可能であれば少し特別な対応をお願いしたいです。"
          />
        </Section>

        <Section title="お食事について（任意）">
          <Textarea
            label="⚠アレルギー（安全のため正確にご記入ください）"
            value={f.allergies}
            onChange={(v) => setF({ ...f, allergies: v })}
            placeholder="例：えび、そば（読点区切り）"
          />
          <Input
            label="苦手な食材"
            value={f.dislikes}
            onChange={(v) => setF({ ...f, dislikes: v })}
            placeholder="読点区切り"
          />
          <div>
            <Label>お酒</Label>
            <select
              value={f.drinkPreference}
              onChange={(e) =>
                setF({ ...f, drinkPreference: e.target.value })
              }
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            >
              <option value="UNKNOWN">未回答</option>
              <option value="DRINKS">飲む</option>
              <option value="NON_DRINKER">飲まない</option>
            </select>
          </div>
          <Select
            label="お料理の説明はご希望ですか？"
            value={f.dishExplanation}
            onChange={(v) => setF({ ...f, dishExplanation: v })}
            options={DISH_EXPLANATION_LABELS}
          />
        </Section>

        <label className="flex items-start gap-2 border-t border-gray-100 pt-3 text-sm text-gray-700">
          <input
            type="checkbox"
            checked={agreedToPrivacy}
            onChange={(e) => setAgreedToPrivacy(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0"
          />
          <span>
            <a
              href={PRIVACY_POLICY_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-gray-900 underline"
            >
              プライバシーポリシー
            </a>
            に同意します（必須）
          </span>
        </label>

        <button
          type="submit"
          disabled={loading || !agreedToPrivacy}
          className="w-full rounded-lg bg-gray-900 px-4 py-3 text-white font-medium hover:bg-gray-700 disabled:opacity-50"
        >
          {loading ? "送信中..." : "予約をリクエストする"}
        </button>
      </form>
    </main>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <fieldset className="space-y-3 border-t border-gray-100 pt-3">
      <legend className="text-sm font-bold text-gray-700">{title}</legend>
      {children}
    </fieldset>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return <label className="block text-sm text-gray-600 mb-1">{children}</label>;
}

function Input({
  label,
  value,
  onChange,
  type = "text",
  required,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  required?: boolean;
  placeholder?: string;
}) {
  return (
    <div>
      <Label>{label}</Label>
      <input
        type={type}
        value={value}
        required={required}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
      />
    </div>
  );
}

function Textarea({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <div>
      <Label>{label}</Label>
      <textarea
        value={value}
        placeholder={placeholder}
        rows={2}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
      />
    </div>
  );
}

function Select({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: Record<string, string>;
}) {
  return (
    <div>
      <Label>{label}</Label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
      >
        <option value="">選択しない</option>
        {Object.entries(options).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
    </div>
  );
}
