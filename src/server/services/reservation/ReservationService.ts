import { prisma } from "@/lib/prisma";
import type { CreateReservationInput } from "@/lib/validation/reservation";
import { ebicaService } from "@/server/services/ebica/EbicaService";
import { NotifyService } from "@/server/services/notify/NotifyService";
import {
  customerConfirmedMessage,
  customerReceivedMessage,
  customerRejectedMessage,
  staffEbicaErrorMessage,
  staffNewRequestMessage,
} from "@/server/services/notify/messages";
import { recordAudit } from "@/server/services/audit/AuditService";
import { normalizePhone } from "@/lib/phone";

// YYYY-MM-DD + HH:MM(JST) → Date
function toReservedAt(dateStr: string, timeStr: string): Date {
  return new Date(`${dateStr}T${timeStr}:00+09:00`);
}

function uniqMerge(a: string[] = [], b: string[] = []): string[] {
  return Array.from(new Set([...a, ...b].map((s) => s.trim()).filter(Boolean)));
}

export class ReservationError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

/**
 * お客様の予約リクエスト作成。
 * Customerをupsertし、カルテ情報をマージ蓄積して Reservation(PENDING) を作る。
 * 設計書: docs/architecture.md 5.1
 */
export async function createReservationRequest(
  // idToken/agreedToPrivacy はAPI境界（route）の関心。サービスは検証済みの lineUserId を受け取る。
  input: Omit<CreateReservationInput, "idToken" | "agreedToPrivacy"> & {
    lineUserId?: string | null;
  },
) {
  const course = await prisma.course.findUnique({
    where: { id: input.courseId },
  });
  if (!course || !course.isPublished) {
    throw new ReservationError("COURSE_NOT_FOUND", "指定のコースは選択できません");
  }
  // 人数チェック（コース制約）
  if (input.partySize < course.minGuests) {
    throw new ReservationError(
      "PARTY_TOO_SMALL",
      `このコースは${course.minGuests}名からです`,
    );
  }
  if (course.maxGuests && input.partySize > course.maxGuests) {
    throw new ReservationError(
      "PARTY_TOO_LARGE",
      `このコースは${course.maxGuests}名までです`,
    );
  }

  // 時間帯とコースの整合（21:00以降限定コースの制御）
  const isLateNight = input.reservedTime >= "21:00";
  if (isLateNight && !course.lateNightOnly) {
    throw new ReservationError(
      "COURSE_TIME_MISMATCH",
      "21:00以降のご来店では、ショートコース（21:00以降限定）のみご予約いただけます",
    );
  }
  if (!isLateNight && course.lateNightOnly) {
    throw new ReservationError(
      "COURSE_TIME_MISMATCH",
      "このコースは21:00以降のご来店限定です",
    );
  }

  const reservedAt = toReservedAt(input.reservedDate, input.reservedTime);
  if (Number.isNaN(reservedAt.getTime())) {
    throw new ReservationError("INVALID_DATETIME", "日時が不正です");
  }
  // 過去日時は不可
  if (reservedAt.getTime() < Date.now()) {
    throw new ReservationError("PAST_DATETIME", "過去の日時は予約できません");
  }

  // ebicaへ空き（予約可能か）を事前判定（Adapter経由・外部I/Oなのでトランザクション外）。
  // 明確に「空きなし(available:false)」のときだけブロックする。
  // 判定不能（success:false＝ebica障害/タイムアウト）はブロックせず、通常のリクエストとして受け付け、
  // スタッフ確定＋ebica登録の段階で担保する（お客様をebica障害で弾かないため）。
  const availability = await ebicaService.checkAvailability({
    reservedAt: reservedAt.toISOString(),
    partySize: input.partySize,
    durationMinutes: course.durationMinutes ?? undefined,
  });
  if (availability.success && availability.available === false) {
    throw new ReservationError(
      "NO_AVAILABILITY",
      "申し訳ございません。ご希望の日時・人数は空席がございません。別の日時をお試しください。",
    );
  }

  const phoneKey = normalizePhone(input.phone);

  const result = await prisma.$transaction(async (tx) => {
    // LINEユーザー紐付け（あれば）
    if (input.lineUserId) {
      await tx.lineUser.upsert({
        where: { lineUserId: input.lineUserId },
        create: { lineUserId: input.lineUserId },
        update: {},
      });
    }

    // 顧客の特定（LINE User ID優先 → 無ければ電話番号で名寄せ）
    let customer =
      input.lineUserId != null
        ? await tx.customer.findUnique({
            where: { lineUserId: input.lineUserId },
          })
        : null;

    if (!customer && phoneKey) {
      customer = await tx.customer.findFirst({
        where: { phoneKey },
        orderBy: { createdAt: "asc" },
      });
    }

    // この来店が何回目か（来店完了ベースのスナップショット）。初回=1。
    // visitCountは来店完了でのみ増えるため、今回分を足して「◯回目の来店」とする。
    const visitNumber = (customer?.visitCount ?? 0) + 1;

    if (customer) {
      // カルテへ嗜好情報をマージ蓄積
      customer = await tx.customer.update({
        where: { id: customer.id },
        data: {
          // 電話名寄せで特定した既存顧客に、今回LINE IDが付けば紐付ける（未設定時のみ）
          lineUserId:
            customer.lineUserId == null && input.lineUserId != null
              ? input.lineUserId
              : undefined,
          name: input.name,
          phone: input.phone,
          phoneKey: phoneKey ?? customer.phoneKey,
          email: input.email,
          likes: uniqMerge(customer.likes, input.likes),
          dislikes: uniqMerge(customer.dislikes, input.dislikes),
          allergies: uniqMerge(customer.allergies, input.allergies),
          drinkPreference: input.drinkPreference ?? customer.drinkPreference,
          servicePreference:
            input.servicePreference ?? customer.servicePreference,
          reservationCount: { increment: 1 },
        },
      });
    } else {
      customer = await tx.customer.create({
        data: {
          lineUserId: input.lineUserId ?? null,
          name: input.name,
          phone: input.phone,
          phoneKey,
          email: input.email,
          likes: input.likes ?? [],
          dislikes: input.dislikes ?? [],
          allergies: input.allergies ?? [],
          drinkPreference: input.drinkPreference ?? "UNKNOWN",
          servicePreference: input.servicePreference ?? null,
          reservationCount: 1,
        },
      });
    }

    const reservation = await tx.reservation.create({
      data: {
        customerId: customer.id,
        courseId: course.id,
        reservedDate: new Date(`${input.reservedDate}T00:00:00+09:00`),
        reservedTime: input.reservedTime,
        reservedAt,
        partySize: input.partySize,
        visitNumber,
        status: "PENDING",
        companionType: input.companionType ?? null,
        companionNote: input.companionNote ?? null,
        purpose: input.purpose ?? null,
        servicePreference: input.servicePreference ?? null,
        dishExplanation: input.dishExplanation ?? null,
        requestNote: input.requestNote ?? null,
        mealNote: input.mealNote ?? null,
        allergiesAtRequest: input.allergies ?? [],
        dislikesAtRequest: input.dislikes ?? [],
        likesAtRequest: input.likes ?? [],
      },
    });

    return { customer, reservation, course };
  });

  // 通知（トランザクション外。失敗しても予約は成立している）
  const msgData = {
    customerName: result.customer.name,
    reservedAt: result.reservation.reservedAt,
    reservedTime: result.reservation.reservedTime,
    partySize: result.reservation.partySize,
    courseName: result.course.name,
    purpose: result.reservation.purpose,
    companionType: result.reservation.companionType,
    companionNote: result.reservation.companionNote,
    requestNote: result.reservation.requestNote,
    allergies: result.reservation.allergiesAtRequest,
    visitNumber: result.reservation.visitNumber,
  };

  await NotifyService.toStaff({
    type: "STAFF_NEW_REQUEST",
    text: staffNewRequestMessage(msgData),
    reservationId: result.reservation.id,
  });
  await NotifyService.toCustomer({
    type: "RESERVATION_RECEIVED",
    lineUserId: result.customer.lineUserId,
    text: customerReceivedMessage(msgData),
    reservationId: result.reservation.id,
  });

  return result.reservation;
}

