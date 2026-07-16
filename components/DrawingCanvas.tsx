"use client";

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { Eraser, Paintbrush, Trash2 } from "lucide-react";

/** 부모(게임 화면)에서 캔버스를 제어하기 위한 핸들 */
export interface DrawingCanvasHandle {
  /** 현재 그림을 dataURL(jpeg)로 추출 - 제출 시 사용 */
  getDataURL: () => string;
  /** 전체 지우기 */
  clear: () => void;
}

interface DrawingCanvasProps {
  /** 제출 완료/시간 종료 후 그리기 잠금 */
  disabled?: boolean;
}

/** 팔레트 (흰 배경 위 선명한 8색) */
const COLORS = [
  "#1f2937", // 먹색 (기본)
  "#ef4444", // 빨강
  "#f97316", // 주황
  "#eab308", // 노랑
  "#22c55e", // 초록
  "#3b82f6", // 파랑
  "#a855f7", // 보라
  "#ec4899", // 분홍
];

const BRUSH_SIZES = [4, 8, 14, 24];

/** 캔버스 내부 해상도. CSS 로는 반응형(정사각형)으로 줄어들지만 그림 데이터는 항상 이 해상도 */
const CANVAS_SIZE = 800;

/**
 * HTML5 Canvas 기반 드로잉 컴포넌트.
 * - Pointer Events 사용 → 마우스 / 터치 / 펜 모두 동일 코드로 지원
 * - 내부 좌표계는 800x800 고정, CSS 크기와의 비율을 계산해 좌표 변환
 *   → 어떤 화면 크기에서 그려도 그림이 깨지지 않음 (요구사항 A)
 * - 지우개는 흰색 배경 위에 흰색으로 그리는 방식 (내보내기 결과가 깔끔함)
 */
