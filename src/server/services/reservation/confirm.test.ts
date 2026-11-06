import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import {
  ReservationError,
  confirmReservation,
  createReservationRequest,
} from "./ReservationService";

// DBを使う統合テスト。RUN_DB_TESTS=1 のときのみ実行。
// 実行例: RUN_DB_TESTS=1 DATABASE_URL=... npx vitest run src/server/services/reservation/confirm.test.ts
const run = process.env.RUN_DB_TESTS === "1";

describe.skipIf(!run)("confirmReservation 統合", () => {
  let courseId: string;
  let staffId: string;
  let tableId: string;

  beforeAll(async () => {
    const course = await prisma.course.findFirstOrThrow({
      where: { isPublished: true },
    });
    courseId = course.id;
    const staff = await prisma.staffUser.findFirstOrThrow();
    staffId = staff.id;
    const table = await prisma.table.findFirstOrThrow();
    tableId = table.id;
  });

  afterEach(() => {
    delete process.env.EBICA_MOCK_FAIL;
    delete process.env.EBICA_MOCK_NO_AVAILABILITY;
  });

  function futureDate(daysAhead: number) {
    const d = new Date(Date.now() + daysAhead * 86400000);
    return d.toISOString().slice(0, 10);
  }

  it("正常系: 確定でCONFIRMED/SYNCED＋ebica予約IDが保存される", async () => {
    const r = await createReservationRequest({
      name: "テスト太郎",
      phone: "09000000001",
      email: "t1@example.com",
      reservedDate: futureDate(3),
      reservedTime: "18:00",
      partySize: 2,
      courseId,
      allergies: [],
      dislikes: [],
      likes: [],
    });
    expect(r.status).toBe("PENDING");

    const res = await confirmReservation({
      reservationId: r.id,
      staffId,
      idempotencyKey: `${r.id}:confirm`,
    });
    expect(res.reservation.status).toBe("CONFIRMED");
    expect(res.reservation.ebicaSyncStatus).toBe("SYNCED");
    expect(res.reservation.ebicaReservationId).toBeTruthy();
  });

  it("空きなし: ebicaがavailable:falseなら予約リクエストをブロック（NO_AVAILABILITY・レコード未作成）", async () => {
    process.env.EBICA_MOCK_NO_AVAILABILITY = "1";
    const before = await prisma.reservation.count();
    await expect(
      createReservationRequest({
        name: "空き無し太郎",
        phone: "09099990001",
        email: "fullbooking@example.com",
        reservedDate: futureDate(7),
        reservedTime: "18:00",
        partySize: 2,
        courseId,
        allergies: [],
        dislikes: [],
        likes: [],
      }),
    ).rejects.toMatchObject({ code: "NO_AVAILABILITY" });
    // ブロック時は予約レコードを作らない
    const after = await prisma.reservation.count();
    expect(after).toBe(before);
  });

  it("冪等: 確定済みを再度確定してもalreadyConfirmed", async () => {
    const r = await createReservationRequest({
      name: "テスト冪等",
      phone: "09000000002",
      email: "t2@example.com",
      reservedDate: futureDate(4),
      reservedTime: "18:00",
      partySize: 2,
      courseId,
      allergies: [],
      dislikes: [],
      likes: [],
    });
    await confirmReservation({ reservationId: r.id, staffId });
    const again = await confirmReservation({ reservationId: r.id, staffId });
    expect(again.alreadyConfirmed).toBe(true);
  });

  it("異常系: ebica失敗時はPENDINGのまま・FAILED・例外", async () => {
    process.env.EBICA_MOCK_FAIL = "1";
    const r = await createReservationRequest({
      name: "テスト失敗",
      phone: "09000000003",
      email: "t3@example.com",
      reservedDate: futureDate(5),
      reservedTime: "18:00",
      partySize: 2,
      courseId,
      allergies: [],
      dislikes: [],
      likes: [],
    });
    await expect(
      confirmReservation({ reservationId: r.id, staffId }),
    ).rejects.toBeInstanceOf(ReservationError);

    const after = await prisma.reservation.findUniqueOrThrow({
      where: { id: r.id },
    });
    expect(after.status).toBe("PENDING");
    expect(after.ebicaSyncStatus).toBe("FAILED");
  });

  it("二重予約防止: 同一席・同一時刻の2件目はDOUBLE_BOOKING", async () => {
    const date = futureDate(6);
    const time = "20:00";
    const r1 = await createReservationRequest({
      name: "席A",
      phone: "09000000004",
      email: "t4@example.com",
      reservedDate: date,
      reservedTime: time,
      partySize: 2,
      courseId,
      allergies: [],
      dislikes: [],
      likes: [],
    });
    const r2 = await createReservationRequest({
      name: "席B",
      phone: "09000000005",
      email: "t5@example.com",
      reservedDate: date,
      reservedTime: time,
      partySize: 2,
      courseId,
      allergies: [],
      dislikes: [],
      likes: [],
    });

    await confirmReservation({
      reservationId: r1.id,
      staffId,
      assignedTableId: tableId,
    });
    await expect(
      confirmReservation({
        reservationId: r2.id,
        staffId,
        assignedTableId: tableId,
      }),
    ).rejects.toThrow(/DOUBLE_BOOKING|同じ席/);
  });
});
