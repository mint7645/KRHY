"use client";

import { useEffect, useRef, useState } from "react";
import { Timer } from "lucide-react";

interface GameTimerProps {
  /** 라운드 마감 시각 (epoch ms). DB의 rooms.phase_ends_at 기준 → 모든 클라이언트가 동일한 타이머를 봄 */
  deadline: number;
  /** 전체 라운드 길이 (초) - 프로그레스 바 비율 계산용 */
  durationSec: number;
  /** 타이머가 0이 되는 순간 1회 호출 (자동 제출 트리거) */
  onExpire?: () => void;
}

/**
 * 남은 시간을 프로그레스 바 + 숫자로 보여주는 타이머.
 * setInterval(200ms)로 남은 시간을 다시 계산하므로 탭이 비활성화됐다 돌아와도
 * 서버 마감 시각 기준으로 정확하게 표시됩니다.
 */
export default function GameTimer({ deadline, durationSec, onExpire }: GameTimerProps) {
  const [remainMs, setRemainMs] = useState(() => Math.max(0, deadline - Date.now()));
  const expiredRef = useRef(false);

  useEffect(() => {
    // 마감 시각이 바뀌면(새 라운드) 만료 플래그 초기화
    expiredRef.current = false;
    setRemainMs(Math.max(0, deadline - Date.now()));

    const tick = () => {
      const remain = Math.max(0, deadline - Date.now());
      setRemainMs(remain);
      if (remain <= 0 && !expiredRef.current) {
        expiredRef.current = true;
        onExpire?.();
      }
    };
    const timer = setInterval(tick, 200);
    return () => clearInterval(timer);
  }, [deadline, onExpire]);

  const remainSec = Math.ceil(remainMs / 1000);
  const ratio = Math.min(1, remainMs / (durationSec * 1000));

  // 남은 시간에 따라 색상 변화: 민트 → 노랑 → 코랄
  const barColor =
    ratio > 0.5 ? "bg-party-mint" : ratio > 0.2 ? "bg-party-yellow" : "bg-party-coral";
  const urgent = remainSec <= 10 && remainSec > 0;

  return (
    <div className="w-full" role="timer" aria-live="polite" aria-label={`남은 시간 ${remainSec}초`}>
      <div className="flex items-center justify-between mb-1.5">
        <span className="flex items-center gap-1.5 text-sm text-slate-400">
          <Timer size={16} /> 남은 시간
        </span>
        <span
          className={`font-display text-xl tabular-nums ${
            urgent ? "text-party-coral animate-wiggle" : "text-slate-100"
          }`}
        >
          {remainSec}초
        </span>
      </div>
      <div className="h-3 rounded-full bg-ink-800 overflow-hidden">
        <div
          className={`h-full rounded-full transition-[width] duration-200 ease-linear ${barColor}`}
          style={{ width: `${ratio * 100}%` }}
        />
      </div>
    </div>
  );
}
