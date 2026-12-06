// 선수 사진 개선 (Phase 8): 커먼즈 후보 중 더 나은 한 장을 골라 Photo 테이블에 넣는다.
// 후보 = 위키데이터 P373 카테고리 파일(없으면 영어 이름 카테고리) + P18 대표 사진.
// 고르는 규칙: lib/sources/photoPick.ts (공개 문서 docs/photo-rules.md). 사람이 고정: content/photos/overrides.json.
// 커먼즈 API 만 쓴다(웹페이지 HTML 읽기 금지). 요청은 간격·재시도·타임아웃·캐시를 거친다.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { PHOTO_OVERRIDES_FILE, photoOverridesFileSchema, type PhotoOverrideEntry } from "../../lib/db/content";
import { upsertPhoto } from "../../lib/db/writes";
import { createPhotoCandidateClient, fileTitle, type CandidateFile, type PhotoCandidateClient } from "../../lib/sources/commons";
import {
  CLUB_PHOTO_ALIASES,
  clubAliasesFromName,
  evaluateCandidate,
  chooseSubcategories,
  mentions,
  PHOTO_THRESHOLDS,
  pickPhoto,
  shortlistCandidates,
  type PickContext,
  type PickResult,
} from "../../lib/sources/photoPick";
import type { Ctx } from "./context";
import type { PhotoMiss } from "./steps";

export async function loadPhotoOverrides(root: string): Promise<PhotoOverrideEntry[]> {
  let raw: string;
  try {
    raw = await readFile(path.join(root, PHOTO_OVERRIDES_FILE), "utf8");
  } catch {
    return [];
  }
  return photoOverridesFileSchema.parse(JSON.parse(raw)).entries;
}

export interface PlayerPhotoDecision {
  source: "override" | "auto";
  result: PickResult;
  /** 고정 파일을 쓰지 못한 이유 (있으면 경고) */
  overrideProblem: string | null;
}

/** 한 선수의 사진 결정 (DB·네트워크 없음). 고정 파일이 쓸 수 있으면 그것, 아니면 자동 고르기 */
export function decidePlayerPhoto(input: {
  baseline: CandidateFile | null;
  candidates: CandidateFile[];
  ctx: PickContext;
  override: PhotoOverrideEntry | null;
  overrideFile: CandidateFile | null;
}): PlayerPhotoDecision {
  let overrideProblem: string | null = null;
  if (input.override) {
    const f = input.overrideFile;
    if (!f) overrideProblem = `커먼즈에 파일 없음: ${input.override.file}`;
    else if (!f.license) overrideProblem = `허용되지 않은 라이선스(${f.rawLicense ?? "표기 없음"}): ${f.fileName}`;
    else if (!f.author) overrideProblem = `촬영자 정보 없음: ${f.fileName}`;
    else {
      const chosen = evaluateCandidate(f, input.ctx);
      const baseline = input.baseline ? evaluateCandidate(input.baseline, input.ctx) : null;
      return {
        source: "override",
        result: { kind: baseline?.file.fileName === f.fileName ? "keep" : "switch", chosen, baseline, why: `사람이 고정: ${input.override.reason}` },
        overrideProblem: null,
      };
    }
  }
  return { source: "auto", result: pickPhoto(input.baseline, input.candidates, input.ctx), overrideProblem };
}

function aliasesForClub(club: { shortName: string; nameEn: string } | null): string[] {
  if (!club) return [];
  return CLUB_PHOTO_ALIASES[club.shortName] ?? clubAliasesFromName(club.nameEn);
}

export interface ImproveResult {
  slug: string;
  before: string | null;
  after: string | null;
  kind: PickResult["kind"] | "error";
  source: "override" | "auto";
  why: string;
  /** P18(바꾸기 전 기준 사진)이 현재 소속팀 사진이었나 */
  baselineClub: boolean;
  /** 고른 사진이 현재 소속팀 사진인가 */
  afterClub: boolean;
  candidates: number;
  category: string | null;
}

