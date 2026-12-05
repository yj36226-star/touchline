// 선수 사진 먼저 내리기 (Phase 9 보충, 삭제 요청 대응). 운영자 화면의 "먼저 내리기" 버튼과 같은 일을 터미널에서 한다.
//   npm run photos:takedown -- <선수 slug> "사유"            사진 내리기 → 화면은 이니셜 아바타
//   npm run photos:takedown -- --restore <선수 slug> "사유"  되돌리기
//   npm run photos:takedown -- --list                       지금 내린 사진·엠블럼
// DB 에 내림 표시(Photo.takenDownAt·사유·처리자)만 남긴다. 주간 사진 갱신·photos:improve 는 내린 사진을 건드리지 않는다.
// 처리 기록(AuditLog)에는 "터미널(ADMIN_NAME)" 이름으로 남는다. 화면 캐시는 길어야 몇 시간 뒤 새로 그려진다(배포 서버에서는 운영자 화면 버튼을 쓰면 바로 반영).
import "./lib/loadEnv";
import { prisma } from "../lib/db/client";
import { DEFAULT_ADMIN_NAME } from "../lib/community/config";
import { applyPhotoRestore, applyPhotoTakedown, loadTakedowns } from "../lib/community/takedown";

const USAGE = '사용법: npm run photos:takedown -- <선수 slug> "사유" | --restore <선수 slug> "사유" | --list';

async function main() {
  const args = process.argv.slice(2);
  const actor = { name: `터미널(${process.env.ADMIN_NAME?.trim() || DEFAULT_ADMIN_NAME})` };
  if (args[0] === "--list") {
    const r = await loadTakedowns(prisma);
    if (!r.photos.length && !r.crests.length) console.log("내린 사진·엠블럼이 없습니다.");
    for (const p of r.photos) console.log(`사진  ${p.slug}  ${p.fileName}  · ${p.reason} · ${p.by}`);
    for (const c of r.crests) console.log(`엠블럼  ${c.shortName}  · ${c.reason} · ${c.by}`);
    return;
  }
  const restore = args[0] === "--restore";
  const [slug, ...reasonParts] = restore ? args.slice(1) : args;
  if (!slug || reasonParts.length === 0) {
    console.log(USAGE);
    process.exitCode = 1;
    return;
  }
  const input = { playerSlug: slug, reason: reasonParts.join(" ") };
  if (restore) {
    const r = await applyPhotoRestore(prisma, actor, input);
    if (!r.ok) throw new Error(r.message);
    console.log(`${r.data.slug} 사진을 되돌렸습니다.`);
  } else {
    const r = await applyPhotoTakedown(prisma, actor, input);
    if (!r.ok) throw new Error(r.message);
    console.log(r.data.alreadyTakenDown ? `${r.data.slug} 사진은 이미 내려 둔 상태입니다.` : `${r.data.slug} 사진(${r.data.fileName})을 내렸습니다. 화면은 이니셜 아바타로 바뀝니다.`);
  }
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
