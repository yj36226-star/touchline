// 구단 엠블럼 수집·적용 (Phase 4d). lib/sources/crests.ts 의 규칙을 따른다.
// - syncCrests: 출처 확인 → 바뀌었을 때만 받아 public/crests/ 에 저장 → 기록(content/crests/crests.json) 갱신.
//   enabled: false(삭제 요청으로 내린) 구단은 받지 않는다. 받기에 실패하면 기존 파일·기록을 그대로 둔다.
//   dryRun(CI): 바뀜만 알리고 파일·기록을 쓰지 않는다 (Actions 는 저장소에 쓸 수 없어 로컬에서 받아 커밋한다).
// - applyCrests: 네트워크 없이 기록 → DB(ClubCrest)·파일 정리. 내린 구단은 파일과 DB 행을 지운다.
import { createHash } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { CRESTS_FILE, crestsFileSchema, type CrestEntry, type CrestsFile } from "../../lib/db/content";
import type { CommonsClient, CommonsCrestInfo, CrestInfoResult } from "../../lib/sources/commons";
import {
  COMMONS_SOURCE_NAME,
  CREST_MAX_BYTES,
  crestOrder,
  isCrestShape,
  PL_BADGE_SOURCE_NAME,
  plBadgeUrl,
  sniffImageType,
  svgSafetyProblem,
} from "../../lib/sources/crests";
import { createThrottle, fetchBinary, type HttpClientConfig } from "../../lib/sources/http";
import type { WikidataClient } from "../../lib/sources/wikidata";

export interface CrestClub {
  shortName: string;
  clubQid: string;
  /** FPL bootstrap-static teams[].code (배지 주소용) */
  fplCode: number;
}

export interface CrestLog {
  info(step: string, message: string): void;
  warn(step: string, message: string): void;
}

export interface CrestDeps {
  http: HttpClientConfig;
  commons: Pick<CommonsClient, "crestInfo">;
  wikidata: Pick<WikidataClient, "clubLogos">;
  /** public/ 폴더 절대 경로 */
  publicDir: string;
  /** 확인일 YYYY-MM-DD */
  today: string;
  log: CrestLog;
}

export type CrestStatus = "downloaded" | "unchanged" | "changed-dry-run" | "disabled" | "failed";

export interface CrestResult {
  shortName: string;
  status: CrestStatus;
  source: CrestEntry["source"] | null;
  /** 커먼즈를 못 쓴 이유, 실패 이유 등 */
  notes: string[];
}

/** 같은 프리미어리그 이미지 서버로 가는 요청 사이 최소 간격 */
export const PL_BADGE_MIN_INTERVAL_MS = 500;

const STEP = "crests";

// ------------------------------------------------------------------ 기록 파일

export async function readCrestsFile(contentRoot: string): Promise<CrestsFile> {
  let raw: string;
  try {
    raw = await readFile(path.join(contentRoot, CRESTS_FILE), "utf8");
  } catch {
    return { entries: [] };
  }
  return crestsFileSchema.parse(JSON.parse(raw));
}

export function sortCrests(file: CrestsFile): CrestsFile {
  return { ...file, entries: [...file.entries].sort((a, b) => crestOrder(a.shortName, b.shortName)) };
}

export async function writeCrestsFile(contentRoot: string, file: CrestsFile): Promise<void> {
  const out = crestsFileSchema.parse(sortCrests(file)); // 쓰기 전에도 검증
  const target = path.join(contentRoot, CRESTS_FILE);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(`${target}.tmp`, `${JSON.stringify(out, null, 2)}\n`);
  await rename(`${target}.tmp`, target);
}

/** 한 구단 내리기 (삭제 요청 대응). 기록만 바꾼다. 파일·DB 정리는 applyCrests. */
export function takedownCrest(file: CrestsFile, shortName: string, reason: string, today: string): CrestsFile {
  const entry = file.entries.find((e) => e.shortName === shortName);
  if (!entry) throw new Error(`기록에 없는 구단: ${shortName}`);
  return {
    ...file,
    entries: file.entries.map((e) =>
      e.shortName === shortName ? { ...e, enabled: false, file: null, takedown: { date: today, reason } } : e,
    ),
  };
}

