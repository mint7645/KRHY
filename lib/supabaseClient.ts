import { createClient } from "@supabase/supabase-js";

/**
 * Supabase 클라이언트 싱글톤.
 * .env.local 에 아래 두 값이 반드시 설정되어 있어야 합니다.
 *   NEXT_PUBLIC_SUPABASE_URL
 *   NEXT_PUBLIC_SUPABASE_ANON_KEY
 */
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  realtime: {
    params: {
      // 그림 dataURL 브로드캐스트 등으로 이벤트가 몰릴 수 있어 여유있게 설정
      eventsPerSecond: 20,
    },
  },
});
