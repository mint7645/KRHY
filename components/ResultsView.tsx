"use client";

import { useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Home,
  PartyPopper,
  UsersRound,
} from "lucide-react";
import Link from "next/link";
import type { Player, Room, Submission } from "@/lib/types";
import { bookHistory } from "@/lib/gameLogic";

interface ResultsViewProps {
  room: Room;
  seated: Player[];
  submissions: Submission[];
  isHost: boolean;
  /** 방장이 공개 위치를 바꿀 때 rooms.reveal_book / reveal_step 업데이트 */
  onReveal: (book: number, step: number) => void;
}

/**
 * 결과 공개 화면.
 * - 기본은 "함께 보기" 모드: 방장이 넘기는 슬라이드가 모두에게 실시간 동기화됨
 *   (rooms.reveal_book / reveal_step 을 postgres_changes 로 구독)
 * - "혼자 보기" 모드로 전환하면 각자 자유롭게 넘겨볼 수 있음
 */
export default function ResultsView({
  room,
  seated,
  submissions,
  isHost,
  onReveal,
}: ResultsViewProps) {
  const [soloMode, setSoloMode] = useState(false);
  const [soloBook, setSoloBook] = useState(0);
  const [soloStep, setSoloStep] = useState(0);

  // 현재 보고 있는 위치 (함께 보기 = 방 상태, 혼자 보기 = 로컬 상태)
  const bookIdx = soloMode ? soloBook : room.reveal_book;
  const stepIdx = soloMode ? soloStep : room.reveal_step;

  const owner = seated[Math.min(bookIdx, seated.length - 1)];
  const history = useMemo(
    () => (owner ? bookHistory(submissions, owner.id) : []),
    [submissions, owner]
  );

  // step 은 "몇 번째 슬라이드까지 공개했는가" — 공개된 항목을 누적해서 보여줌
  const visible = history.slice(0, Math.min(stepIdx + 1, history.length));
  const isLastStep = stepIdx >= history.length - 1;
  const isLastBook = bookIdx >= seated.length - 1;
  const canControl = isHost || soloMode;

  function go(delta: 1 | -1) {
    let b = bookIdx;
    let s = stepIdx + delta;
    // 스텝이 스케치북 범위를 벗어나면 이전/다음 스케치북으로 이동
    if (s >= history.length) {
      if (isLastBook) return;
      b += 1;
      s = 0;
    } else if (s < 0) {
      if (b === 0) return;
      b -= 1;
      const prevOwner = seated[b];
      s = bookHistory(submissions, prevOwner.id).length - 1;
    }
    if (soloMode) {
      setSoloBook(b);
      setSoloStep(s);
    } else {
      onReveal(b, s); // DB 업데이트 → 모든 클라이언트에 브로드캐스트
    }
  }

  const authorName = (id: string) =>
    seated.find((p) => p.id === id)?.nickname ?? "탈주한 친구";

  if (!owner) return null;

  return (
    <div className="w-full max-w-2xl mx-auto space-y-5 animate-pop pb-24">
      {/* 헤더 */}
      <div className="text-center">
        <h2 className="font-display text-3xl text-party-yellow flex items-center justify-center gap-2">
          <PartyPopper /> 결과 발표!
        </h2>
        <p className="text-slate-400 mt-1">
          스케치북 {bookIdx + 1} / {seated.length} ·{" "}
          <b className="text-party-lilac">{owner.nickname}</b>의 이야기
        </p>
      </div>

      {/* 보기 모드 전환 */}
      <div className="flex justify-center">
        <button
          onClick={() => {
            // 혼자 보기 진입 시 현재 위치에서 시작
            setSoloBook(bookIdx);
            setSoloStep(stepIdx);
            setSoloMode(!soloMode);
          }}
          className="btn-secondary text-sm flex items-center gap-2"
        >
          {soloMode ? <UsersRound size={16} /> : <Eye size={16} />}
          {soloMode ? "함께 보기로 돌아가기" : "혼자 자유롭게 보기"}
        </button>
      </div>

      {/* 슬라이드 (누적 공개) */}
      <div className="space-y-4">
        {visible.map((s, i) => (
          <div
            key={s.id}
            className={`card p-4 ${i === visible.length - 1 ? "animate-pop ring-2 ring-party-yellow/60" : ""}`}
            style={{ transform: `rotate(${i % 2 === 0 ? -0.6 : 0.6}deg)` }}
          >
            <p className="text-sm text-slate-500 mb-2">
              {s.round_index === 0
                ? `✏️ ${authorName(s.author_id)}의 제시어`
                : s.kind === "drawing"
                ? `🎨 ${authorName(s.author_id)}의 그림`
                : `💬 ${authorName(s.author_id)}의 추측`}
            </p>
            {s.kind === "word" ? (
              <p className="font-display text-2xl text-center py-3">“{s.content}”</p>
            ) : (
              <img
                src={s.content}
                alt={`${authorName(s.author_id)}의 그림`}
                className="w-full max-w-[420px] mx-auto aspect-square rounded-xl bg-white"
                draggable={false}
              />
            )}
          </div>
        ))}
      </div>

      {/* 컨트롤 바 (하단 고정) */}
      <div className="fixed bottom-0 inset-x-0 bg-ink-950/90 backdrop-blur border-t border-ink-800 p-3">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-3">
          {canControl ? (
            <>
              <button
                onClick={() => go(-1)}
                disabled={bookIdx === 0 && stepIdx === 0}
                className="btn-secondary flex items-center gap-1"
              >
                <ChevronLeft size={18} /> 이전
              </button>
              {isLastStep && isLastBook ? (
                <Link href="/" className="btn-primary flex items-center gap-2">
                  <Home size={18} /> 새 게임 하러 가기
                </Link>
              ) : (
                <button onClick={() => go(1)} className="btn-primary flex items-center gap-1">
                  {isLastStep ? "다음 스케치북" : "다음 장면"} <ChevronRight size={18} />
                </button>
              )}
            </>
          ) : (
            <p className="w-full text-center text-slate-400 animate-pulse">
              방장이 다음 장면을 넘기는 중... 👀
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