// ------------------------------------------------------------------ 파일

export function sha256(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function sha1(bytes: Uint8Array): string {
  return createHash("sha1").update(bytes).digest("hex");
}

function absPath(publicDir: string, file: string): string {
  const rel = file.replace(/^\/+/, "");
  if (!/^crests\/[A-Z]{3}\.(svg|png)$/.test(rel)) throw new Error(`잘못된 엠블럼 경로: ${file}`);
  return path.join(publicDir, rel);
}

/** 저장된 파일이 기록의 해시와 같은지 */
export async function fileMatches(publicDir: string, file: string | null, hash: string | null): Promise<boolean> {
  if (!file || !hash) return false;
  try {
    return sha256(await readFile(absPath(publicDir, file))) === hash;
  } catch {
    return false;
  }
}

async function removeCrestFiles(publicDir: string, shortName: string, keep?: string): Promise<string[]> {
  const removed: string[] = [];
  for (const ext of ["svg", "png"]) {
    const file = `/crests/${shortName}.${ext}`;
    if (file === keep) continue;
    const p = absPath(publicDir, file);
    try {
      await readFile(p);
    } catch {
      continue;
    }
    await rm(p, { force: true });
    removed.push(file);
  }
  return removed;
}

async function writeCrestFile(publicDir: string, file: string, bytes: Uint8Array): Promise<void> {
  const p = absPath(publicDir, file);
  await mkdir(path.dirname(p), { recursive: true });
  await writeFile(`${p}.tmp`, bytes);
  await rename(`${p}.tmp`, p);
}

/** 받은 내용 검사: 형식이 예상과 같고, SVG 면 안전 검사 통과. 문제가 있으면 이유 */
export function crestBytesProblem(bytes: Uint8Array, expected: "svg" | "png"): string | null {
  if (bytes.byteLength > CREST_MAX_BYTES) return `파일이 너무 큼(${bytes.byteLength}B)`;
  const kind = sniffImageType(bytes);
  if (kind !== expected) return `형식이 ${expected} 가 아님(${kind ?? "알 수 없음"})`;
  if (kind === "svg") {
    const why = svgSafetyProblem(new TextDecoder().decode(bytes));
    if (why) return `SVG 안전 검사 실패: ${why}`;
  }
  return null;
}

// ------------------------------------------------------------------ 출처별 받기

interface Candidate {
  entry: CrestEntry;
  /** null 이면 바뀌지 않음 (저장된 파일 그대로) */
  bytes: Uint8Array | null;
}

async function fromCommons(
  deps: CrestDeps,
  club: CrestClub,
  info: CommonsCrestInfo,
  prev: CrestEntry | undefined,
  force: boolean,
): Promise<Candidate> {
  const ext = info.mime === "image/svg+xml" ? "svg" : "png";
  const file = `/crests/${club.shortName}.${ext}`;
  const version = `sha1:${info.sha1}`;
  const base = {
    shortName: club.shortName,
    clubQid: club.clubQid,
    enabled: true,
    file,
    source: "commons" as const,
    sourceName: COMMONS_SOURCE_NAME,
    imageUrl: info.originalUrl,
    sourcePageUrl: info.sourcePageUrl,
    license: info.license,
    licenseUrl: info.licenseUrl,
    author: info.author,
    restrictions: info.restrictions,
    upstreamVersion: version,
    lastModified: null,
    checkedAt: deps.today,
  };
  if (!force && prev?.source === "commons" && prev.upstreamVersion === version && (await fileMatches(deps.publicDir, file, prev.sha256))) {
    return { entry: { ...prev, ...base, sha256: prev.sha256, fetchedAt: prev.fetchedAt }, bytes: null };
  }
  const r = await fetchBinary(deps.http, "commons", info.originalUrl, { maxBytes: CREST_MAX_BYTES });
  const bytes = r.bytes!;
  if (sha1(bytes) !== info.sha1) throw new Error("받은 파일의 SHA-1 이 커먼즈 정보와 다름");
  const problem = crestBytesProblem(bytes, ext);
  if (problem) throw new Error(problem);
  return { entry: { ...base, sha256: sha256(bytes), fetchedAt: deps.today }, bytes };
}

async function fromPremierLeague(
  deps: CrestDeps,
  club: CrestClub,
  prev: CrestEntry | undefined,
  force: boolean,
  throttle: () => Promise<void>,
  notes: string[],
): Promise<Candidate> {
  let lastError: unknown = null;
  for (const ext of ["svg", "png"] as const) {
    const url = plBadgeUrl(club.fplCode, ext);
    const file = `/crests/${club.shortName}.${ext}`;
    const same =
      !force &&
      prev?.source === "premierleague" &&
      prev.imageUrl === url &&
      prev.file === file &&
      (await fileMatches(deps.publicDir, file, prev.sha256));
    try {
      const r = await fetchBinary(deps.http, "premierleague", url, {
        maxBytes: CREST_MAX_BYTES,
        beforeNetwork: throttle,
        etag: same ? (prev!.upstreamVersion?.replace(/^etag:/, "") ?? null) : null,
        lastModified: same ? prev!.lastModified : null,
      });
      const base = {
        shortName: club.shortName,
        clubQid: club.clubQid,
        enabled: true,
        file,
        source: "premierleague" as const,
        sourceName: PL_BADGE_SOURCE_NAME,
        imageUrl: url,
        sourcePageUrl: null,
        license: null,
        licenseUrl: null,
        author: null,
        restrictions: "상표 (구단 엠블럼). 라이선스 표기 없음",
        checkedAt: deps.today,
      };
      if (r.status === 304) {
        if (!same) throw new Error("조건 없이 보낸 요청에 304");
        return { entry: { ...prev!, ...base, upstreamVersion: prev!.upstreamVersion, lastModified: prev!.lastModified }, bytes: null };
      }
      const bytes = r.bytes!;
      const problem = crestBytesProblem(bytes, ext);
      if (problem) {
        notes.push(`프리미어리그 ${ext.toUpperCase()}: ${problem}`);
        lastError = new Error(problem);
        continue;
      }
      const hash = sha256(bytes);
      const entry: CrestEntry = {
        ...base,
        upstreamVersion: r.etag ? `etag:${r.etag}` : null,
        lastModified: r.lastModified,
        sha256: hash,
        fetchedAt: deps.today,
      };
      if (same && prev!.sha256 === hash) return { entry: { ...entry, fetchedAt: prev!.fetchedAt }, bytes: null };
      return { entry, bytes };
    } catch (err) {
      lastError = err;
      notes.push(`프리미어리그 ${ext.toUpperCase()} 받기 실패: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  throw lastError ?? new Error("프리미어리그 배지 없음");
}

const REJECT_KO: Record<string, string> = {
  missing: "커먼즈에 파일 없음",
  license: "허용 라이선스 아님",
  format: "SVG·PNG 가 아님",
};

// ------------------------------------------------------------------ 수집

export async function syncCrests(
  deps: CrestDeps,
  clubs: CrestClub[],
  manifest: CrestsFile,
  opts: { force?: boolean; dryRun?: boolean } = {},
): Promise<{ manifest: CrestsFile; results: CrestResult[] }> {
  const force = opts.force ?? false;
  const entries = new Map(manifest.entries.map((e) => [e.shortName, e]));
  const ordered = [...clubs].sort((a, b) => crestOrder(a.shortName, b.shortName));
  const active = ordered.filter((c) => entries.get(c.shortName)?.enabled !== false);

  // ① 위키데이터 P154 → 커먼즈 정보 (구단 전체를 질의 1회·API 1회로)
  let logos = new Map<string, string>();
  let infos = new Map<string, CrestInfoResult>();
  try {
    logos = await deps.wikidata.clubLogos(
      active.map((c) => c.clubQid),
      { force },
    );
  } catch (err) {
    deps.log.warn(STEP, `위키데이터 P154 조회 실패 → 프리미어리그 배지로만 확인: ${err instanceof Error ? err.message : String(err)}`);
  }
  const files = [...new Set(active.map((c) => logos.get(c.clubQid)).filter((f): f is string => !!f))];
  if (files.length) {
    try {
      infos = await deps.commons.crestInfo(files, { force });
    } catch (err) {
      deps.log.warn(STEP, `커먼즈 정보 조회 실패: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  const throttle = createThrottle(deps.http, PL_BADGE_MIN_INTERVAL_MS);
  const results: CrestResult[] = [];
  for (const club of ordered) {
    const prev = entries.get(club.shortName);
    if (prev && prev.clubQid !== club.clubQid) {
      deps.log.warn(STEP, `${club.shortName}: 기록의 QID(${prev.clubQid})와 DB QID(${club.clubQid})가 다름 → DB 기준`);
    }
    if (prev?.enabled === false) {
      results.push({ shortName: club.shortName, status: "disabled", source: prev.source, notes: [`내림: ${prev.takedown?.reason ?? "사유 없음"}`] });
      continue;
    }
    const notes: string[] = [];
    let cand: Candidate | null = null;

    const logo = logos.get(club.clubQid);
    if (!logo) notes.push("위키데이터 P154(로고 이미지) 없음");
    else {
      const r = infos.get(logo);
      if (!r) notes.push(`커먼즈 정보 없음 (${logo})`);
      else if ("rejected" in r) notes.push(`커먼즈 "${logo}": ${REJECT_KO[r.rejected]}${r.detail ? ` (${r.detail})` : ""}`);
      else if (!isCrestShape(r.crest.width, r.crest.height)) {
        notes.push(`커먼즈 "${logo}": 가로로 긴 글자 로고 ${r.crest.width}×${r.crest.height} → 엠블럼 모양 아님`);
      } else {
        try {
          cand = await fromCommons(deps, club, r.crest, prev, force);
        } catch (err) {
          notes.push(`커먼즈 받기 실패: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
    }
    if (!cand) {
      try {
        cand = await fromPremierLeague(deps, club, prev, force, throttle, notes);
      } catch {
        // 이유는 notes 에 있다
      }
    }

    if (!cand) {
      deps.log.warn(STEP, `${club.shortName}: 못 받음 → 기존 기록·파일 유지 (${notes.join(" / ")})`);
      results.push({ shortName: club.shortName, status: "failed", source: prev?.source ?? null, notes });
      continue;
    }
    if (cand.bytes === null) {
      entries.set(club.shortName, cand.entry);
      results.push({ shortName: club.shortName, status: "unchanged", source: cand.entry.source, notes });
      continue;
    }
    if (opts.dryRun) {
      deps.log.warn(STEP, `${club.shortName}: 엠블럼이 바뀜(${cand.entry.imageUrl}) → 로컬에서 npm run crests:sync 후 커밋 필요`);
      results.push({ shortName: club.shortName, status: "changed-dry-run", source: cand.entry.source, notes });
      continue;
    }
    await writeCrestFile(deps.publicDir, cand.entry.file!, cand.bytes);
    const removed = await removeCrestFiles(deps.publicDir, club.shortName, cand.entry.file!);
    if (removed.length) notes.push(`이전 파일 삭제: ${removed.join(", ")}`);
    entries.set(club.shortName, cand.entry);
    deps.log.info(STEP, `${club.shortName}: ${cand.entry.source} 에서 받음 → ${cand.entry.file}`);
    results.push({ shortName: club.shortName, status: "downloaded", source: cand.entry.source, notes });
  }
  return { manifest: sortCrests({ ...manifest, entries: [...entries.values()] }), results };
}

// ------------------------------------------------------------------ DB 적용 (네트워크 없음)

/** applyCrests 가 쓰는 DB 부분 (테스트에서 가짜로 바꿀 수 있게 좁힌 모양) */
export interface CrestDb {
  club: { findMany(args: { where: { wikidataQid: { in: string[] } }; select: { id: true; wikidataQid: true } }): Promise<{ id: number; wikidataQid: string | null }[]> };
  clubCrest: {
    upsert(args: { where: { clubId: number }; create: Record<string, unknown> & { clubId: number }; update: Record<string, unknown> }): Promise<unknown>;
    deleteMany(args: { where: { clubId: { notIn: number[] } } }): Promise<{ count: number }>;
  };
}

export async function applyCrests(
  db: CrestDb,
  manifest: CrestsFile,
  publicDir: string,
  log: CrestLog,
): Promise<{ shown: string[]; hidden: string[] }> {
  const clubs = await db.club.findMany({
    where: { wikidataQid: { in: manifest.entries.map((e) => e.clubQid) } },
    select: { id: true, wikidataQid: true },
  });
  const clubIdByQid = new Map(clubs.map((c) => [c.wikidataQid!, c.id]));
  const shown: string[] = [];
  const hidden: string[] = [];
  const keep: number[] = [];
  for (const e of manifest.entries) {
    if (!e.enabled) {
      const removed = await removeCrestFiles(publicDir, e.shortName);
      if (removed.length) log.info(STEP, `${e.shortName}: 내린 엠블럼 파일 삭제 ${removed.join(", ")}`);
      hidden.push(e.shortName);
      continue;
    }
    const clubId = clubIdByQid.get(e.clubQid);
    if (clubId === undefined) {
      log.warn(STEP, `${e.shortName}: DB 에 구단 없음 (${e.clubQid}) → 건너뜀`);
      hidden.push(e.shortName);
      continue;
    }
    if (!(await fileMatches(publicDir, e.file, e.sha256))) {
      log.warn(STEP, `${e.shortName}: ${e.file} 이 없거나 기록과 다름 → 엠블럼 표시 안 함(색상 칩)`);
      hidden.push(e.shortName);
      continue;
    }
    const data = {
      imagePath: e.file!,
      source: e.source,
      sourceName: e.sourceName,
      imageUrl: e.imageUrl,
      sourcePageUrl: e.sourcePageUrl,
      license: e.license,
      licenseUrl: e.licenseUrl,
      author: e.author,
      restrictions: e.restrictions,
      checkedAt: new Date(`${e.checkedAt}T00:00:00Z`),
    };
    await db.clubCrest.upsert({ where: { clubId }, create: { ...data, clubId }, update: data });
    keep.push(clubId);
    shown.push(e.shortName);
  }
  // 기록에서 빠졌거나 내린 구단의 DB 행은 지운다 (행이 없으면 화면은 색상 칩)
  const del = await db.clubCrest.deleteMany({ where: { clubId: { notIn: keep } } });
  if (del.count) log.info(STEP, `엠블럼 DB 행 ${del.count}개 삭제`);
  return { shown, hidden };
}

// ------------------------------------------------------------------ 스크립트 연결

/** DB 의 PL 구단(FPL 구단) + bootstrap teams 의 code → 엠블럼 대상. QID·code 가 없으면 경고 후 제외 */
export function crestClubsFrom(
  dbClubs: { shortName: string; fplTeamId: number | null; wikidataQid: string | null }[],
  teams: { id: number; code: number; short_name: string }[],
  log: CrestLog,
): CrestClub[] {
  const codeById = new Map(teams.map((t) => [t.id, t.code]));
  const out: CrestClub[] = [];
  for (const c of dbClubs) {
    if (c.fplTeamId === null) continue;
    const code = codeById.get(c.fplTeamId);
    if (!c.wikidataQid || code === undefined) {
      log.warn(STEP, `${c.shortName}: ${!c.wikidataQid ? "위키데이터 QID" : "FPL code"} 없음 → 엠블럼 대상에서 제외`);
      continue;
    }
    out.push({ shortName: c.shortName, clubQid: c.wikidataQid, fplCode: code });
  }
  return out;
}

export function todayKst(now: Date = new Date()): string {
  return new Date(now.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}
