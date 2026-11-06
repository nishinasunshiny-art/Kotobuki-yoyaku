import { prisma } from "@/lib/prisma";

// 監査ログ。個人情報の生値は極力残さず、ID参照で記録する。
// 設計書: docs/security.md 第5章
export type AuditAction =
  | "RESERVATION_CONFIRM"
  | "RESERVATION_REJECT"
  | "RESERVATION_CANCEL"
  | "RESERVATION_COMPLETE"
  | "RESERVATION_NO_SHOW"
  | "CUSTOMER_UPDATE"
  | "CUSTOMER_NOTE_CREATE"
  | "CUSTOMER_NOTE_UPDATE"
  | "CUSTOMER_NOTE_DELETE"
  | "COURSE_UPSERT"
  | "EBICA_SYNC";

export async function recordAudit(params: {
  actorId?: string | null;
  action: AuditAction;
  targetType: string;
  targetId?: string | null;
  metadata?: Record<string, unknown>;
  ip?: string | null;
}): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        actorId: params.actorId ?? null,
        action: params.action,
        targetType: params.targetType,
        targetId: params.targetId ?? null,
        metadata: (params.metadata ?? undefined) as object | undefined,
        ip: params.ip ?? null,
      },
    });
  } catch {
    // 監査ログ失敗で本処理は止めない（ただし本番では別途アラート推奨）
  }
}
