import type { Metadata, Viewport } from "next";
import { Jua, Noto_Sans_KR } from "next/font/google";
import "./globals.css";

// 아기자기한 파티 느낌의 디스플레이 폰트 + 가독성 좋은 본문 폰트
const jua = Jua({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-jua",
});

const noto = Noto_Sans_KR({
  subsets: ["latin"],
  variable: "--font-noto",
});

export const metadata: Metadata = {
  title: "그림전화 - 텔레스트레이션 온라인",
  description: "친구들과 실시간으로 즐기는 그림 전달 파티 게임",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1, // 캔버스 드로잉 중 모바일 핀치 줌 방지
  themeColor: "#151226",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ko" className="dark">
      <body
        className={`${jua.variable} ${noto.variable} font-body bg-ink-950 text-slate-100 min-h-dvh antialiased`}
      >
        {children}
      </body>
    </html>
  );
}
