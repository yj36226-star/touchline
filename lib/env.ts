// 서버 전용 환경 변수 접근. 클라이언트 컴포넌트에서 import 하지 않는다.
// API 키는 .env.local 에만 둔다 (CLAUDE.md 3장).
import "server-only";

export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`환경 변수 ${name} 이(가) 없습니다. .env.local 을 확인하세요.`);
  }
  return value;
}