export async function improvePhotos(
  ctx: Ctx,
  opts: {
    /** 선수 id → P18 파일 이름. 없으면 위키데이터에서 읽는다(캐시) */
    p18?: Map<number, string>;
    force?: boolean;
    playerIds?: number[];
    today?: Date;
    client?: PhotoCandidateClient;
    contentRoot?: string;
  } = {},
): Promise<{ misses: PhotoMiss[]; results: ImproveResult[] }> {
  const today = opts.today ?? new Date();
  const client = opts.client ?? createPhotoCandidateClient(ctx.http);
  const allPlayers = await ctx.db.player.findMany({
    where: opts.playerIds ? { id: { in: opts.playerIds } } : undefined,
    include: { currentClub: true, photo: true, stints: { include: { club: true } } },
    orderBy: { slug: "asc" },
  });
  // 운영자가 내린 사진은 다시 고르지 않는다 (Phase 9 보충: 삭제 요청 대응, 되돌리기는 운영자만)
  const players = allPlayers.filter((p) => !p.photo?.takenDownAt);
  for (const p of allPlayers) if (p.photo?.takenDownAt) ctx.log.info("photos", `${p.slug}: 운영자가 내린 사진 → 건너뜀`);
  const qids = players.map((p) => p.wikidataQid).filter((q): q is string => !!q);

  let p18 = opts.p18;
  if (!p18) {
    const details = await ctx.wikidata.playerDetails(qids, { force: opts.force });
    p18 = new Map();
    for (const p of players) {
      const f = p.wikidataQid ? details.get(p.wikidataQid)?.imageFile : null;
      if (f) p18.set(p.id, f);
    }
  }
  const categories = await ctx.wikidata.commonsCategories(qids, { force: opts.force });

  let overrides: PhotoOverrideEntry[] = [];
  try {
    overrides = await loadPhotoOverrides(opts.contentRoot ?? path.resolve(process.cwd(), "content"));
  } catch (err) {
    ctx.log.error("photos", `${PHOTO_OVERRIDES_FILE} 검증 실패 → 고정 없이 진행: ${err instanceof Error ? err.message : String(err)}`);
    ctx.log.count("contentErrors");
  }
  const overrideBySlug = new Map(overrides.map((o) => [o.playerSlug, o]));
  for (const o of overrides) if (!players.some((p) => p.slug === o.playerSlug) && !opts.playerIds) ctx.log.warn("photos", `${PHOTO_OVERRIDES_FILE}: 선수 slug 없음 ${o.playerSlug}`);

  const misses: PhotoMiss[] = [];
  const results: ImproveResult[] = [];
  const checkedAt = new Date();

  // 1단계: 선수별 카테고리 목록(가벼운 정보)을 받아 점수 순으로 추린다
  interface Prepared {
    p: (typeof players)[number];
    pickCtx: PickContext;
    category: string | null;
    listed: number;
    shortlist: CandidateFile[];
  }
  const prepared: Prepared[] = [];
  for (const p of players) {
    const before = p.photo?.fileName ?? null;
    const ownCategory = p.wikidataQid ? (categories.get(p.wikidataQid) ?? null) : null;
    // P373 이 없으면 영어 이름 카테고리로 짐작한다 (이 경우 현재 구단 근거가 있는 사진만 쓴다)
    const category = ownCategory ?? (p.wikidataQid ? p.nameEn : null);
    const currentAliases = aliasesForClub(p.currentClub);
    const former = p.stints
      .filter((s) => s.clubId !== p.currentClubId)
      .flatMap((s) => clubAliasesFromName(s.club.nameEn))
      .filter((a) => !mentions(a, currentAliases));
    const currentStints = p.stints.filter((s) => s.clubId === p.currentClubId && s.startDate);
    const open = currentStints.filter((s) => !s.endDate);
    const joinedAt =
      (open.length ? open : currentStints).map((s) => s.startDate!).sort((a, b) => b.getTime() - a.getTime())[0] ?? null;
    const pickCtx: PickContext = {
      playerName: p.nameEn,
      ownCategory,
      categoryFromWikidata: ownCategory !== null,
      currentClubAliases: currentAliases,
      formerClubAliases: [...new Set(former)],
      joinedAt,
      today,
    };
    try {
      const listed = category ? await client.categoryFiles(category, { force: opts.force }) : [];
      // 바로 든 파일이 적으면 하위 카테고리("… in 2025", "… by year" 아래)에서 최근·현재 구단 것을 더 본다
      if (category && listed.length < PHOTO_THRESHOLDS.subcategoryBelow) {
        const first = chooseSubcategories(await client.subcategories(category, { force: opts.force }), pickCtx);
        let names = first.chosen;
        if (names.length < PHOTO_THRESHOLDS.maxSubcategories && first.grouping.length) {
          const nested = chooseSubcategories(await client.subcategories(first.grouping[0], { force: opts.force }), pickCtx);
          names = [...names, ...nested.chosen].slice(0, PHOTO_THRESHOLDS.maxSubcategories);
        }
        for (const sub of names) {
          const more = await client.categoryFiles(sub, { force: opts.force, maxFiles: 50 });
          for (const f of more) if (!listed.some((x) => x.fileName === f.fileName)) listed.push(f);
        }
        if (names.length) ctx.log.info("photos", `${p.slug}: 하위 카테고리도 봄: ${names.join(", ")}`);
      }
      prepared.push({ p, pickCtx, category, listed: listed.length, shortlist: shortlistCandidates(listed, pickCtx) });
    } catch (err) {
      // 후보를 못 받으면 아무것도 바꾸지 않는다 (지금 사진 유지)
      ctx.log.warn("photos", `${p.slug}: 후보 조회 실패 → 지금 사진 유지 (${err instanceof Error ? err.message : String(err)})`);
      ctx.log.count("photoCandidateErrors");
      results.push({ slug: p.slug, before, after: before, kind: "error", source: "auto", why: "후보 조회 실패", baselineClub: false, afterClub: false, candidates: 0, category });
    }
  }

  // 2단계: 추린 파일 + P18 + 사람이 고정한 파일의 상세 정보(라이선스·촬영자·촬영일)를 한꺼번에 받는다 (50개씩)
  const named = [
    ...new Set([
      ...p18.values(),
      ...overrides.map((o) => o.file.replace(/^File:/i, "")),
      ...prepared.flatMap((x) => x.shortlist.map((f) => f.fileName)),
    ]),
  ];
  let infoByName: Map<string, CandidateFile>;
  try {
    infoByName = await client.fileInfo(named, { force: opts.force });
  } catch (err) {
    ctx.log.error("photos", `상세 정보 조회 실패 → 사진을 바꾸지 않음 (${err instanceof Error ? err.message : String(err)})`);
    throw err;
  }
  const info = (name: string | undefined) => {
    if (!name) return null;
    const n = name.replace(/^File:/i, "");
    return infoByName.get(n) ?? [...infoByName.values()].find((f) => fileTitle(f.fileName) === fileTitle(n)) ?? null;
  };

  // 3단계: 선수별로 고르고 DB 에 반영한다
  for (const { p, pickCtx, category, listed, shortlist } of prepared) {
    const before = p.photo?.fileName ?? null;
    const baseline = info(p18.get(p.id));
    if (p18.get(p.id) && !baseline) ctx.log.warn("photos", `${p.slug}: 커먼즈에 P18 파일 없음: ${p18.get(p.id)}`);
    const detailed = shortlist.map((f) => info(f.fileName)).filter((f): f is CandidateFile => !!f);
    const override = overrideBySlug.get(p.slug) ?? null;
    const decision = decidePlayerPhoto({
      baseline,
      candidates: baseline ? [baseline, ...detailed] : detailed,
      ctx: pickCtx,
      override,
      overrideFile: override ? info(override.file) : null,
    });
    if (decision.overrideProblem) ctx.log.warn("photos", `${p.slug}: 고정 사진을 쓰지 못함 → 자동 고르기 (${decision.overrideProblem})`);
    const r = decision.result;
    const chosen = r.chosen?.file ?? null;

    if (chosen && chosen.license && chosen.author) {
      await upsertPhoto(ctx.db, {
        playerId: p.id,
        imageUrl: chosen.imageUrl,
        author: chosen.author,
        license: chosen.license,
        licenseUrl: chosen.licenseUrl,
        fileName: chosen.fileName,
        sourcePageUrl: chosen.sourcePageUrl,
        checkedAt,
      });
      ctx.log.count("photos");
    } else {
      await ctx.db.photo.deleteMany({ where: { playerId: p.id, takenDownAt: null } });
      misses.push({ playerId: p.id, reason: r.why });
    }
    const after = chosen?.fileName ?? null;
    if (after !== before) {
      ctx.log.info("photos", `${p.slug}: ${before ?? "(없음)"} → ${after ?? "(이니셜 아바타)"} · ${r.why}`, {
        reasons: r.chosen?.reasons,
      });
      ctx.log.count("photosChanged");
    }
    results.push({
      slug: p.slug,
      before,
      after,
      kind: r.kind,
      source: decision.source,
      why: r.why,
      baselineClub: r.baseline?.features.currentClubConfirmed ?? false,
      afterClub: r.chosen?.features.currentClubConfirmed ?? false,
      candidates: listed,
      category,
    });
  }
  return { misses, results };
}

/** 결과 요약 (로그·보고서용) */
export function summarizeImprove(results: ImproveResult[]) {
  const n = results.length;
  const count = (f: (r: ImproveResult) => boolean) => results.filter(f).length;
  return {
    players: n,
    changed: count((r) => r.before !== r.after),
    switched: count((r) => r.kind === "switch"),
    filled: count((r) => r.kind === "new"),
    kept: count((r) => r.kind === "keep"),
    none: count((r) => r.kind === "none"),
    errors: count((r) => r.kind === "error"),
    overrides: count((r) => r.source === "override"),
    clubPhotoBefore: count((r) => r.baselineClub),
    clubPhotoAfter: count((r) => r.afterClub),
  };
}
