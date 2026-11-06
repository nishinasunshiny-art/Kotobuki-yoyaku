import type { EbicaAdapter } from "./EbicaAdapter";
import type {
  AssignTableParams,
  AssignTableResult,
  AvailabilityResult,
  CancelReservationParams,
  CancelReservationResult,
  CheckAvailabilityParams,
  CreateReservationParams,
  CreateReservationResult,
  UpdateReservationParams,
  UpdateReservationResult,
} from "./types";

/**
 * ebica APIの正式仕様が未確定のため、実HTTP通信を一切行わないMock。
 * - 決定的（同じ入力→同じ結果）
 * - idempotencyKeyで冪等（同キー再送は初回と同じebica予約IDを返す）
 * - 障害/タイムアウトを環境変数やnoteフラグで再現し、異常系フローを検証可能
 *
 * 設計書: docs/ebica-integration.md 第4章
 */
export class MockEbicaAdapter implements EbicaAdapter {
  // プロセス内メモリでの冪等記録（実運用の冪等はDBのidempotencyKeyで担保）
  private readonly issued = new Map<string, CreateReservationResult>();

  private shouldFail(note?: string): boolean {
    if (process.env.EBICA_MOCK_FAIL === "1") return true;
    if (note && note.includes("#failebica")) return true;
    return false;
  }

  private async maybeTimeout(note?: string): Promise<void> {
    if (process.env.EBICA_MOCK_TIMEOUT === "1" || note?.includes("#timeout")) {
      // タイムアウト再現（呼び出し側のタイムアウト処理を検証するため）
      await new Promise((r) => setTimeout(r, 100));
      throw new Error("MOCK_EBICA_TIMEOUT");
    }
  }

  async checkAvailability(
    _params: CheckAvailabilityParams,
  ): Promise<AvailabilityResult> {
    // 検証/デモ用: EBICA_MOCK_NO_AVAILABILITY=1 で「空きなし」を再現し、事前判定ブロックを確認できる。
    if (process.env.EBICA_MOCK_NO_AVAILABILITY === "1") {
      return { success: true, available: false, candidateTableIds: [] };
    }
    // 既定のMockでは席計算をせず常に空きありとし、自作DB側で人数/席の整合を担保する。
    return { success: true, available: true, candidateTableIds: [] };
  }

  async createReservation(
    params: CreateReservationParams,
  ): Promise<CreateReservationResult> {
    await this.maybeTimeout(params.note);

    if (this.shouldFail(params.note)) {
      return {
        success: false,
        errorCode: "MOCK_EBICA_ERROR",
        errorMessage: "Mock ebica: 予約登録に失敗しました（テスト用）",
        raw: { mock: true, failed: true },
      };
    }

    // 冪等: 同一idempotencyKeyは初回と同じ結果
    const existing = this.issued.get(params.idempotencyKey);
    if (existing) return existing;

    const result: CreateReservationResult = {
      success: true,
      ebicaReservationId: `MOCK-${params.idempotencyKey}`,
      ebicaTableId: params.tableId ? `MOCK-TBL-${params.tableId}` : undefined,
      registeredAt: new Date().toISOString(),
      raw: { mock: true, echo: params },
    };
    this.issued.set(params.idempotencyKey, result);
    return result;
  }

  async updateReservation(
    params: UpdateReservationParams,
  ): Promise<UpdateReservationResult> {
    await this.maybeTimeout(params.note);
    if (this.shouldFail(params.note)) {
      return {
        success: false,
        errorCode: "MOCK_EBICA_ERROR",
        errorMessage: "Mock ebica: 更新に失敗しました（テスト用）",
      };
    }
    return { success: true, raw: { mock: true, echo: params } };
  }

  async cancelReservation(
    params: CancelReservationParams,
  ): Promise<CancelReservationResult> {
    if (this.shouldFail()) {
      return {
        success: false,
        errorCode: "MOCK_EBICA_ERROR",
        errorMessage: "Mock ebica: キャンセルに失敗しました（テスト用）",
      };
    }
    return { success: true, raw: { mock: true, echo: params } };
  }

  async assignTable(params: AssignTableParams): Promise<AssignTableResult> {
    return {
      success: true,
      ebicaTableId: `MOCK-TBL-${params.tableId}`,
      raw: { mock: true, echo: params },
    };
  }
}
