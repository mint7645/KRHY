-- =====================================================================
-- Telestrations 웹 버전 - Supabase Database Schema
-- Supabase 대시보드 > SQL Editor 에 붙여넣고 실행하세요.
-- =====================================================================

-- ---------------------------------------------------------------
-- 1. rooms : 게임 방
-- ---------------------------------------------------------------
create table if not exists public.rooms (
  id            text primary key,                  -- 6자리 초대 코드 (예: "K3X9PQ")
  status        text not null default 'lobby'      -- lobby | playing | results
                check (status in ('lobby', 'playing', 'results')),
  current_round int  not null default -1,          -- -1: 대기실, 0: 제시어 입력, 1~: 그림/단어
  total_rounds  int  not null default 0,           -- 게임 시작 시 참가자 수로 고정
  phase_ends_at timestamptz,                       -- 현재 라운드 마감 시각 (타이머 동기화 기준)
  reveal_book   int  not null default 0,           -- 결과 화면: 현재 공개 중인 스케치북 index
  reveal_step   int  not null default 0,           -- 결과 화면: 현재 공개 중인 슬라이드 index
  host_id       uuid,                              -- 방장 player id
  created_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------
-- 2. players : 참가자
-- ---------------------------------------------------------------
create table if not exists public.players (
  id         uuid primary key,                     -- 클라이언트에서 생성한 uuid (sessionStorage에 보관)
  room_id    text not null references public.rooms(id) on delete cascade,
  nickname   text not null,
  seat_index int,                                  -- 게임 시작 시 배정되는 자리 순서 (0..N-1). 대기실에서는 null
  is_host    bool not null default false,
  is_active  bool not null default true,           -- 중도 퇴장 시 false (제출 대기 목록에서 제외)
  joined_at  timestamptz not null default now()
);

create index if not exists players_room_idx on public.players(room_id);

-- ---------------------------------------------------------------
-- 3. rounds : 라운드별 제출 데이터 (단어 텍스트 또는 그림 dataURL)
-- ---------------------------------------------------------------
create table if not exists public.rounds (
  id            bigint generated always as identity primary key,
  room_id       text not null references public.rooms(id) on delete cascade,
  round_index   int  not null,                     -- 0: 최초 제시어, 이후 홀수=그림, 짝수=단어
  book_owner_id uuid not null references public.players(id) on delete cascade,  -- 이 스케치북의 주인
  author_id     uuid not null references public.players(id) on delete cascade,  -- 이 내용을 작성/그린 사람
  kind          text not null check (kind in ('word', 'drawing')),
  content       text not null,                     -- 단어 텍스트 또는 이미지 dataURL(jpeg base64)
  created_at    timestamptz not null default now()
);

create index if not exists rounds_room_idx on public.rounds(room_id, round_index);

-- 같은 라운드에 같은 사람이 중복 제출하는 것을 방지 (타이머 자동 제출 + 수동 제출 경합 대비)
create unique index if not exists rounds_unique_submission
  on public.rounds(room_id, round_index, author_id);

-- ---------------------------------------------------------------
-- 4. Realtime 활성화 (postgres_changes 구독을 위해 필수!)
-- ---------------------------------------------------------------
alter publication supabase_realtime add table public.rooms;
alter publication supabase_realtime add table public.players;
alter publication supabase_realtime add table public.rounds;

-- postgres_changes 의 UPDATE payload 에 전체 row 가 담기도록 설정
alter table public.rooms   replica identity full;
alter table public.players replica identity full;

-- ---------------------------------------------------------------
-- 5. RLS (Row Level Security)
--    파티 게임 특성상 익명(anon) 접근을 허용하는 개방형 정책입니다.
--    ⚠️ 프로덕션에서는 room 참가자 검증 로직을 추가하는 것을 권장합니다.
-- ---------------------------------------------------------------
alter table public.rooms   enable row level security;
alter table public.players enable row level security;
alter table public.rounds  enable row level security;

create policy "anon full access rooms"   on public.rooms   for all using (true) with check (true);
create policy "anon full access players" on public.players for all using (true) with check (true);
create policy "anon full access rounds"  on public.rounds  for all using (true) with check (true);

-- ---------------------------------------------------------------
-- 6. (선택) 24시간 지난 방 자동 정리용 - pg_cron 사용 시
-- ---------------------------------------------------------------
-- select cron.schedule('cleanup-rooms', '0 * * * *',
--   $$delete from public.rooms where created_at < now() - interval '24 hours'$$);