/**
 * 予約確定（スタッフ操作）。
 * トランザクション＋行ロック＋idempotencyKeyで二重登録を防止。
 * ebica登録が成功して初めて CONFIRMED。失敗時はPENDINGのまま・お客様へ確定通知しない。
 * 設計書: docs/architecture.md 5.2 / docs/ebica-integration.md
 */
export async function confirmReservation(params: {
  reservationId: string;
  assignedTableId?: string;
  staffId: string;
  idempotencyKey?: string;
}) {
  const { reservationId, assignedTableId, staffId } = params;
  const idempotencyKey = params.idempotencyKey ?? `${reservationId}:confirm`;

  // --- Step A: ロック内で状態検証し SYNCING へ前進 ---
  const prepared = await prisma.$transaction(async (tx) => {
    // 行ロック（同時確定の直列化）
    await tx.$queryRaw`SELECT id FROM reservations WHERE id = ${reservationId} FOR UPDATE`;

    const r = await tx.reservation.findUnique({ where: { id: reservationId } });
    if (!r) throw new ReservationError("NOT_FOUND", "予約が見つかりません");

    if (r.status === "CONFIRMED") {
      return { alreadyConfirmed: true as const, reservation: r };
    }
    // ebica同期中は確定処理が進行中（同時確定の2人目をここで弾く）
    if (r.ebicaSyncStatus === "SYNCING") {
      throw new ReservationError("IN_PROGRESS", "この予約は確定処理中です");
    }
    if (r.status !== "PENDING") {
      throw new ReservationError(
        "INVALID_STATE",
        `この状態(${r.status})からは確定できません`,
      );
    }

    // 二重予約チェック（席割当があれば 同席・同時刻の確定済みが無いこと）
    const tableId = assignedTableId ?? r.assignedTableId ?? null;
    if (tableId) {
      const conflict = await tx.reservation.findFirst({
        where: {
          id: { not: reservationId },
          assignedTableId: tableId,
          reservedAt: r.reservedAt,
          status: "CONFIRMED",
        },
        select: { id: true },
      });
      if (conflict) {
        throw new ReservationError(
          "DOUBLE_BOOKING",
          "同じ席・時間帯に確定済みの予約があります",
        );
      }
    }

    // statusはPENDINGのまま、ebicaSyncStatusをSYNCINGに前進させて処理中を表す
    const updated = await tx.reservation.update({
      where: { id: reservationId },
      data: {
        ebicaSyncStatus: "SYNCING",
        assignedTableId: tableId,
        idempotencyKey: r.idempotencyKey ?? idempotencyKey,
        confirmedById: staffId,
      },
    });
    return { alreadyConfirmed: false as const, reservation: updated };
  });

  // すでに確定済みなら冪等に返す
  if (prepared.alreadyConfirmed) {
    return { ok: true, alreadyConfirmed: true, reservation: prepared.reservation };
  }

  const r = prepared.reservation;
  const customer = await prisma.customer.findUnique({
    where: { id: r.customerId },
  });
  const course = r.courseId
    ? await prisma.course.findUnique({ where: { id: r.courseId } })
    : null;

  // --- Step B: ebica登録（トランザクション外・外部I/O） ---
  const ebicaResult = await ebicaService.createReservation({
    idempotencyKey: r.idempotencyKey ?? idempotencyKey,
    reservationId: r.id,
    reservedAt: r.reservedAt.toISOString(),
    partySize: r.partySize,
    courseName: course?.name,
    tableId: r.assignedTableId ?? undefined,
    customer: {
      name: customer?.name ?? "",
      phone: customer?.phone ?? undefined,
      email: customer?.email ?? undefined,
    },
    note: r.requestNote ?? undefined,
  });

  // --- Step C: 結果をDBへ反映 ---
  if (ebicaResult.success) {
    const confirmed = await prisma.reservation.update({
      where: { id: r.id },
      data: {
        status: "CONFIRMED",
        ebicaSyncStatus: "SYNCED",
        ebicaReservationId: ebicaResult.ebicaReservationId ?? null,
        ebicaTableId: ebicaResult.ebicaTableId ?? null,
        ebicaRegisteredAt: ebicaResult.registeredAt
          ? new Date(ebicaResult.registeredAt)
          : new Date(),
        ebicaResponse: (ebicaResult.raw ?? ebicaResult) as object,
        confirmedAt: new Date(),
      },
    });

    await recordAudit({
      actorId: staffId,
      action: "RESERVATION_CONFIRM",
      targetType: "Reservation",
      targetId: r.id,
      metadata: { ebicaReservationId: ebicaResult.ebicaReservationId },
    });

    // お客様へ確定通知
    await NotifyService.toCustomer({
      type: "RESERVATION_CONFIRMED",
      lineUserId: customer?.lineUserId,
      text: customerConfirmedMessage({
        customerName: customer?.name ?? "",
        reservedAt: r.reservedAt,
        reservedTime: r.reservedTime,
        partySize: r.partySize,
        courseName: course?.name,
      }),
      reservationId: r.id,
    });

    return { ok: true, alreadyConfirmed: false, reservation: confirmed };
  }

  // 失敗: PENDINGへ戻し FAILED を記録。お客様へ確定通知しない。
  const failed = await prisma.reservation.update({
    where: { id: r.id },
    data: {
      status: "PENDING",
      ebicaSyncStatus: "FAILED",
      ebicaResponse: (ebicaResult.raw ?? ebicaResult) as object,
    },
  });

  await recordAudit({
    actorId: staffId,
    action: "EBICA_SYNC",
    targetType: "Reservation",
    targetId: r.id,
    metadata: { success: false, error: ebicaResult.errorMessage },
  });

  // スタッフへエラー通知
  await NotifyService.toStaff({
    type: "STAFF_EBICA_ERROR",
    text: staffEbicaErrorMessage({
      customerName: customer?.name ?? "",
      reservedAt: r.reservedAt,
      reservedTime: r.reservedTime,
      partySize: r.partySize,
      error: ebicaResult.errorMessage ?? ebicaResult.errorCode ?? "API Error",
    }),
    reservationId: r.id,
  });

  throw new ReservationError(
    "EBICA_SYNC_FAILED",
    ebicaResult.errorMessage ?? "ebicaへの登録に失敗しました",
  );
}

