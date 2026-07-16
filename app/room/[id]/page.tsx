"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Loader2, LogIn, Pencil } from "lucide-react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabaseClient";
import type { Player, Room, Submission } from "@/lib/types";
import {
  GRACE_SECONDS,
  ROUND_SECONDS,
  seatedPlayers,
} from "@/lib/gameLogic";
import Lobby from "@/components/Lobby";
import GamePhase from "@/components/GamePhase";
import ResultsView from "@/components/ResultsView";

/**
 * /room/[id] - 대기실 + 게임 진행 + 결과까지 담당하는 핵심 페이지.
 *
 * ── 실시간 동기화 전략 ─────────────────────────────────────────────
 *  DB(rooms/players/rounds)를 단일 진실 공급원(source of truth)으로 두고,
 *  Supabase Realtime postgres_changes 로 변경을 구독합니다.
 *   - rooms UPDATE  → 라운드 전환 / 결과 화면 슬라이드 동기화
 *   - players 변경  → 참가자 목록 / 방장 위임 / 중도 퇴장 반영
 *   - rounds INSERT → 제출 현황 실시간 반영
 *  접속 여부(온라인 상태)는 Presence 채널로 추적합니다.
 *
 * ── 방장(host)의 역할 ─────────────────────────────────────────────
 *  라운드 전환 같은 "심판" 로직은 방장 클라이언트가 수행합니다.
 *   - 전원 제출 완료 시 즉시 다음 라운드로 전환
 *   - 타이머 마감 + 유예시간(GRACE_SECONDS) 초과 시 강제 전환
 *   - Presence 기준으로 이탈한 플레이어 is_active=false 처리
 *  방장이 나가면 가장 먼저 입장한 온라인 플레이어가 방장을 승계합니다.
 */
