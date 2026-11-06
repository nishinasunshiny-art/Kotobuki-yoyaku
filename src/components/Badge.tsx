import {
  EBICA_SYNC_LABELS,
  EBICA_SYNC_STYLE,
  RESERVATION_STATUS_LABELS,
  RESERVATION_STATUS_STYLE,
} from "@/lib/enums";

export function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-medium ${
        RESERVATION_STATUS_STYLE[status] ?? "bg-gray-100 text-gray-600"
      }`}
    >
      {RESERVATION_STATUS_LABELS[status] ?? status}
    </span>
  );
}

export function SyncBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-medium ${
        EBICA_SYNC_STYLE[status] ?? "bg-gray-100 text-gray-600"
      }`}
    >
      ebica: {EBICA_SYNC_LABELS[status] ?? status}
    </span>
  );
}
