// Phase 0 임시 홈. 실제 홈(선수 검색, 주목할 선수, 가성비 TOP 10 등)은 Phase 2 frontend 에이전트가 만든다.
export default function Home() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-16">
      <h1 className="text-3xl font-bold">플레이어 렌즈</h1>
      <p className="mt-3 text-ink-muted">프리미어리그 선수 스카우팅 리포트. 준비 중입니다.</p>
    </main>
  );
}