const DrawingCanvas = forwardRef<DrawingCanvasHandle, DrawingCanvasProps>(
  function DrawingCanvas({ disabled = false }, ref) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const drawingRef = useRef(false);
    const lastPointRef = useRef<{ x: number; y: number } | null>(null);

    const [color, setColor] = useState(COLORS[0]);
    const [brushSize, setBrushSize] = useState(BRUSH_SIZES[1]);
    const [isEraser, setIsEraser] = useState(false);

    /** 마운트 시 흰 배경으로 초기화 (jpeg 내보내기 시 검은 배경 방지) */
    useEffect(() => {
      const ctx = canvasRef.current?.getContext("2d");
      if (!ctx) return;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    }, []);

    useImperativeHandle(ref, () => ({
      getDataURL: () =>
        // jpeg 품질 0.7: 선 그림 기준 30~80KB 수준으로 DB에 저장하기 적당한 크기
        canvasRef.current?.toDataURL("image/jpeg", 0.7) ?? "",
      clear: clearAll,
    }));

    function clearAll() {
      const ctx = canvasRef.current?.getContext("2d");
      if (!ctx) return;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    }

    /** 화면(CSS) 좌표 → 캔버스 내부(800x800) 좌표 변환 */
    function toCanvasPoint(e: React.PointerEvent<HTMLCanvasElement>) {
      const canvas = canvasRef.current!;
      const rect = canvas.getBoundingClientRect();
      const scaleX = CANVAS_SIZE / rect.width;
      const scaleY = CANVAS_SIZE / rect.height;
      return {
        x: (e.clientX - rect.left) * scaleX,
        y: (e.clientY - rect.top) * scaleY,
      };
    }

    function drawSegment(from: { x: number; y: number }, to: { x: number; y: number }) {
      const ctx = canvasRef.current?.getContext("2d");
      if (!ctx) return;
      ctx.strokeStyle = isEraser ? "#ffffff" : color;
      ctx.lineWidth = isEraser ? brushSize * 2.5 : brushSize;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
    }

    function handlePointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
      if (disabled) return;
      e.preventDefault();
      // 포인터 캡처: 캔버스 밖으로 드래그해도 move/up 이벤트를 계속 받음
      canvasRef.current?.setPointerCapture(e.pointerId);
      drawingRef.current = true;
      const p = toCanvasPoint(e);
      lastPointRef.current = p;
      // 클릭만 해도 점이 찍히도록 아주 짧은 선을 그림
      drawSegment(p, { x: p.x + 0.1, y: p.y + 0.1 });
    }

    function handlePointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
      if (!drawingRef.current || disabled) return;
      e.preventDefault();
      const p = toCanvasPoint(e);
      if (lastPointRef.current) drawSegment(lastPointRef.current, p);
      lastPointRef.current = p;
    }

    function handlePointerUp(e: React.PointerEvent<HTMLCanvasElement>) {
      drawingRef.current = false;
      lastPointRef.current = null;
      canvasRef.current?.releasePointerCapture(e.pointerId);
    }

    return (
      <div className="w-full space-y-3">
        {/* ── 캔버스 (반응형 1:1 비율 유지) ─────────────────────── */}
        <div className="relative w-full aspect-square max-w-[520px] mx-auto">
          <canvas
            ref={canvasRef}
            width={CANVAS_SIZE}
            height={CANVAS_SIZE}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className={`w-full h-full rounded-2xl bg-white shadow-card
              ${disabled ? "opacity-60 cursor-not-allowed" : "cursor-crosshair"}`}
            // touch-action: none → 모바일에서 그리는 동안 스크롤/줌 방지 (필수!)
            style={{ touchAction: "none" }}
          />
          {disabled && (
            <div className="absolute inset-0 flex items-center justify-center rounded-2xl bg-ink-950/40">
              <span className="font-display text-party-mint text-xl bg-ink-900/90 px-4 py-2 rounded-xl">
                제출 완료! ✅
              </span>
            </div>
          )}
        </div>

        {/* ── 도구 모음 ─────────────────────────────────────────── */}
        <div className="card p-3 max-w-[520px] mx-auto flex flex-wrap items-center gap-3 justify-center">
          {/* 색상 팔레트 */}
          <div className="flex gap-1.5" role="group" aria-label="브러시 색상">
            {COLORS.map((c) => (
              <button
                key={c}
                aria-label={`색상 ${c}`}
                onClick={() => {
                  setColor(c);
                  setIsEraser(false);
                }}
                className={`w-7 h-7 rounded-full border-2 transition
                  ${!isEraser && color === c ? "border-party-yellow scale-110" : "border-transparent"}`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>

          <div className="w-px h-6 bg-ink-700 hidden sm:block" />

          {/* 브러시 두께 */}
          <div className="flex items-center gap-1.5" role="group" aria-label="브러시 두께">
            {BRUSH_SIZES.map((s) => (
              <button
                key={s}
                aria-label={`두께 ${s}`}
                onClick={() => setBrushSize(s)}
                className={`w-9 h-9 rounded-xl flex items-center justify-center transition
                  ${brushSize === s ? "bg-ink-700 ring-2 ring-party-yellow" : "bg-ink-800 hover:bg-ink-700"}`}
              >
                <span
                  className="rounded-full bg-slate-200"
                  style={{ width: Math.min(s, 20), height: Math.min(s, 20) }}
                />
              </button>
            ))}
          </div>

          <div className="w-px h-6 bg-ink-700 hidden sm:block" />

          {/* 붓 / 지우개 / 전체 지우기 */}
          <div className="flex gap-1.5">
            <button
              onClick={() => setIsEraser(false)}
              aria-label="붓"
              className={`w-9 h-9 rounded-xl flex items-center justify-center transition
                ${!isEraser ? "bg-party-coral text-ink-950" : "bg-ink-800 hover:bg-ink-700"}`}
            >
              <Paintbrush size={18} />
            </button>
            <button
              onClick={() => setIsEraser(true)}
              aria-label="지우개"
              className={`w-9 h-9 rounded-xl flex items-center justify-center transition
                ${isEraser ? "bg-party-coral text-ink-950" : "bg-ink-800 hover:bg-ink-700"}`}
            >
              <Eraser size={18} />
            </button>
            <button
              onClick={clearAll}
              aria-label="전체 지우기"
              className="w-9 h-9 rounded-xl flex items-center justify-center bg-ink-800 hover:bg-red-500/30 text-red-400 transition"
            >
              <Trash2 size={18} />
            </button>
          </div>
        </div>
      </div>
    );
  }
);

export default DrawingCanvas;
