"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Users, Sparkles, ArrowRight, Loader2 } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { generateRoomCode } from "@/lib/gameLogic";

/**
 * 메인 랜딩 페이지
 * - 닉네임 입력 후 "새 게임 만들기" 또는 초대 코드로 참여
 * - 방/플레이어 생성 후 sessionStorage 에 내 playerId 를 기억시키고 방으로 이동
 *   (새로고침해도 같은 플레이어로 복귀 가능)
 */
export default function Home() {
  const router = useRouter();
  const [nickname, setNickname] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [loading, setLoading] = useState<"create" | "join" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const validName = nickname.trim().length >= 1 && nickname.trim().length <= 12;

  /** 방 생성: rooms row + 방장 player row 를 만들고 이동 */
  async function handleCreate() {
    if (!validName) return setError("닉네임을 1~12자로 입력해 주세요.");
    setLoading("create");
    setError(null);
    try {
      const roomId = generateRoomCode();
      const playerId = crypto.randomUUID();

      const { error: roomErr } = await supabase
        .from("rooms")
        .insert({ id: roomId, status: "lobby", host_id: playerId });
      if (roomErr) throw roomErr;

      const { error: playerErr } = await supabase.from("players").insert({
        id: playerId,
        room_id: roomId,
        nickname: nickname.trim(),
        is_host: true,
      });
      if (playerErr) throw playerErr;

      // 방별로 내 playerId 저장 → room 페이지에서 본인 식별
      sessionStorage.setItem(`ts-player-${roomId}`, playerId);
      router.push(`/room/${roomId}`);
    } catch (e) {
      console.error(e);
      setError("방 생성에 실패했어요. Supabase 설정을 확인해 주세요.");
      setLoading(null);
    }
  }

  /** 코드로 참여: 방 존재 여부만 확인하고 이동 (입장 처리는 room 페이지에서) */
  async function handleJoin() {
    if (!validName) return setError("닉네임을 1~12자로 입력해 주세요.");
    const code = joinCode.trim().toUpperCase();
    if (code.length !== 6) return setError("6자리 초대 코드를 입력해 주세요.");
    setLoading("join");
    setError(null);
    try {
      const { data, error: err } = await supabase
        .from("rooms")
        .select("id, status")
        .eq("id", code)
        .maybeSingle();
      if (err) throw err;
      if (!data) {
        setError("존재하지 않는 방이에요. 코드를 다시 확인해 주세요.");
        setLoading(null);
        return;
      }
      // room 페이지의 입장 게이트에서 닉네임을 재사용할 수 있게 저장
      sessionStorage.setItem("ts-nickname", nickname.trim());
      router.push(`/room/${code}`);
    } catch (e) {
      console.error(e);
      setError("방 확인에 실패했어요. 잠시 후 다시 시도해 주세요.");
      setLoading(null);
    }
  }

  return (
    <main className="min-h-dvh flex flex-col items-center justify-center p-6">
      {/* 로고 & 타이틀 */}
      <div className="text-center mb-10 animate-pop">
        <div className="inline-flex items-center gap-3 mb-3">
          <span className="p-3 rounded-2xl bg-party-coral/20 text-party-coral animate-wiggle">
            <Pencil size={32} />
          </span>
          <h1 className="font-display text-5xl md:text-6xl text-party-yellow drop-shadow">
            그림전화
          </h1>
        </div>
        <p className="text-slate-400">
          단어가 그림이 되고, 그림이 엉뚱한 단어가 되는 실시간 파티 게임 🎨
        </p>
      </div>

      <div className="card w-full max-w-md p-6 md:p-8 space-y-6">
        {/* 닉네임 */}
        <div>
          <label htmlFor="nickname" className="font-display text-party-lilac block mb-2">
            닉네임
          </label>
          <input
            id="nickname"
            className="input-party"
            placeholder="예: 그림천재"
            maxLength={12}
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
          />
        </div>

        {/* 새 게임 만들기 */}
        <button
          onClick={handleCreate}
          disabled={loading !== null}
          className="btn-primary w-full flex items-center justify-center gap-2 text-lg"
        >
          {loading === "create" ? (
            <Loader2 className="animate-spin" size={20} />
          ) : (
            <Sparkles size={20} />
          )}
          새 게임 만들기
        </button>

        {/* 구분선 */}
        <div className="flex items-center gap-3 text-slate-500 text-sm">
          <div className="h-px flex-1 bg-ink-700" />
          또는 초대 코드로 참여
          <div className="h-px flex-1 bg-ink-700" />
        </div>

        {/* 코드로 참여 */}
        <div className="flex gap-2">
          <input
            className="input-party uppercase tracking-widest font-display"
            placeholder="ABC123"
            maxLength={6}
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
            onKeyDown={(e) => e.key === "Enter" && handleJoin()}
          />
          <button
            onClick={handleJoin}
            disabled={loading !== null}
            className="btn-secondary flex items-center gap-1 shrink-0"
          >
            {loading === "join" ? (
              <Loader2 className="animate-spin" size={18} />
            ) : (
              <ArrowRight size={18} />
            )}
            입장
          </button>
        </div>

        {error && (
          <p className="text-party-coral text-sm text-center animate-pop">{error}</p>
        )}
      </div>

      <p className="mt-8 text-slate-500 text-sm flex items-center gap-2">
        <Users size={16} /> 3명 이상 모이면 시작할 수 있어요
      </p>
    </main>
  );
}
