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
 * 実ebica API連携（Phase 2）。
 *
 * ⚠️ ebica APIの正式仕様が未確定のため、現時点では実装しない（推測実装禁止 / Rule 2）。
 * 正式仕様（認証方式・エンドポイント・リクエスト/レスポンススキーマ・冪等の仕組み・
 * 席登録可否・エラーコード体系）が判明した時点で、このクラスにマッピングを実装し、
 * EBICA_ADAPTER=http で MockEbicaAdapter から差し替える。
 *
 * 設計書: docs/ebica-integration.md 第9章（確認チェックリスト）
 */
export class HttpEbicaAdapter implements EbicaAdapter {
  constructor(
    private readonly baseUrl: string,
    private readonly apiKey: string,
  ) {}

  private notImplemented(method: string): never {
    throw new Error(
      `HttpEbicaAdapter.${method} は未実装です。ebica API正式仕様の確定後に実装してください（docs/ebica-integration.md）。`,
    );
  }

  async checkAvailability(
    _params: CheckAvailabilityParams,
  ): Promise<AvailabilityResult> {
    this.notImplemented("checkAvailability");
  }

  async createReservation(
    _params: CreateReservationParams,
  ): Promise<CreateReservationResult> {
    this.notImplemented("createReservation");
  }

  async updateReservation(
    _params: UpdateReservationParams,
  ): Promise<UpdateReservationResult> {
    this.notImplemented("updateReservation");
  }

  async cancelReservation(
    _params: CancelReservationParams,
  ): Promise<CancelReservationResult> {
    this.notImplemented("cancelReservation");
  }

  async assignTable(_params: AssignTableParams): Promise<AssignTableResult> {
    this.notImplemented("assignTable");
  }
}
