import { afterEach, describe, expect, it } from "vitest";
import { MockEbicaAdapter } from "./MockEbicaAdapter";

const baseParams = {
  reservationId: "res_1",
  reservedAt: "2026-09-15T10:00:00.000Z",
  partySize: 2,
  customer: { name: "山田 太郎" },
};

describe("MockEbicaAdapter", () => {
  afterEach(() => {
    delete process.env.EBICA_MOCK_FAIL;
    delete process.env.EBICA_MOCK_TIMEOUT;
    delete process.env.EBICA_MOCK_NO_AVAILABILITY;
  });

  it("checkAvailability は既定で空きあり（available:true）を返す", async () => {
    const adapter = new MockEbicaAdapter();
    const res = await adapter.checkAvailability({
      reservedAt: baseParams.reservedAt,
      partySize: baseParams.partySize,
    });
    expect(res.success).toBe(true);
    expect(res.available).toBe(true);
  });

  it("EBICA_MOCK_NO_AVAILABILITY=1 で空きなし（available:false）を返す", async () => {
    process.env.EBICA_MOCK_NO_AVAILABILITY = "1";
    const adapter = new MockEbicaAdapter();
    const res = await adapter.checkAvailability({
      reservedAt: baseParams.reservedAt,
      partySize: baseParams.partySize,
    });
    expect(res.success).toBe(true);
    expect(res.available).toBe(false);
  });

  it("同一idempotencyKeyの再送は同じebica予約IDを返す（二重登録防止）", async () => {
    const adapter = new MockEbicaAdapter();
    const p = { ...baseParams, idempotencyKey: "res_1:confirm" };
    const first = await adapter.createReservation(p);
    const second = await adapter.createReservation(p);

    expect(first.success).toBe(true);
    expect(second.success).toBe(true);
    expect(second.ebicaReservationId).toBe(first.ebicaReservationId);
  });

  it("EBICA_MOCK_FAIL=1 で失敗を返す（success:false）", async () => {
    process.env.EBICA_MOCK_FAIL = "1";
    const adapter = new MockEbicaAdapter();
    const res = await adapter.createReservation({
      ...baseParams,
      idempotencyKey: "res_fail:confirm",
    });
    expect(res.success).toBe(false);
    expect(res.errorCode).toBe("MOCK_EBICA_ERROR");
    expect(res.ebicaReservationId).toBeUndefined();
  });

  it("note に #failebica が含まれると失敗する", async () => {
    const adapter = new MockEbicaAdapter();
    const res = await adapter.createReservation({
      ...baseParams,
      idempotencyKey: "res_2:confirm",
      note: "テスト #failebica",
    });
    expect(res.success).toBe(false);
  });

  it("EBICA_MOCK_TIMEOUT=1 でタイムアウト例外を投げる", async () => {
    process.env.EBICA_MOCK_TIMEOUT = "1";
    const adapter = new MockEbicaAdapter();
    await expect(
      adapter.createReservation({
        ...baseParams,
        idempotencyKey: "res_3:confirm",
      }),
    ).rejects.toThrow("MOCK_EBICA_TIMEOUT");
  });

  it("席指定時は ebicaTableId を返す", async () => {
    const adapter = new MockEbicaAdapter();
    const res = await adapter.createReservation({
      ...baseParams,
      idempotencyKey: "res_4:confirm",
      tableId: "tbl_1",
    });
    expect(res.ebicaTableId).toBe("MOCK-TBL-tbl_1");
  });
});
