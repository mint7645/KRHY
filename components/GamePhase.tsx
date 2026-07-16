"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, Dices, Send } from "lucide-react";
import DrawingCanvas, { DrawingCanvasHandle } from "./DrawingCanvas";
import GameTimer from "./GameTimer";
import type { Player, Room, Submission } from "@/lib/types";
import {
  ROUND_SECONDS,
  bookOwnerFor,
  latestSubmissionForBook,
  pickRandomWord,
  roundKind,
} from "@/lib/gameLogic";

interface GamePhaseProps {
  room: Room;
  /** seat_index 순으로 정렬된 게임 참가자 */
  seated: Player[];
  submissions: Submission[];
  myId: string;
  /** 제출 처리 (page.tsx 에서 DB insert 담당) */
  onSubmit: (args: {
    roundIndex: number;
    bookOwnerId: string;
    kind: "word" | "drawing";
    content: string;
  }) => Promise<void>;
}

/**
 * 게임 진행 화면 (라운드 루프).
 * - round 0        : 내 스케치북에 제시어 입력 (랜덤 버튼 제공)
 * - round 홀수     : 직전 단어를 보고 60초 동안 그림 그리기
 * - round 짝수     : 직전 그림을 보고 60초 동안 단어 유추
 * - 타이머 만료 시 현재 입력 상태 그대로 자동 제출 (미입력 단어는 "???")
 */
export default function GamePhase({
  room,
  seated,
  submissions,
  myId,
  onSubmit,
}: GamePhaseProps) {
  const round = room.current_round;
  const kind = roundKind(round); // 이번 라운드에 내가 할 행동
  const canvasRef = useRef<DrawingCanvasHandle>(null);
  const [word, setWord] = useState("");
  const [submitting, setSubmitting] = useState(false);

  /** 이번 라운드에 내가 작업할 스케치북의 주인 */
  const bookOwner = useMemo(
    () => bookOwnerFor(seated, myId, round),
    [seated, myId, round]
  );

  /** 이어받을 직전 내용 (round 0 에서는 없음) */
  const prev = useMemo(
    () =>
      bookOwner ? latestSubmissionForBook(submissions, bookOwner.id, round) : null,
    [submissions, bookOwner, round]
  );

  /** 이번 라운드 제출 현황 */
  const roundSubs = useMemo(
    () => submissions.filter((s) => s.round_index === round),
    [submissions, round]
  );
  const iSubmitted = roundSubs.some((s) => s.author_id === myId);
  const activeSeated = seated.filter((p) => p.is_active);

  /** 라운드가 바뀌면 입력 상태 초기화 */
  useEffect(() => {
    setWord("");
    setSubmitting(false);
    canvasRef.current?.clear();
  }, [round]);

  /** 제출 (수동 버튼 / 타이머 자동 공용) */
  const submit = useCallback(
    async (auto = false) => {
      if (iSubmitted || submitting || !bookOwner) return;
      setSubmitting(true);
      try {
        const content =
          kind === "drawing"
            ? canvasRef.current?.getDataURL() ?? ""
            : word.trim() || (auto ? "???" : "");
        if (!content) {
          setSubmitting(false);
          return; // 수동 제출인데 단어가 비어있으면 무시
        }
        await onSubmit({ roundIndex: round, bookOwnerId: bookOwner.id, kind, content });
      } finally {
        setSubmitting(false);
      }
    },
    [iSubmitted, submitting, bookOwner, kind, word, round, onSubmit]
  );

  /** 타이머 만료 → 자동 제출 */
  const handleExpire = useCallback(() => {
    void submit(true);
  }, [submit]);

  const deadline = room.phase_ends_at ? new Date(room.phase_ends_at).getTime() : Date.now();

  /** 라운드별 안내 문구 */
  const instruction =
    round === 0
      ? "당신만의 제시어를 정해 주세요!"
      : kind === "drawing"
      ? "이 단어를 그림으로 표현하세요!"
      : "이 그림은 무엇일까요? 단어로 적어 주세요!";

  return (
    <div className="w-full max-w-2xl mx-auto space-y-4 animate-pop">
      {/* 상단: 라운드 정보 + 타이머 */}
      <div className="card p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="font-display text-party-lilac flex items-center gap-2">
            <BookOpen size={18} />
            {round === 0
              ? "제시어 정하기"
              : `라운드 ${round} / ${room.total_rounds - 1}`}
          </span>
          {bookOwner && (
            <span className="text-sm text-slate-400">
              📖 <b className="text-slate-200">{bookOwner.nickname}</b>의 스케치북
            </span>
          )}
        </div>
        <GameTimer deadline={deadline} durationSec={ROUND_SECONDS} onExpire={handleExpire} />
      </div>

      {/* 안내 + 직전 내용 */}
      <div className="text-center space-y-3">
        <h2 className="font-display text-2xl text-party-yellow">{instruction}</h2>

        {/* 직전 단계가 단어라면 큰 글씨로, 그림이라면 이미지로 표시 */}
        {prev &&
          (prev.kind === "word" ? (
            <div className="card inline-block px-8 py-4">
              <p className="font-display text-3xl text-slate-100">“{prev.content}”</p>
            </div>
          ) : (
            <img
              src={prev.content}
              alt="이전 플레이어의 그림"
              className="w-full max-w-[420px] mx-auto aspect-square rounded-2xl bg-white shadow-card"
              draggable={false}
            />
          ))}
      </div>

      {/* 내 행동 영역 */}
      {kind === "drawing" ? (
        <DrawingCanvas ref={canvasRef} disabled={iSubmitted} />
      ) : (
        <div className="card p-5 max-w-[520px] mx-auto space-y-3">
          <input
            className="input-party text-center font-display text-xl"
            placeholder={round === 0 ? "예: 라면 먹는 고양이" : "그림을 보고 떠오른 단어"}
            maxLength={30}
            value={word}
            disabled={iSubmitted}
            onChange={(e) => setWord(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && submit()}
          />
          {round === 0 && !iSubmitted && (
            <button
              onClick={() => setWord(pickRandomWord())}
              className="btn-secondary w-full flex items-center justify-center gap-2"
            >
              <Dices size={18} /> 랜덤 제시어 뽑기
            </button>
          )}
        </div>
      )}

      {/* 제출 버튼 + 현황 */}
      <div className="max-w-[520px] mx-auto space-y-3">
        <button
          onClick={() => submit()}
          disabled={iSubmitted || submitting || (kind === "word" && !word.trim())}
          className="btn-primary w-full text-lg flex items-center justify-center gap-2"
        >
          <Send size={18} />
          {iSubmitted ? "제출 완료! 친구들을 기다리는 중..." : "제출하기"}
        </button>

        {/* 제출 현황 뱃지 */}
        <div className="flex flex-wrap justify-center gap-2">
          {activeSeated.map((p) => {
            const done = roundSubs.some((s) => s.author_id === p.id);
            return (
              <span
                key={p.id}
                className={`px-3 py-1 rounded-full text-sm transition
                  ${done ? "bg-party-mint/20 text-party-mint" : "bg-ink-800 text-slate-500"}`}
              >
                {p.nickname} {done ? "✓" : "…"}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}
