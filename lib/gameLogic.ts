import type { Player, Submission, SubmissionKind } from "./types";

/** 라운드별 게임 시간 (초) */
export const ROUND_SECONDS = 60;
/** 마감 후 미제출자를 기다려주는 유예 시간 (초) - 이후 방장이 강제로 다음 라운드 진행 */
export const GRACE_SECONDS = 4;

/**
 * 라운드 번호에 따른 행동 종류.
 * round 0  → 제시어(단어) 입력
 * round 홀수 → 그림 그리기
 * round 짝수 → 그림 보고 단어 유추
 */
export function roundKind(roundIndex: number): SubmissionKind {
  return roundIndex % 2 === 0 ? "word" : "drawing";
}

/** seat_index 가 배정된(게임에 참여 중인) 플레이어를 자리 순서대로 정렬 */
export function seatedPlayers(players: Player[]): Player[] {
  return players
    .filter((p) => p.seat_index !== null)
    .sort((a, b) => (a.seat_index! - b.seat_index!));
}

/**
 * 스케치북 회전 규칙 (텔레스트레이션 핵심 로직):
 *   N명이 원형으로 앉아 매 라운드마다 스케치북을 왼쪽으로 넘깁니다.
 *   → round r 에서 플레이어 p(자리 i)가 들고 있는 스케치북의 주인은
 *     자리 (i - r) mod N 의 플레이어입니다.
 *   round 0 에서는 자기 자신의 스케치북에 제시어를 적습니다.
 */
export function bookOwnerFor(
  seated: Player[],
  playerId: string,
  roundIndex: number
): Player | null {
  const n = seated.length;
  if (n === 0) return null;
  const myIdx = seated.findIndex((p) => p.id === playerId);
  if (myIdx === -1) return null;
  const ownerIdx = ((myIdx - roundIndex) % n + n) % n;
  return seated[ownerIdx];
}

/**
 * 특정 스케치북의 "직전 내용"을 찾습니다.
 * 원칙적으로는 round r-1 의 제출물이지만, 중도 퇴장 등으로 해당 라운드가
 * 비어있을 수 있으므로 그 이전 라운드까지 거슬러 올라가 가장 최근 것을 반환합니다.
 * (체인이 끊기지 않도록 하는 예외 처리)
 */
export function latestSubmissionForBook(
  submissions: Submission[],
  bookOwnerId: string,
  beforeRound: number
): Submission | null {
  const candidates = submissions
    .filter((s) => s.book_owner_id === bookOwnerId && s.round_index < beforeRound)
    .sort((a, b) => b.round_index - a.round_index);
  return candidates[0] ?? null;
}

/** 특정 스케치북의 전체 히스토리 (결과 화면용, 라운드 오름차순) */
export function bookHistory(
  submissions: Submission[],
  bookOwnerId: string
): Submission[] {
  return submissions
    .filter((s) => s.book_owner_id === bookOwnerId)
    .sort((a, b) => a.round_index - b.round_index);
}

/** 6자리 방 코드 생성 (혼동되기 쉬운 문자 O/0, I/1 제외) */
export function generateRoomCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

/** 랜덤 제시어 풀 */
export const RANDOM_WORDS: string[] = [
  "라면 먹는 고양이", "우주 비행사", "치킨 파티", "눈사람의 여름휴가",
  "롤러코스터", "해적선 선장", "춤추는 문어", "김밥 옆구리 터짐",
  "번지점프", "좀비 아이돌", "탕후루", "지각한 직장인",
  "냉장고 파먹기", "한강 치맥", "새벽 배송 기사", "고장난 에스컬레이터",
  "셀카 찍는 강아지", "매운 떡볶이 챌린지", "붕어빵 사장님", "만원 지하철",
  "캠핑장 모닥불", "인공지능 로봇", "노래방 열창", "다이어트 실패",
  "슈퍼히어로의 빨래", "귀신의 집", "피아노 치는 곰", "라이딩하는 할머니",
  "무인도 표류", "복권 당첨", "치과 가기 싫은 아이", "비 오는 날 우산 장수",
  "헬스장 첫날", "고백 대작전", "편의점 야식", "스키장 초보",
  "택배 상자 뜯는 순간", "미용실에서 조는 손님", "야구장 파도타기", "졸업식 꽃다발",
  "삼겹살 굽기 달인", "길 잃은 관광객", "물총 싸움", "번개맨",
  "아이스크림 떨어뜨림", "장기자랑", "새해 일출", "요가하는 코끼리",
  "드라큘라의 치과 검진", "인어공주의 수영 강습", "산타의 여름 아르바이트", "외계인 바리스타",
  "마라톤 완주", "단체 줄넘기", "화분에 물 주는 로봇", "떡국 먹는 용",
  "케이크 폭탄", "도서관에서 코골기", "폭우 속 출근길", "고양이 집사 면접",
];

export function pickRandomWord(): string {
  return RANDOM_WORDS[Math.floor(Math.random() * RANDOM_WORDS.length)];
}
