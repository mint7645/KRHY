/** DB row 타입 정의 (supabase/schema.sql 과 1:1 대응) */

export type RoomStatus = "lobby" | "playing" | "results";
export type SubmissionKind = "word" | "drawing";

export interface Room {
  id: string;
  status: RoomStatus;
  current_round: number; // -1: 대기실, 0: 제시어 입력, 1~: 그림/단어 교대
  total_rounds: number;
  phase_ends_at: string | null;
  reveal_book: number;
  reveal_step: number;
  host_id: string | null;
  created_at: string;
}

export interface Player {
  id: string;
  room_id: string;
  nickname: string;
  seat_index: number | null;
  is_host: boolean;
  is_active: boolean;
  joined_at: string;
}

export interface Submission {
  id: number;
  room_id: string;
  round_index: number;
  book_owner_id: string;
  author_id: string;
  kind: SubmissionKind;
  content: string;
  created_at: string;
}
