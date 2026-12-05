// 선수 사진 개선: `npm run photos:improve` (주간 갱신 update-weekly 에서도 같은 단계를 돈다).
// 커먼즈 후보(P373 카테고리 파일 + P18) 중 더 나은 한 장을 골라 Photo 테이블에 넣는다. 확신이 없으면 지금 사진(P18)을 유지한다.
// --force: 캐시를 무시하고 위키데이터·커먼즈를 새로 조회한다.
// 바뀐 선수와 이전/이후 파일 이름은 콘솔과 logs/photos-improve-*.json 에 남는다.
import { createContext, step } from "./lib/context";
import { improvePhotos, summarizeImprove } from "./lib/photos";

async function main() {
  const ctx = createContext("photos-improve");
  const force = process.argv.includes("--force");
  const r = await step(ctx, "photos", () => improvePhotos(ctx, { force }));
  let summary: Record<string, unknown> = {};
  if (r) {
    const s = summarizeImprove(r.results);
    summary = { ...s, results: r.results };
    ctx.log.info(
      "photos",
      `선수 ${s.players}명 · 바뀜 ${s.changed} (교체 ${s.switched}, 새로 채움 ${s.filled}) · 유지 ${s.kept} · 사진 없음 ${s.none} · 조회 실패 ${s.errors} · 사람 고정 ${s.overrides}`,
    );
    ctx.log.info("photos", `현재 소속팀 사진: 기준(P18) ${s.clubPhotoBefore}명 → 고른 뒤 ${s.clubPhotoAfter}명`);
  }
  const file = await ctx.log.save(summary);
  console.log(`로그: ${file}`);
  await ctx.db.$disconnect();
  if (ctx.log.counters.stepFailures) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