/** 予約拒否 */
export async function rejectReservation(params: {
  reservationId: string;
  staffId: string;
  reason?: string;
}) {
  const r = await prisma.reservation.findUnique({
    where: { id: params.reservationId },
    include: { customer: true, course: true },
  });
  if (!r) throw new ReservationError("NOT_FOUND", "予約が見つかりません");
  if (r.status !== "PENDING") {
    throw new ReservationError(
      "INVALID_STATE",
      `この状態(${r.status})からは拒否できません`,
    );
  }

  const updated = await prisma.reservation.update({
    where: { id: r.id },
    data: { status: "REJECTED", rejectedAt: new Date() },
  });

  await recordAudit({
    actorId: params.staffId,
    action: "RESERVATION_REJECT",
    targetType: "Reservation",
    targetId: r.id,
    metadata: { reason: params.reason },
  });

  await NotifyService.toCustomer({
    type: "RESERVATION_REJECTED",
    lineUserId: r.customer.lineUserId,
    text: customerRejectedMessage({
      customerName: r.customer.name,
      reservedAt: r.reservedAt,
      reservedTime: r.reservedTime,
      partySize: r.partySize,
    }),
    reservationId: r.id,
  });

  return updated;
}

/** 来店完了 → Visit生成・カルテ更新 */
export async function completeReservation(params: {
  reservationId: string;
  staffId: string;
  summary?: string;
}) {
  const r = await prisma.reservation.findUnique({
    where: { id: params.reservationId },
    include: { course: true },
  });
  if (!r) throw new ReservationError("NOT_FOUND", "予約が見つかりません");
  if (r.status !== "CONFIRMED") {
    throw new ReservationError(
      "INVALID_STATE",
      "確定済みの予約のみ来店完了にできます",
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    const res = await tx.reservation.update({
      where: { id: r.id },
      data: { status: "COMPLETED", completedAt: new Date() },
    });
    await tx.visit.create({
      data: {
        customerId: r.customerId,
        reservationId: r.id,
        visitedAt: r.reservedAt,
        partySize: r.partySize,
        courseName: r.course?.name ?? null,
        companionNote: r.companionNote,
        purpose: r.purpose,
        summary: params.summary ?? null,
      },
    });
    // カルテの来店統計を更新
    const cust = await tx.customer.findUnique({ where: { id: r.customerId } });
    await tx.customer.update({
      where: { id: r.customerId },
      data: {
        visitCount: { increment: 1 },
        lastVisitAt: r.reservedAt,
        firstVisitAt: cust?.firstVisitAt ?? r.reservedAt,
      },
    });
    return res;
  });

  await recordAudit({
    actorId: params.staffId,
    action: "RESERVATION_COMPLETE",
    targetType: "Reservation",
    targetId: r.id,
  });

  return updated;
}