export default function RoomPage() {
  const params = useParams<{ id: string }>();
  const roomId = (params.id ?? "").toUpperCase();

  // ── 상태 ─────────────────────────────────────────────────────────
  const [room, setRoom] = useState<Room | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [onlineIds, setOnlineIds] = useState<Set<string>>(new Set());
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [phase, setPhase] = useState<"loading" | "join" | "ready" | "notfound">("loading");
  const [joinName, setJoinName] = useState("");
  const [joining, setJoining] = useState(false);
  const [starting, setStarting] = useState(false);

  const channelRef = useRef<RealtimeChannel | null>(null);
  const advancingRef = useRef(false); // 라운드 전환 중복 호출 방지

  const me = useMemo(
    () => players.find((p) => p.id === playerId) ?? null,
    [players, playerId]
  );
  const isHost = !!me?.is_host;
  const seated = useMemo(() => seatedPlayers(players), [players]);

  // ── 데이터 로딩 ───────────────────────────────────────────────────
  const fetchAll = useCallback(async () => {
    const [roomRes, playersRes, roundsRes] = await Promise.all([
      supabase.from("rooms").select("*").eq("id", roomId).maybeSingle(),
      supabase.from("players").select("*").eq("room_id", roomId).order("joined_at"),
      supabase.from("rounds").select("*").eq("room_id", roomId).order("round_index"),
    ]);
    if (!roomRes.data) {
      setPhase("notfound");
      return;
    }
    setRoom(roomRes.data as Room);
    setPlayers((playersRes.data as Player[]) ?? []);
    setSubmissions((roundsRes.data as Submission[]) ?? []);
  }, [roomId]);

  /** 최초 진입: 내 playerId 복구 → 방 데이터 로딩 → 참가 여부 판단 */
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const stored = sessionStorage.getItem(`ts-player-${roomId}`);
      const [roomRes, playersRes, roundsRes] = await Promise.all([
        supabase.from("rooms").select("*").eq("id", roomId).maybeSingle(),
        supabase.from("players").select("*").eq("room_id", roomId).order("joined_at"),
        supabase.from("rounds").select("*").eq("room_id", roomId).order("round_index"),
      ]);
      if (cancelled) return;
      if (!roomRes.data) {
        setPhase("notfound");
        return;
      }
      setRoom(roomRes.data as Room);
      const list = (playersRes.data as Player[]) ?? [];
      setPlayers(list);
      setSubmissions((roundsRes.data as Submission[]) ?? []);

      // 저장된 playerId 가 이 방의 실제 플레이어면 그대로 복귀 (새로고침 대응)
      if (stored && list.some((p) => p.id === stored)) {
        setPlayerId(stored);
        setPhase("ready");
      } else {
        // 처음 온 사람 → 입장 게이트 (랜딩에서 입력한 닉네임 미리 채움)
        setJoinName(sessionStorage.getItem("ts-nickname") ?? "");
        setPhase("join");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [roomId]);

  /** 입장 게이트에서 참가하기 */
  async function handleJoin() {
    const name = joinName.trim();
    if (!name || !room) return;
    if (room.status !== "lobby") return; // 진행 중인 방은 신규 입장 불가 (버튼에서 이미 막음)
    setJoining(true);
    try {
      const id = crypto.randomUUID();
      const { error } = await supabase.from("players").insert({
        id,
        room_id: roomId,
        nickname: name,
        is_host: false,
      });
      if (error) throw error;
      sessionStorage.setItem(`ts-player-${roomId}`, id);
      setPlayerId(id);
      setPhase("ready");
      await fetchAll();
    } catch (e) {
      console.error(e);
      alert("입장에 실패했어요. 다시 시도해 주세요.");
    } finally {
      setJoining(false);
    }
  }

  // ── Realtime 구독 (참가 확정 후) ──────────────────────────────────
  useEffect(() => {
    if (phase !== "ready" || !playerId) return;

    const channel = supabase.channel(`room-${roomId}`, {
      config: { presence: { key: playerId } },
    });

    channel
      // 방 상태 변경: 라운드 전환, 결과 슬라이드, 방장 변경 등
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "rooms", filter: `id=eq.${roomId}` },
        (payload) => setRoom(payload.new as Room)
      )
      // 참가자 변동 (입장/퇴장/자리배정/방장 위임) → 목록 재조회
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "players", filter: `room_id=eq.${roomId}` },
        async () => {
          const { data } = await supabase
            .from("players")
            .select("*")
            .eq("room_id", roomId)
            .order("joined_at");
          if (data) setPlayers(data as Player[]);
        }
      )
      // 제출 발생 → 로컬 목록에 추가 (payload 에 전체 row 가 담겨 옴)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "rounds", filter: `room_id=eq.${roomId}` },
        (payload) => {
          const sub = payload.new as Submission;
          setSubmissions((prev) =>
            prev.some((s) => s.id === sub.id) ? prev : [...prev, sub]
          );
        }
      )
      // Presence: 현재 접속 중인 플레이어 집합
      .on("presence", { event: "sync" }, () => {
        const state = channel.presenceState();
        setOnlineIds(new Set(Object.keys(state)));
      })
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          await channel.track({ online_at: new Date().toISOString() });
          // 구독 직전에 놓친 변경이 있을 수 있으므로 한 번 재동기화
          await fetchAll();
        }
      });

    channelRef.current = channel;
    return () => {
      supabase.removeChannel(channel);
      channelRef.current = null;
    };
  }, [phase, playerId, roomId, fetchAll]);

  /** 탭 복귀 시 재동기화 (모바일에서 백그라운드 전환 대비) */
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible" && phase === "ready") void fetchAll();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [phase, fetchAll]);

  // ── 방장 전용 로직 ────────────────────────────────────────────────

  /** 게임 시작: 온라인 참가자에게 자리 배정 + 방 상태 전환 */
  async function startGame() {
    if (!isHost || !room) return;
    const lobbyPlayers = players
      .filter((p) => onlineIds.has(p.id))
      .sort((a, b) => a.joined_at.localeCompare(b.joined_at));
    if (lobbyPlayers.length < 3) return;
    setStarting(true);
    try {
      // 1) 자리 배정 (스케치북 회전 순서 = seat_index 순서)
      await Promise.all(
        lobbyPlayers.map((p, i) =>
          supabase
            .from("players")
            .update({ seat_index: i, is_active: true })
            .eq("id", p.id)
        )
      );
      // 2) 방 상태 전환 → 모든 클라이언트가 rooms UPDATE 이벤트로 게임 화면 진입
      const { error } = await supabase
        .from("rooms")
        .update({
          status: "playing",
          current_round: 0,
          total_rounds: lobbyPlayers.length,
          phase_ends_at: new Date(Date.now() + ROUND_SECONDS * 1000).toISOString(),
        })
        .eq("id", roomId);
      if (error) throw error;
    } catch (e) {
      console.error(e);
      alert("게임 시작에 실패했어요. 다시 시도해 주세요.");
    } finally {
      setStarting(false);
    }
  }

  /** 다음 라운드로 전환 (조건부 UPDATE 로 이중 전환 방지) */
  const advanceRound = useCallback(async () => {
    if (!room || advancingRef.current) return;
    advancingRef.current = true;
    try {
      const next = room.current_round + 1;
      if (next >= room.total_rounds) {
        // 게임 종료 → 결과 화면
        await supabase
          .from("rooms")
          .update({ status: "results", reveal_book: 0, reveal_step: 0 })
          .eq("id", roomId)
          .eq("current_round", room.current_round)
          .eq("status", "playing");
      } else {
        await supabase
          .from("rooms")
          .update({
            current_round: next,
            // 이미지 로딩 여유분 1.5초 추가
            phase_ends_at: new Date(Date.now() + ROUND_SECONDS * 1000 + 1500).toISOString(),
          })
          .eq("id", roomId)
          .eq("current_round", room.current_round); // 이미 전환됐으면 no-op
      }
    } finally {
      advancingRef.current = false;
    }
  }, [room, roomId]);

  /**
   * 방장: 라운드 전환 감시
   *  - 활성 플레이어 전원이 제출하면 즉시 전환
   *  - 마감 + 유예시간이 지나면 미제출자가 있어도 강제 전환 (게임 멈춤 방지)
   */
  useEffect(() => {
    if (!isHost || !room || room.status !== "playing") return;

    const check = () => {
      const active = seated.filter((p) => p.is_active);
      if (active.length === 0) return;
      const roundSubs = submissions.filter((s) => s.round_index === room.current_round);
      const allSubmitted = active.every((p) =>
        roundSubs.some((s) => s.author_id === p.id)
      );
      const deadline = room.phase_ends_at ? new Date(room.phase_ends_at).getTime() : Infinity;
      const graceOver = Date.now() > deadline + GRACE_SECONDS * 1000;
      if (allSubmitted || graceOver) void advanceRound();
    };

    check();
    const t = setInterval(check, 1000);
    return () => clearInterval(t);
  }, [isHost, room, seated, submissions, advanceRound]);

  /**
   * 방장: 중도 퇴장 처리
   *  게임 중 Presence 에서 사라진 플레이어를 is_active=false 로 표시.
   *  → 제출 대기 목록에서 제외되어 게임이 멈추지 않음.
   *  다시 접속하면 is_active=true 로 복구 (새로고침도 자연스럽게 처리됨).
   */
  useEffect(() => {
    if (!isHost || !room || room.status !== "playing") return;
    const t = setTimeout(() => {
      for (const p of seated) {
        const shouldBeActive = onlineIds.has(p.id);
        if (p.is_active !== shouldBeActive) {
          void supabase.from("players").update({ is_active: shouldBeActive }).eq("id", p.id);
        }
      }
    }, 3000); // 새로고침 중 잠깐 끊기는 경우를 위한 3초 디바운스
    return () => clearTimeout(t);
  }, [isHost, room, seated, onlineIds]);

  /**
   * 방장 승계: 현재 방장이 오프라인이면, 가장 먼저 입장한 온라인 플레이어가
   * 스스로 방장을 승계합니다. (모든 클라이언트가 같은 규칙으로 판단 → 동일 결과)
   */
  useEffect(() => {
    if (!room || !playerId || onlineIds.size === 0) return;
    const currentHost = players.find((p) => p.is_host);
    if (currentHost && onlineIds.has(currentHost.id)) return; // 방장 정상 접속 중

    const onlineSorted = players
      .filter((p) => onlineIds.has(p.id))
      .sort((a, b) => a.joined_at.localeCompare(b.joined_at));
    if (onlineSorted[0]?.id !== playerId) return; // 승계 대상이 내가 아님

    const t = setTimeout(async () => {
      // 5초 후에도 방장이 안 돌아오면 승계 확정
      if (currentHost) {
        await supabase.from("players").update({ is_host: false }).eq("id", currentHost.id);
      }
      await supabase.from("players").update({ is_host: true }).eq("id", playerId);
      await supabase.from("rooms").update({ host_id: playerId }).eq("id", roomId);
    }, 5000);
    return () => clearTimeout(t);
  }, [room, players, onlineIds, playerId, roomId]);

  // ── 제출 / 결과 컨트롤 ────────────────────────────────────────────

  /** GamePhase 에서 호출: 제출물 DB 저장 (unique index 로 중복 제출 자동 무시) */
  const handleSubmit = useCallback(
    async (args: {
      roundIndex: number;
      bookOwnerId: string;
      kind: "word" | "drawing";
      content: string;
    }) => {
      if (!playerId) return;
      const { error } = await supabase.from("rounds").insert({
        room_id: roomId,
        round_index: args.roundIndex,
        book_owner_id: args.bookOwnerId,
        author_id: playerId,
        kind: args.kind,
        content: args.content,
      });
      // 23505 = unique violation → 타이머 자동제출과 수동제출이 겹친 경우이므로 무시
      if (error && error.code !== "23505") {
        console.error(error);
        alert("제출에 실패했어요. 네트워크를 확인해 주세요.");
      }
    },
    [playerId, roomId]
  );

  /** 결과 화면: 방장이 슬라이드 넘기기 */
  const handleReveal = useCallback(
    (book: number, step: number) => {
      void supabase
        .from("rooms")
        .update({ reveal_book: book, reveal_step: step })
        .eq("id", roomId);
    },
    [roomId]
  );

  // ── 렌더링 ────────────────────────────────────────────────────────

  if (phase === "loading") {
    return (
      <Center>
        <Loader2 className="animate-spin text-party-yellow" size={40} />
      </Center>
    );
  }

  if (phase === "notfound") {
    return (
      <Center>
        <div className="card p-8 text-center space-y-4">
          <p className="font-display text-2xl">방을 찾을 수 없어요 😢</p>
          <Link href="/" className="btn-primary inline-block">홈으로 돌아가기</Link>
        </div>
      </Center>
    );
  }

  // 입장 게이트 (초대 링크로 처음 들어온 사람)
  if (phase === "join") {
    const inProgress = room && room.status !== "lobby";
    return (
      <Center>
        <div className="card w-full max-w-sm p-8 space-y-5 animate-pop">
          <div className="text-center">
            <Pencil className="mx-auto text-party-coral mb-2 animate-wiggle" size={32} />
            <h1 className="font-display text-2xl text-party-yellow">
              {roomId} 방에 참여하기
            </h1>
          </div>
          {inProgress ? (
            <div className="text-center space-y-4">
              <p className="text-slate-400">
                이미 게임이 진행 중인 방이에요.
                <br />게임이 끝난 뒤 다시 시도해 주세요!
              </p>
              <Link href="/" className="btn-secondary inline-block">홈으로</Link>
            </div>
          ) : (
            <>
              <input
                className="input-party"
                placeholder="닉네임 (1~12자)"
                maxLength={12}
                value={joinName}
                onChange={(e) => setJoinName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleJoin()}
              />
              <button
                onClick={handleJoin}
                disabled={!joinName.trim() || joining}
                className="btn-primary w-full flex items-center justify-center gap-2"
              >
                {joining ? <Loader2 className="animate-spin" size={18} /> : <LogIn size={18} />}
                입장하기
              </button>
            </>
          )}
        </div>
      </Center>
    );
  }

  if (!room || !playerId) return null;

  return (
    <main className="min-h-dvh p-4 md:p-8 flex flex-col items-center">
      {room.status === "lobby" && (
        <Lobby
          room={room}
          players={players}
          onlineIds={onlineIds}
          myId={playerId}
          isHost={isHost}
          onStart={startGame}
          starting={starting}
        />
      )}

      {room.status === "playing" && (
        <GamePhase
          room={room}
          seated={seated}
          submissions={submissions}
          myId={playerId}
          onSubmit={handleSubmit}
        />
      )}

      {room.status === "results" && (
        <ResultsView
          room={room}
          seated={seated}
          submissions={submissions}
          isHost={isHost}
          onReveal={handleReveal}
        />
      )}
    </main>
  );
}

/** 화면 중앙 정렬 래퍼 */
function Center({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-dvh flex items-center justify-center p-6">{children}</main>
  );
}
