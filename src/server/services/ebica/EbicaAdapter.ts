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

// 指示書 第15項に準拠した Adapter インターフェース（確定・安定）。
// 実装は差し替え可能: MockEbicaAdapter / HttpEbicaAdapter(仕様確定後)
export interface EbicaAdapter {
  checkAvailability(
    params: CheckAvailabilityParams,
  ): Promise<AvailabilityResult>;

  createReservation(
    params: CreateReservationParams,
  ): Promise<CreateReservationResult>;

  updateReservation(
    params: UpdateReservationParams,
  ): Promise<UpdateReservationResult>;

  cancelReservation(
    params: CancelReservationParams,
  ): Promise<CancelReservationResult>;

  assignTable(params: AssignTableParams): Promise<AssignTableResult>;
}
