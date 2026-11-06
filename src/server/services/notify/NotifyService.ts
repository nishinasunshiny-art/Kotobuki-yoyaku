import { prisma } from "@/lib/prisma";
import type { NotificationType } from "@prisma/client";

/**
 * LINE通知。
 * - LINE_CHANNEL_ACCESS_TOKEN が未設定の場合は「送信せずログ記録のみ」
 *   （キー無しでも開発・デモが動くように）。
 * - 送信結果はNotificationテーブルに記録する。
 *
 * 設計書: docs/line-integration.md 第5〜6章
 */

const LINE_PUSH_URL = "https://api.line.me/v2/bot/message/push";

async function pushToLine(to: string, text: string): Promise<void> {
  const token = process.env.LINE_CHANNEL_ACCESS_TOKEN;
  if (!token) {
    throw new Error("LINE_CHANNEL_ACCESS_TOKEN_NOT_SET");
  }
  const res = await fetch(LINE_PUSH_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ to, messages: [{ type: "text", text }] }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`LINE_PUSH_FAILED ${res.status} ${body.slice(0, 200)}`);
  }
}

async function send(params: {
  type: NotificationType;
  to?: string | null;
  text: string;
  reservationId?: string | null;
}): Promise<void> {
  const { type, to, text, reservationId } = params;
  const tokenSet = Boolean(process.env.LINE_CHANNEL_ACCESS_TOKEN);

  // 宛先未設定 or トークン未設定 → ログのみ（開発/デモ用）
  if (!to || !tokenSet) {
    await prisma.notification.create({
      data: {
        type,
        channel: "LINE",
        status: tokenSet ? "FAILED" : "PENDING",
        toLineUserId: to ?? null,
        reservationId: reservationId ?? null,
        payload: { text },
        error: tokenSet ? "宛先未設定" : "LINE未設定のため未送信（開発モード）",
      },
    });
    // 開発時に内容が分かるようにログ出力（個人情報を含むためinfoレベル・本番は抑制）
    if (process.env.NODE_ENV !== "production") {
      console.info(`[NotifyService:dryrun][${type}] to=${to ?? "-"}\n${text}`);
    }
    return;
  }

  try {
    await pushToLine(to, text);
    await prisma.notification.create({
      data: {
        type,
        channel: "LINE",
        status: "SENT",
        toLineUserId: to,
        reservationId: reservationId ?? null,
        payload: { text },
        sentAt: new Date(),
      },
    });
  } catch (e) {
    await prisma.notification.create({
      data: {
        type,
        channel: "LINE",
        status: "FAILED",
        toLineUserId: to,
        reservationId: reservationId ?? null,
        payload: { text },
        error: e instanceof Error ? e.message : String(e),
      },
    });
  }
}

export const NotifyService = {
  /** お客様へ通知（LINE User IDが分かる場合のみ実送信） */
  async toCustomer(params: {
    type: NotificationType;
    lineUserId?: string | null;
    text: string;
    reservationId?: string | null;
  }) {
    await send({
      type: params.type,
      to: params.lineUserId,
      text: params.text,
      reservationId: params.reservationId,
    });
  },

  /** スタッフ（通知先）へ通知 */
  async toStaff(params: {
    type: NotificationType;
    text: string;
    reservationId?: string | null;
  }) {
    await send({
      type: params.type,
      to: process.env.LINE_STAFF_NOTIFY_TARGET,
      text: params.text,
      reservationId: params.reservationId,
    });
  },
};
