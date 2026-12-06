// 소셜 로그인 자리 (Phase 9). 2026-12-05 메인 기본값: 지금은 메일+비밀번호로 시작하고,
// 사용자가 카카오·네이버·구글 개발자 등록을 하면 켠다. 키 짝(아이디 + 비밀)이 둘 다 있을 때만 목록에 나온다.
// 실제 연결(OAuth 흐름)은 등록 뒤 만든다. 연결 기록은 DB UserAccount 표.

export const SOCIAL_PROVIDERS = [
  {
    id: "kakao",
    label: "카카오",
    env: ["KAKAO_CLIENT_ID", "KAKAO_CLIENT_SECRET"],
  },
  {
    id: "naver",
    label: "네이버",
    env: ["NAVER_CLIENT_ID", "NAVER_CLIENT_SECRET"],
  },
  {
    id: "google",
    label: "구글",
    env: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"],
  },
] as const;

export type SocialProvider = (typeof SOCIAL_PROVIDERS)[number]["id"];

/** 켜진 소셜 로그인 (지금은 빈 목록 → 화면은 소셜 버튼을 그리지 않는다) */
export function enabledSocialProviders(
  env: Record<string, string | undefined> = process.env,
): { id: SocialProvider; label: string }[] {
  return SOCIAL_PROVIDERS.filter((p) =>
    p.env.every((k) => Boolean(env[k]?.trim())),
  ).map((p) => ({ id: p.id, label: p.label }));
}
