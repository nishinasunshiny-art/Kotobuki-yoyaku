import { prisma } from "@/lib/prisma";
import type { EbicaAdapter } from "./EbicaAdapter";
import { HttpEbicaAdapter } from "./HttpEbicaAdapter";
import { MockEbicaAdapter } from "./MockEbicaAdapter";
import type {
  AvailabilityResult,
  CheckAvailabilityParams,
  CreateReservationParams,
  CreateReservationResult,
} from "./types";

/**
 * ebica連携の共通処理層。
 * - Adapterの選択（mock/http）
 * - 呼び出しの監査ログ記録（EbicaSyncLog）
 * - タイムアウト制御
 * 上位（ReservationService）はこのServiceだけを使い、ebicaの詳細を知らない。
 *
 * 設計書: docs/ebica-integration.md 第5章
 */

const EBICA_TIMEOUT_MS = 10_000;

function buildAdapter(): EbicaAdapter {
  const kind = (process.env.EBICA_ADAPTER ?? "mock").toLowerCase();
  if (kind === "http") {
    const baseUrl = process.env.EBICA_BASE_URL ?? "";
    const apiKey = process.env.EBICA_API_KEY ?? "";
    return new HttpEbicaAdapter(baseUrl, apiKey);
  }
  return new MockEbicaAdapter();
}

async function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("EBICA_TIMEOUT")), ms);
  });
  try {
    return await Promise.race([p, timeout]);
  } finally {
    clearTimeout(timer!);
  }
}

export class EbicaService {
  private readonly adapter: EbicaAdapter;

  constructor(adapter?: EbicaAdapter) {
    this.adapter = adapter ?? buildAdapter();
  }

  /**
   * ebica側に空き（予約可能か）を問い合わせる。予約リクエスト作成の事前判定に使う。
   * - まだ予約レコードが無い段階で呼ぶため EbicaSyncLog には記録しない。
   * - タイムアウト/例外は success:false（判定不能）として返す。上位は「判定不能＝ブロックしない」
   *   方針（お客様をebica障害で弾かない。確定はスタッフ＋ebica登録で担保）で扱う。
   */
  async checkAvailability(
    params: CheckAvailabilityParams,
  ): Promise<AvailabilityResult> {
    try {
      return await withTimeout(
        this.adapter.checkAvailability(params),
        EBICA_TIMEOUT_MS,
      );
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      return {
        success: false,
        errorCode: message === "EBICA_TIMEOUT" ? "TIMEOUT" : "EXCEPTION",
        errorMessage: message,
      };
    }
  }

  /**
   * 予約をebicaへ登録する。結果はEbicaSyncLogに記録する。
   * タイムアウトや例外は success:false として返し、上位で確定にしない判断をさせる。
   */
  async createReservation(
    params: CreateReservationParams,
  ): Promise<CreateReservationResult> {
    try {
      const result = await withTimeout(
        this.adapter.createReservation(params),
        EBICA_TIMEOUT_MS,
      );
      await this.log(params.reservationId, "createReservation", params, result);
      return result;
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      const result: CreateReservationResult = {
        success: false,
        errorCode: message === "EBICA_TIMEOUT" ? "TIMEOUT" : "EXCEPTION",
        errorMessage: message,
      };
      await this.log(params.reservationId, "createReservation", params, result);
      return result;
    }
  }

  private async log(
    reservationId: string,
    operation: string,
    request: unknown,
    result: { success: boolean; raw?: unknown; errorMessage?: string; errorCode?: string },
  ) {
    try {
      await prisma.ebicaSyncLog.create({
        data: {
          reservationId,
          operation,
          idempotencyKey:
            (request as CreateReservationParams)?.idempotencyKey ?? null,
          request: request as object,
          response: (result.raw ?? result) as object,
          success: result.success,
          errorMessage: result.errorMessage ?? null,
        },
      });
    } catch {
      // ログ失敗で本処理を止めない
    }
  }
}

export const ebicaService = new EbicaService();
