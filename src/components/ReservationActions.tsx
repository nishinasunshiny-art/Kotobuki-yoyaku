"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface TableOption {
  id: string;
  name: string;
  capacity: number;
}

export function ReservationActions({
  reservationId,
  status,
  tables,
}: {
  reservationId: string;
  status: string;
  tables: TableOption[];
}) {
  const router = useRouter();
  const [tableId, setTableId] = useState("");
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function call(
    action: "confirm" | "reject" | "complete",
    body: Record<string, unknown> = {},
  ) {
    setLoading(action);
    setError(null);
    setInfo(null);
    try {
      const res = await fetch(
        `/api/admin/reservations/${reservationId}/${action}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            // 二重確定防止: 予約ごとに安定した冪等キー
            "Idempotency-Key": `${reservationId}:${action}`,
          },
          body: JSON.stringify(body),
        },
      );
      const json = await res.json();
      if (!res.ok || !json.ok) {
        const code = json?.error?.code;
        if (code === "EBICA_SYNC_FAILED") {
          setError(
            "ebicaへの登録に失敗しました。予約は確定していません。ebica側の予約状況を確認してください。（お客様へ確定通知は送信されていません）",
          );
        } else {
          setError(json?.error?.message ?? "処理に失敗しました");
        }
        return;
      }
      setInfo("処理が完了しました");
      router.refresh();
    } catch {
      setError("通信エラーが発生しました");
    } finally {
      setLoading(null);
    }
  }

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4">
      <h2 className="font-bold mb-3">操作</h2>

      {error && (
        <div className="mb-3 rounded-lg bg-red-50 border border-red-300 px-3 py-2 text-sm text-red-800">
          {error}
        </div>
      )}
      {info && (
        <div className="mb-3 rounded-lg bg-emerald-50 border border-emerald-300 px-3 py-2 text-sm text-emerald-800">
          {info}
        </div>
      )}

      {status === "PENDING" && (
        <div className="space-y-3">
          <div>
            <label className="block text-sm text-gray-600 mb-1">
              席の割当（任意）
            </label>
            <select
              value={tableId}
              onChange={(e) => setTableId(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            >
              <option value="">未割当</option>
              {tables.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}（{t.capacity}名）
                </option>
              ))}
            </select>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() =>
                call("confirm", tableId ? { assignedTableId: tableId } : {})
              }
              disabled={loading !== null}
              className="flex-1 rounded-lg bg-emerald-600 px-4 py-2.5 text-white font-medium hover:bg-emerald-700 disabled:opacity-50"
            >
              {loading === "confirm"
                ? "確定処理中..."
                : "確認して確定する（ebica登録）"}
            </button>
            <button
              onClick={() => {
                if (confirm("この予約を拒否しますか？")) call("reject");
              }}
              disabled={loading !== null}
              className="rounded-lg border border-gray-300 px-4 py-2.5 font-medium hover:bg-gray-50 disabled:opacity-50"
            >
              拒否
            </button>
          </div>
        </div>
      )}

      {status === "CONFIRMED" && (
        <button
          onClick={() => call("complete")}
          disabled={loading !== null}
          className="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-white font-medium hover:bg-blue-700 disabled:opacity-50"
        >
          {loading === "complete" ? "処理中..." : "来店完了にする"}
        </button>
      )}

      {!["PENDING", "CONFIRMED"].includes(status) && (
        <p className="text-sm text-gray-500">
          この状態では操作できる項目はありません。
        </p>
      )}
    </div>
  );
}
