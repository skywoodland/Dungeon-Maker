import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const SITE_URL = "https://dungeon-maker-mu.vercel.app";
const DESCRIPTION = "모험가를 심층으로 유인해 코어를 지켜라 — 모바일 가로형 자유 배치 성장형 던전 디펜스";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "던전 메이커",
  description: DESCRIPTION,
  applicationName: "던전 메이커",
  other: { "mobile-web-app-capable": "yes" },
  appleWebApp: { capable: true, title: "던전 메이커", statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  openGraph: {
    type: "website",
    url: "/",
    siteName: "던전 메이커",
    title: "던전 메이커",
    description: DESCRIPTION,
    locale: "ko_KR",
    images: [{ url: "/og.jpg", width: 1200, height: 630, alt: "던전 메이커" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "던전 메이커",
    description: DESCRIPTION,
    images: ["/og.jpg"],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  // 노치/홈 인디케이터 영역까지 화면 사용 (게임 영역은 GameViewport 에서 safe-area 안쪽에 맞춤)
  viewportFit: "cover",
  themeColor: "#0a0a0c",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="ko" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="h-full overflow-hidden bg-[#0a0a0c]">{children}</body>
    </html>
  );
}
