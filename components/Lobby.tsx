"use client";

import { useState } from "react";
import { Check, Copy, Crown, Play, Users, Wifi, WifiOff } from "lucide-react";
import type { Player, Room } from "@/lib/types";

interface LobbyProps {
  room: Room;
  players: Player[];
  /** Supabase Presence 로 현재 접속 중인 playerId 집합 */
  onlineIds: Set<string>;
  myId: string;
  isHost: boolean;
  /** 방장이 게임 시작 버튼을 눌렀을 때 */
  onStart: () => void;
  starting: boolean;
}

const MIN_PLAYERS = 3;

/**
 * 대기실 화면.
 * - 초대 링크 복사
 * - Presence 기반 실시간 참가자 목록 (온라인/오프라인 표시)
 * - 방장에게만 게임 시작 버튼 노출, 온라인 인원 3명 이상일 때 활성화
 */
export default function Lobby({
  room,
  players,
  onlineIds,
  myId,
  isHost,
  onStart,
  starting,
}: LobbyProps) {
  const [copied, setCopied] = useState(false);
  const onlineCount = players.filter((p) => onlineIds.has(p.id)).length;
  const canStart = onlineCount >= MIN_PLAYERS;

  async function copyInvite() {
    const url = `${window.location.origin}/room/${room.id}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // 클립보드 API를 지원하지 않는 환경(http 등) 폴백
      prompt("아래 링크를 복사해서 친구에게 보내세요!", url);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="w-full max-w-lg mx-auto space-y-6 animate-pop">
      {/* 초대 코드 카드 */}
      <div className="card p-6 text-center">
        <p className="text-slate-400 text-sm mb-1">친구에게 코드를 알려주세요</p>
        <p className="font-display text-5xl tracking-[0.3em] text-party-yellow mb-4 pl-[0.3em]">
          {room.id}
        </p>
        <button onClick={copyInvite} className="btn-secondary inline-flex items-center gap-2">
          {copied ? <Check size={18} className="text-party-mint" /> : <Copy size={18} />}
          {copied ? "복사 완료!" : "초대 링크 복사"}
        </button>
      </div>

      {/* 참가자 목록 */}
      <div className="card p-6">
        <h2 className="font-display text-lg text-party-lilac flex items-center gap-2 mb-4">
          <Users size={20} />
          참가자 {onlineCount}명
          <span className="text-slate-500 text-sm font-body">(최소 {MIN_PLAYERS}명)</span>
        </h2>
        <ul className="space-y-2">
          {players.map((p) => {
            const online = onlineIds.has(p.id);
            return (
              <li
                key={p.id}
                className={`flex items-center gap-3 rounded-2xl px-4 py-3 bg-ink-800
                  ${online ? "" : "opacity-40"}`}
              >
                {/* 아바타: 닉네임 첫 글자 */}
                <span className="w-9 h-9 rounded-full bg-party-coral/25 text-party-coral font-display flex items-center justify-center">
                  {p.nickname.slice(0, 1)}
                </span>
                <span className="flex-1 truncate">
                  {p.nickname}
                  {p.id === myId && <span className="text-slate-500 text-sm"> (나)</span>}
                </span>
                {p.is_host && (
                  <span title="방장">
                    <Crown size={18} className="text-party-yellow" />
                  </span>
                )}
                {online ? (
                  <Wifi size={16} className="text-party-mint" />
                ) : (
                  <WifiOff size={16} className="text-slate-500" />
                )}
              </li>
            );
          })}
        </ul>
      </div>

      {/* 시작 버튼 (방장 전용) */}
      {isHost ? (
        <div className="text-center space-y-2">
          <button
            onClick={onStart}
            disabled={!canStart || starting}
            className="btn-primary text-xl w-full flex items-center justify-center gap-2"
          >
            <Play size={22} />
            {starting ? "시작하는 중..." : "게임 시작!"}
          </button>
          {!canStart && (
            <p className="text-slate-500 text-sm">
              {MIN_PLAYERS - onlineCount}명이 더 필요해요
            </p>
          )}
        </div>
      ) : (
        <p className="text-center text-slate-400 animate-pulse">
          방장이 게임을 시작하기를 기다리는 중...
        </p>
      )}
    </div>
  );
}
