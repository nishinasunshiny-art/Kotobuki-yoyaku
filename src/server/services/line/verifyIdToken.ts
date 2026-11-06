// LIFF IDトークンのサーバ側検証。
// クライアント申告の lineUserId は信用せず、LINEの検証エンドポイントで id_token を検証し、
// 署名・発行者・有効期限・aud(チャネルID) を LINE 側で確認した結果の sub(=lineUserId) だけを信頼する。
// 設計書: docs/line-integration.md 第4章 / docs/production-readiness.md A項（🔴必須）

const LINE_VERIFY_ENDPOINT = "https://api.line.me/oauth2/v2.1/verify";

export interface VerifiedLineIdentity {
  lineUserId: string; // 検証済み sub
  name?: string;
  picture?: string;
}

/**
 * LIFFのIDトークンを検証して、信頼できるLINEユーザーIDを返す。
 * - LINE_LOGIN_CHANNEL_ID 未設定（LINE未連携環境）では null を返す＝LINE識別なしとして扱う。
 * - 検証失敗（改ざん・期限切れ・aud不一致など）でも null。呼び出し側で 401 を返す。
 */
export async function verifyLineIdToken(
  idToken: string,
): Promise<VerifiedLineIdentity | null> {
  const clientId = process.env.LINE_LOGIN_CHANNEL_ID;
  if (!clientId) return null; // LINE未設定環境

  let res: Response;
  try {
    res = await fetch(LINE_VERIFY_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ id_token: idToken, client_id: clientId }),
      // 外部I/O。呼び出し側のタイムアウト境界に任せる。
      cache: "no-store",
    });
  } catch {
    return null;
  }
  if (!res.ok) return null;

  const data = (await res.json().catch(() => null)) as {
    sub?: string;
    aud?: string;
    name?: string;
    picture?: string;
  } | null;

  // LINEが検証した上で sub を返す。aud は念のため自前でも突き合わせる。
  if (!data?.sub) return null;
  if (data.aud && data.aud !== clientId) return null;

  return { lineUserId: data.sub, name: data.name, picture: data.picture };
}
