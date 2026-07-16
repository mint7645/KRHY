import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // 깊은 남보라 배경 + 따뜻한 파티 액센트
        ink: {
          950: "#151226", // 페이지 배경
          900: "#1d1936", // 카드 배경
          800: "#282148", // 카드 강조/보더
          700: "#37305e",
        },
        party: {
          coral: "#ff7a6b",  // 메인 액션
          yellow: "#ffd166", // 타이머/포인트
          mint: "#5eead4",   // 성공/제출 완료
          lilac: "#c4b5fd",  // 보조 텍스트 포인트
        },
      },
      fontFamily: {
        display: ["var(--font-jua)", "sans-serif"],
        body: ["var(--font-noto)", "sans-serif"],
      },
      boxShadow: {
        chunky: "0 6px 0 rgba(0,0,0,0.35)",
        card: "0 10px 30px rgba(0,0,0,0.35)",
      },
      keyframes: {
        wiggle: {
          "0%, 100%": { transform: "rotate(-2deg)" },
          "50%": { transform: "rotate(2deg)" },
        },
        pop: {
          "0%": { transform: "scale(0.9)", opacity: "0" },
          "100%": { transform: "scale(1)", opacity: "1" },
        },
      },
      animation: {
        wiggle: "wiggle 1.2s ease-in-out infinite",
        pop: "pop 0.25s ease-out",
      },
    },
  },
  plugins: [],
};
export default config;
