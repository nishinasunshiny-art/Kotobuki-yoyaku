import type { NextConfig } from "next";

// 全ルート共通の安全なセキュリティヘッダ。
// 注意: CSP / frame-ancestors は LIFF(LINE内ブラウザ) との両立調整が必要なため、
//       LIFFドメイン確定後に別途追加する（docs/production-readiness.md A項）。
const baseSecurityHeaders = [
  // HTTPSのみ許可（Vercel等のHTTPS環境で有効。http(dev)では無視される）
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  // MIMEタイプの推測を禁止
  { key: "X-Content-Type-Options", value: "nosniff" },
  // リファラの送出を最小化
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // 不要な強力APIを既定で無効化
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
];

const nextConfig: NextConfig = {
  async headers() {
    return [
      // 全ルート共通
      { source: "/:path*", headers: baseSecurityHeaders },
      // 管理画面はフレーム埋め込み禁止（LIFFには付けない）
      {
        source: "/admin/:path*",
        headers: [{ key: "X-Frame-Options", value: "DENY" }],
      },
    ];
  },
};

export default nextConfig;
