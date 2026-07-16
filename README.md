# 🎨 그림전화 - 텔레스트레이션 웹 버전

친구들과 실시간으로 즐기는 그림 전달 파티 게임입니다.
단어 → 그림 → 단어 → 그림… 을 거치며 제시어가 어떻게 산으로 가는지 함께 웃어보세요!

- **Frontend**: Next.js 14 (App Router) + Tailwind CSS + Lucide React + HTML5 Canvas
- **Realtime/DB**: Supabase (Postgres + Realtime postgres_changes + Presence)
- **배포**: Vercel 원클릭 배포 가능

---

## 1. Supabase 설정 (5분)

1. [supabase.com](https://supabase.com) 에서 새 프로젝트 생성
2. 좌측 메뉴 **SQL Editor** → `supabase/schema.sql` 파일 내용 전체를 붙여넣고 **Run**
3. **Project Settings > API** 에서 아래 두 값을 복사
   - `Project URL`
   - `anon public` key

## 2. 로컬 실행

```bash
# 의존성 설치
npm install

# 환경 변수 설정
cp .env.local.example .env.local
# .env.local 을 열어 Supabase URL / anon key 입력

# 개발 서버 실행
npm run dev
```

브라우저 여러 개(또는 시크릿 창)를 열어 `http://localhost:3000` 에서 멀티플레이를 테스트할 수 있습니다.

## 3. Vercel 배포

1. GitHub 에 push 후 Vercel 에서 Import
2. Environment Variables 에 `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` 등록
3. Deploy → 생성된 URL 을 친구들에게 공유!

---

## 디렉터리 구조

```
telestrations/
├── app/
│   ├── layout.tsx              # 다크 테마 + 폰트(Jua/Noto Sans KR) 루트 레이아웃
│   ├── globals.css             # Tailwind + 파티 테마 컴포넌트 클래스
│   ├── page.tsx                # 랜딩: 닉네임 입력, 방 생성/코드 참여
│   └── room/[id]/page.tsx      # 핵심: 대기실 + 게임 루프 + 결과 (실시간 동기화 허브)
├── components/
│   ├── DrawingCanvas.tsx       # 그림판 (마우스/터치, 8색, 두께, 지우개, 전체 지우기)
│   ├── GameTimer.tsx           # 서버 마감시각 기준 60초 타이머 + 프로그레스 바
│   ├── Lobby.tsx               # 대기실 (Presence 참가자 목록, 초대 링크, 시작 버튼)
│   ├── GamePhase.tsx           # 라운드 화면 (제시어/그리기/유추 + 제출 현황)
│   └── ResultsView.tsx         # 결과 슬라이드쇼 (방장 동기 컨트롤 / 혼자 보기)
├── lib/
│   ├── supabaseClient.ts       # Supabase 클라이언트 싱글톤
│   ├── gameLogic.ts            # 스케치북 회전 수학, 라운드 규칙, 랜덤 제시어
│   └── types.ts                # DB row 타입
└── supabase/
    └── schema.sql              # rooms / players / rounds DDL + Realtime + RLS
```

## 게임 규칙 & 동기화 설계 요약

| 항목 | 구현 |
|---|---|
| 스케치북 회전 | round `r`에서 자리 `i` 플레이어는 자리 `(i - r) mod N`의 스케치북을 담당 |
| 라운드 종류 | round 0 = 제시어, 홀수 = 그림, 짝수 = 단어 유추 |
| 총 라운드 | 참가자 수 `N` (내 스케치북이 나에게 돌아오기 직전까지) |
| 타이머 | `rooms.phase_ends_at`(서버 시각) 기준 → 모든 클라이언트 동일 |
| 라운드 전환 | 방장 클라이언트가 "전원 제출" 또는 "마감+4초 유예" 시 조건부 UPDATE (중복 전환 방지) |
| 중도 퇴장 | Presence 이탈 감지 → `is_active=false` → 대기 목록 제외, 체인은 이전 제출물로 폴백 |
| 방장 퇴장 | 가장 먼저 입장한 온라인 플레이어가 5초 후 자동 승계 |
| 새로고침 | `sessionStorage`의 playerId 로 같은 플레이어로 복귀 |

## 프로덕션에서 개선하면 좋은 것들

- 그림을 dataURL(text) 대신 **Supabase Storage** 에 업로드하고 URL만 저장 (payload 경량화)
- RLS 정책을 방 참가자 검증 기반으로 강화
- `pg_cron` 으로 오래된 방 자동 삭제 (schema.sql 하단 주석 참고)
