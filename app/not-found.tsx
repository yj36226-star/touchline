import Link from "next/link";
import { BIG4_CLUBS } from "@/lib/view-models/club-slugs";

const CLUB_NAME_KO: Record<string, string> = {
  arsenal: "아스널",
  chelsea: "첼시",
  liverpool: "리버풀",
  "manchester-united": "맨체스터 유나이티드",
};

export default function NotFound() {
  return (
    <div className="card flex flex-col gap-3">
      <h1 className="text-[28px] font-black">페이지를 찾을 수 없습니다</h1>
      <p className="m-0 text-ink-muted">
        주소가 바뀌었거나 아직 다루지 않는 선수·구단일 수 있습니다. 지금은 빅4(아스널·첼시·리버풀·맨체스터 유나이티드) 1군 선수와 구단만 다룹니다.
      </p>
      <ul className="m-0 flex list-none flex-wrap gap-x-4 p-0">
        <li>
          <Link href="/players" className="inline-flex min-h-11 items-center font-bold text-accent hover:underline">
            선수 목록으로 가기 →
          </Link>
        </li>
        {BIG4_CLUBS.map((c) => (
          <li key={c.slug}>
            <Link href={`/clubs/${c.slug}`} className="inline-flex min-h-11 items-center font-bold text-accent hover:underline">
              {CLUB_NAME_KO[c.slug]}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
