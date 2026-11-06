import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ことぶき 予約システム",
  description: "LINE予約・顧客カルテ・ebica連携システム",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ja" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-gray-50 text-gray-900">
        {children}
      </body>
    </html>
  );
}
