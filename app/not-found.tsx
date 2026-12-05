import Link from "next/link";

export default function NotFound() {
  return (
    <div className="card flex flex-col gap-3">
      <h1 className="text-[28px] font-black">페이지를 찾을 수 없습니다</h1>
      <p className="m-0 text-ink-muted">주소가 바뀌었거나 아직 다루지 않는 선수일 수 있습니다. 지금은 빅4 주전급 선수만 있습니다.</p>
      <Link href="/players" className="inline-flex min-h-11 items-center font-bold text-accent hover:underline">
        선수 목록으로 가기 →
      </Link>
    </div>
  );
}
