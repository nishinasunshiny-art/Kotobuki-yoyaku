// ebica連携の「自作システム側の契約」型。
// 注意: これらはebicaのフィールド名ではない。HttpEbicaAdapter実装時に
// 正式仕様へのマッピングをAdapter内部で行う。
// 設計書: docs/ebica-integration.md

export interface EbicaResultBase {
  success: boolean;
  raw?: unknown; // ebicaの生レスポンス（監査保存用）
  errorCode?: string;
  errorMessage?: string;
}

export interface EbicaCustomer {
  name: string;
  phone?: string;
  email?: string;
}

export interface CreateReservationParams {
  idempotencyKey: string; // 必須。二重登録防止
  reservationId: string; // 自作システムの予約ID（外部照合用）
  reservedAt: string; // ISO8601
  partySize: number;
  courseName?: string;
  tableId?: string; // 自作システムのTable.id
  customer: EbicaCustomer;
  note?: string;
}

export interface CreateReservationResult extends EbicaResultBase {
  ebicaReservationId?: string;
  ebicaTableId?: string;
  registeredAt?: string;
}

export interface CheckAvailabilityParams {
  reservedAt: string;
  partySize: number;
  durationMinutes?: number;
}

export interface AvailabilityResult extends EbicaResultBase {
  available?: boolean;
  candidateTableIds?: string[];
}

export interface UpdateReservationParams {
  idempotencyKey: string;
  ebicaReservationId: string;
  reservedAt?: string;
  partySize?: number;
  tableId?: string;
  note?: string;
}

export type UpdateReservationResult = EbicaResultBase;

export interface CancelReservationParams {
  idempotencyKey: string;
  ebicaReservationId: string;
  reason?: string;
}

export type CancelReservationResult = EbicaResultBase;

export interface AssignTableParams {
  idempotencyKey: string;
  ebicaReservationId: string;
  tableId: string;
}

export interface AssignTableResult extends EbicaResultBase {
  ebicaTableId?: string;
}
