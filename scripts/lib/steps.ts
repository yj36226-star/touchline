// 수집 단계들. seed / update-daily / update-weekly / update-after-match 가 조합해서 쓴다.
// 위키데이터·커먼즈·element-summary 상세 조회는 시드 대상 선수만 한다 (메인 추가 지시 B).
import { writeFile } from "node:fs/promises";
import path from "node:path";
import type { Position } from "../../lib/db/generated/enums";
import { upsertPhoto } from "../../lib/db/writes";
import { BudgetExceededError, runPriorityQueue, type QueueTask } from "../../lib/sources/apiFootball";
import { CLUB_META, NEUTRAL_CLUB_COLOR } from "../../lib/sources/clubs";
import {
  FPL_METRIC_FIRST_SEASON,
  positionFromElementType,
  seasonAtLeast,
  seasonFromBootstrap,
  type FplBootstrap,
  type FplElement,
  type FplHistoryPastRow,
  type FplHistoryRow,
} from "../../lib/sources/fpl";
import { matchPlayer, type FplIdentity, type MatchResult } from "../../lib/sources/matching";
import {
  downloadReepPeople,
  downloadReepTeams,
  findPeopleByOptaNumeric,
  findPeopleByWikidata,
  findTeamApiFootballIds,
} from "../../lib/sources/reep";
import { positionLabelKo, seniorNationalTeam, type WikidataCandidate } from "../../lib/sources/wikidata";
import type { Ctx } from "./context";
import { deriveShortName, parseIsoDate, slugify } from "./select";

// ---------------------------------------------------------------- 구단 · 리그 전체 시즌 합계

/** FPL 20개 구단을 Club 에 맞춘다. 반환: fplTeamId → Club.id */
export async function syncClubs(ctx: Ctx, boot: FplBootstrap): Promise<Map<number, number>> {
  const map = new Map<number, number>();
  for (const t of boot.teams) {
    const meta = CLUB_META[t.short_name];
    if (!meta) ctx.log.warn("clubs", `구단 메타 없음: ${t.short_name} (${t.name}) → 영어 이름·회색 칩 사용. lib/sources/clubs.ts 에 추가 필요`);
    const data = {
      nameEn: t.name,
      nameKo: meta?.nameKo ?? t.name,
      shortName: t.short_name,
      color: meta?.color ?? NEUTRAL_CLUB_COLOR,
      wikidataQid: meta?.wikidataQid ?? null,
    };
    // 커리어 이력 단계에서 위키데이터 QID 로 먼저 만들어진 행이 있으면 그 행에 FPL id 를 붙인다
    const existing =
      (await ctx.db.club.findUnique({ where: { fplTeamId: t.id } })) ??
      (data.wikidataQid ? await ctx.db.club.findUnique({ where: { wikidataQid: data.wikidataQid } }) : null);
    const club = existing
      ? await ctx.db.club.update({ where: { id: existing.id }, data: { ...data, fplTeamId: t.id } })
      : await ctx.db.club.create({ data: { ...data, fplTeamId: t.id } });
    map.set(t.id, club.id);
  }
  return map;
}

export function seasonStatRow(e: FplElement, season: string, snapshotAt: Date) {
  return {
    season,
    fplId: e.id,
    fplCode: e.code,
    webName: e.web_name,
    firstName: e.first_name,
    secondName: e.second_name,
    fplTeamId: e.team,
    position: positionFromElementType(e.element_type) as Position,
    status: e.status,
    minutes: e.minutes,
    starts: e.starts,
    goals: e.goals_scored,
    assists: e.assists,
    xg: e.expected_goals,
    xa: e.expected_assists,
    xgi: e.expected_goal_involvements,
    yellowCards: e.yellow_cards,
    redCards: e.red_cards,
    cleanSheets: e.clean_sheets,
    goalsConceded: e.goals_conceded,
    saves: e.saves,
    tackles: e.tackles,
    recoveries: e.recoveries,
    clearancesBlocksInterceptions: e.clearances_blocks_interceptions,
    defensiveContribution: e.defensive_contribution,
    birthDate: parseIsoDate(e.birth_date),
    snapshotAt,
  };
}

/** 리그 전체 선수 시즌 합계를 FplSeasonStat 에 저장 (백분위 비교군용). bootstrap 응답만 쓴다. */
export async function syncSeasonStats(ctx: Ctx, boot: FplBootstrap, snapshotAt: Date): Promise<string> {
  const season = seasonFromBootstrap(boot);
  const rows = boot.elements.map((e) => seasonStatRow(e, season, snapshotAt));
  await ctx.db.$transaction(
    rows.map((r) =>
      ctx.db.fplSeasonStat.upsert({
        where: { season_fplId: { season: r.season, fplId: r.fplId } },
        create: r,
        update: r,
      }),
    ),
  );
  ctx.log.info("season-stats", `${season} 리그 전체 ${rows.length}명 시즌 합계 저장`);
  ctx.log.count("seasonStatRows", rows.length);
  return season;
}

// ---------------------------------------------------------------- 구단 페이지 정보 (위키데이터)

/**
 * 대상 구단(빅6)의 경기장·창단·현재 감독·공식 사이트를 위키데이터에서 받아 ClubProfile 에 저장한다.
 * 값마다 출처 QID 를 남긴다. 위키데이터 질의 1회 (캐시 7일).
 */
export async function syncClubProfiles(ctx: Ctx, shortNames: readonly string[], opts: { force?: boolean } = {}) {
  const clubs = await ctx.db.club.findMany({ where: { shortName: { in: [...shortNames] }, fplTeamId: { not: null } } });
  const withQid = clubs.filter((c) => c.wikidataQid);
  for (const c of clubs.filter((c) => !c.wikidataQid)) ctx.log.warn("club-profile", `${c.shortName}: 위키데이터 QID 없음 → 구단 정보 건너뜀`);
  if (withQid.length === 0) return;
  const checkedAt = new Date();
  const profiles = await ctx.wikidata.clubProfiles(
    withQid.map((c) => c.wikidataQid!),
    { ...opts, asOf: checkedAt },
  );
  for (const c of withQid) {
    const p = profiles.get(c.wikidataQid!);
    if (!p) {
      ctx.log.warn("club-profile", `${c.shortName}: 위키데이터 결과 없음 (${c.wikidataQid})`);
      continue;
    }
    const data = {
      wikidataQid: p.qid,
      foundedDate: p.founded?.date ?? null,
      foundedPrecision: p.founded?.precision ?? null,
      stadiumQid: p.stadium?.qid ?? null,
      stadiumNameKo: p.stadium?.nameKo ?? null,
      stadiumNameEn: p.stadium?.nameEn ?? null,
      stadiumCapacity: p.stadium?.capacity ?? null,
      headCoachQid: p.headCoach?.qid ?? null,
      headCoachNameKo: p.headCoach?.nameKo ?? null,
      headCoachNameEn: p.headCoach?.nameEn ?? null,
      headCoachSince: p.headCoach?.since?.date ?? null,
      headCoachSincePrecision: p.headCoach?.since?.precision ?? null,
      officialWebsite: p.officialWebsite,
      checkedAt,
    };
    await ctx.db.clubProfile.upsert({ where: { clubId: c.id }, create: { ...data, clubId: c.id }, update: data });
    const missing = [!p.founded && "창단", !p.stadium && "경기장", !p.headCoach && "현재 감독"].filter(Boolean);
    if (missing.length) ctx.log.warn("club-profile", `${c.shortName}: 위키데이터에 ${missing.join("·")} 없음 → 정보 없음`);
    ctx.log.info(
      "club-profile",
      `${c.shortName}: 창단 ${p.founded?.date.toISOString().slice(0, 4) ?? "-"} / 경기장 ${p.stadium?.nameEn ?? "-"} (${p.stadium?.capacity ?? "-"}) / 감독 ${p.headCoach?.nameEn ?? "-"}`,
    );
    ctx.log.count("clubProfiles");
  }
}

// ---------------------------------------------------------------- 경기 일정

export async function syncFixtures(ctx: Ctx, clubIdByFpl: Map<number, number>, opts: { force?: boolean } = {}) {
  const { data: fixtures } = await ctx.fpl.fixtures(opts);
  let saved = 0;
  let skipped = 0;
  for (const f of fixtures) {
    const home = clubIdByFpl.get(f.team_h);
    const away = clubIdByFpl.get(f.team_a);
    if (!f.kickoff_time || !home || !away) {
      skipped++;
      continue;
    }
    const data = {
      date: new Date(f.kickoff_time),
      gameweek: f.event,
      homeClubId: home,
      awayClubId: away,
      homeScore: f.team_h_score,
      awayScore: f.team_a_score,
      finished: f.finished,
    };
    await ctx.db.match.upsert({ where: { fplFixtureId: f.id }, create: { ...data, fplFixtureId: f.id }, update: data });
    saved++;
  }
  if (skipped) ctx.log.info("fixtures", `킥오프 미정 등으로 ${skipped}경기 건너뜀`);
  ctx.log.info("fixtures", `${saved}경기 저장`);
  return fixtures;
}

// ---------------------------------------------------------------- 선수 ID 매칭

export interface IdentityOutcome {
  element: FplElement;
  result: MatchResult;
  /** 매칭된 경우 reep·위키데이터의 영어 표시 이름 (예: "David Raya"). 슬러그·nameEn 에 쓴다. */
  displayName: string | null;
}

export async function resolveIdentities(ctx: Ctx, targets: FplElement[], clubQidByFplTeam: Map<number, string | null>) {
  const reepFile = await downloadReepPeople(ctx.http);
  ctx.log.info("identity", `reep people.csv ${reepFile.cached ? "캐시 사용" : "내려받음"}`);
  const reep = await findPeopleByOptaNumeric(reepFile.file, new Set(targets.map((t) => t.code)));

  const identities: FplIdentity[] = targets.map((e) => ({
    fplId: e.id,
    fplCode: e.code,
    firstName: e.first_name,
    secondName: e.second_name,
    webName: e.web_name,
    birthDate: e.birth_date ?? null,
    clubQid: clubQidByFplTeam.get(e.team) ?? null,
  }));

  // reep 에 위키데이터 QID 가 없는 선수만 위키데이터 생년월일 후보 검색 (질의 최소화)
  const needFallback = identities.filter((i) => !(reep.get(i.fplCode) ?? []).some((p) => p.wikidataQid));
  let candidates: WikidataCandidate[] = [];
  const dobs = needFallback.map((i) => i.birthDate).filter((d): d is string => !!d);
  if (dobs.length) {
    try {
      candidates = await ctx.wikidata.candidatesByBirthDate(dobs);
    } catch (err) {
      ctx.log.warn("identity", `위키데이터 후보 검색 실패: ${String(err)}`);
    }
  }

  const outcomes: IdentityOutcome[] = targets.map((e, i) => {
    const result = matchPlayer(identities[i], reep.get(e.code), candidates);
    let displayName: string | null = null;
    if (result.status === "matched") {
      displayName =
        result.method === "reep-opta"
          ? ((reep.get(e.code) ?? []).find((p) => p.wikidataQid === result.qid)?.name ?? null)
          : (candidates.find((c) => c.qid === result.qid)?.labelEn ?? null);
    }
    return { element: e, result, displayName };
  });

  // 대체 매칭으로 찾은 선수는 QID 로 reep 에서 API-Football id 를 다시 찾는다
  const needAf = outcomes.filter((o) => o.result.status === "matched" && o.result.apiFootballId === null);
  if (needAf.length) {
    const byQid = await findPeopleByWikidata(
      reepFile.file,
      new Set(needAf.map((o) => (o.result as Extract<MatchResult, { status: "matched" }>).qid)),
    );
    for (const o of needAf) {
      const r = o.result as Extract<MatchResult, { status: "matched" }>;
      const ids = [...new Set((byQid.get(r.qid) ?? []).map((p) => p.apiFootballId).filter((x): x is number => x !== null))];
      if (ids.length === 1) r.apiFootballId = ids[0];
    }
  }

  for (const o of outcomes) {
    if (o.result.status === "matched") ctx.log.count(`match:${o.result.method}`);
    else {
      ctx.log.count("match:failed");
      ctx.log.warn("identity", `매칭 실패: ${o.element.web_name} (FPL ${o.element.id}) — ${o.result.reason}`);
    }
  }
  return outcomes;
}

// ---------------------------------------------------------------- 선수 행

export async function upsertPlayers(ctx: Ctx, outcomes: IdentityOutcome[], clubIdByFpl: Map<number, number>) {
  const players: { id: number; fplId: number; slug: string }[] = [];
  for (const { element: e, result, displayName: matchedName } of outcomes) {
    const qid = result.status === "matched" ? result.qid : null;
    const displayName = matchedName || `${e.first_name} ${e.second_name}`;
    const data = {
      nameEn: displayName,
      fplCode: e.code,
      birthDate: parseIsoDate(e.birth_date),
      position: positionFromElementType(e.element_type) as Position,
      currentClubId: clubIdByFpl.get(e.team) ?? null,
      fplStatus: e.status,
      wikidataQid: qid,
      apiFootballId: result.status === "matched" ? result.apiFootballId : null,
    };
    const existing = await ctx.db.player.findUnique({ where: { fplId: e.id } });
    let row;
    if (existing) {
      // 슬러그는 한 번 정하면 바꾸지 않는다 (URL 고정). 이미 연결된 ID 는 새 결과가 비어도 지우지 않는다.
      row = await ctx.db.player.update({
        where: { id: existing.id },
        data: {
          ...data,
          wikidataQid: data.wikidataQid ?? existing.wikidataQid,
          apiFootballId: data.apiFootballId ?? existing.apiFootballId,
        },
      });
    } else {
      let slug = slugify(displayName);
      if (await ctx.db.player.findUnique({ where: { slug } })) slug = `${slug}-${e.id}`;
      row = await ctx.db.player.create({ data: { ...data, slug, fplId: e.id } });
    }
    players.push({ id: row.id, fplId: e.id, slug: row.slug });
  }
  ctx.log.info("players", `시드 대상 ${players.length}명 저장`);
  return players;
}

// ---------------------------------------------------------------- 위키데이터 프로필 · 소속 이력

async function clubIdForWikidata(ctx: Ctx, qid: string, en: string | null, ko: string | null): Promise<number> {
  const existing = await ctx.db.club.findUnique({ where: { wikidataQid: qid } });
  if (existing) return existing.id;
  const nameEn = en ?? qid;
  const created = await ctx.db.club.create({
    data: {
      wikidataQid: qid,
      nameEn,
      nameKo: ko ?? nameEn,
      shortName: deriveShortName(nameEn),
      color: NEUTRAL_CLUB_COLOR,
    },
  });
  ctx.log.count("clubsFromWikidata");
  return created.id;
}

export async function syncWikidataProfiles(ctx: Ctx, opts: { force?: boolean; playerIds?: number[] } = {}) {
  const players = await ctx.db.player.findMany({
    where: { wikidataQid: { not: null }, ...(opts.playerIds ? { id: { in: opts.playerIds } } : {}) },
  });
  if (players.length === 0) return { details: new Map(), photosWanted: new Map<number, string>() };
  const qids = players.map((p) => p.wikidataQid!);
  const details = await ctx.wikidata.playerDetails(qids, opts);
  const careers = await ctx.wikidata.careers(qids, opts);
  const photosWanted = new Map<number, string>();

  for (const p of players) {
    const d = details.get(p.wikidataQid!);
    if (!d) {
      ctx.log.warn("wikidata", `${p.slug}: 위키데이터 항목을 찾지 못함 (${p.wikidataQid})`);
      continue;
    }
    // 생년월일: FPL 값과 다르면 FPL 을 유지하고 경고 (커뮤니티 편집 오류 가능)
    if (d.birthDate && p.birthDate && d.birthDate.getTime() !== p.birthDate.getTime()) {
      ctx.log.warn("wikidata", `${p.slug}: 생년월일 불일치 FPL ${p.birthDate.toISOString().slice(0, 10)} / 위키데이터 ${d.birthDate.toISOString().slice(0, 10)} → FPL 값 유지`);
    }
    const nationality = d.nationalities.map((n) => n.ko ?? n.en).filter(Boolean).join(", ") || null;
    // 대표팀 기준 국적: 성인 국가대표팀(P54). 없으면 null → 화면은 시민권 nationality 로 대체
    const nt = seniorNationalTeam(careers.get(p.wikidataQid!) ?? []);
    if (!nt) ctx.log.count("noSeniorNationalTeam");
    const positionDetail = [...new Set(d.positions.map(positionLabelKo).filter(Boolean))].join(", ") || null;
    await ctx.db.player.update({
      where: { id: p.id },
      data: {
        nameKo: d.labelKo ?? p.nameKo,
        nameEn: d.labelEn ?? p.nameEn,
        birthDate: p.birthDate ?? d.birthDate,
        nationality: nationality ?? p.nationality,
        nationalTeam: nt ? (nt.nameKo ?? nt.nameEn) : null,
        nationalTeamQid: nt?.qid ?? null,
        positionDetail: positionDetail ?? p.positionDetail,
        foot: d.foot ?? p.foot,
      },
    });
    if (!d.labelKo) ctx.log.count("noKoreanName");
    if (d.imageFile) photosWanted.set(p.id, d.imageFile);

    const career = (careers.get(p.wikidataQid!) ?? []).filter((c) => !c.isNationalTeam);
    const stints = [];
    for (const c of career) {
      stints.push({
        playerId: p.id,
        clubId: await clubIdForWikidata(ctx, c.clubQid, c.clubEn, c.clubKo),
        startDate: c.start?.date ?? null,
        startPrecision: c.start?.precision ?? null,
        endDate: c.end?.date ?? null,
        endPrecision: c.end?.precision ?? null,
        type: c.isLoan ? ("LOAN" as const) : ("PERMANENT" as const),
        source: "wikidata",
      });
    }
    await ctx.db.$transaction([
      ctx.db.careerStint.deleteMany({ where: { playerId: p.id, source: "wikidata" } }),
      ctx.db.careerStint.createMany({ data: stints }),
    ]);
    if (stints.length === 0) ctx.log.warn("wikidata", `${p.slug}: 소속 이력(P54) 없음`);
    ctx.log.count("careerStints", stints.length);
  }
  return { details, photosWanted };
}

// ---------------------------------------------------------------- 사진

export async function syncPhotos(ctx: Ctx, photosWanted: Map<number, string>, opts: { force?: boolean } = {}) {
  const players = await ctx.db.player.findMany({ select: { id: true, slug: true } });
  const slugById = new Map(players.map((p) => [p.id, p.slug]));
  const files = [...new Set(photosWanted.values())];
  const info = files.length ? await ctx.commons.imageInfo(files, opts) : new Map();
  const checkedAt = new Date();
  const misses: { playerId: number; reason: string }[] = [];
  // 운영자가 내린 사진은 갱신·삭제하지 않는다 (Phase 9 보충: 삭제 요청 대응, 되돌리기는 운영자만)
  const takenDown = new Set((await ctx.db.photo.findMany({ where: { takenDownAt: { not: null } }, select: { playerId: true } })).map((p) => p.playerId));
  for (const [playerId, file] of photosWanted) {
    if (takenDown.has(playerId)) {
      ctx.log.info("photos", `${slugById.get(playerId)}: 운영자가 내린 사진 → 건너뜀`);
      continue;
    }
    const r = info.get(file);
    if (!r || "rejected" in r) {
      const reason =
        !r || r.rejected === "missing"
          ? `커먼즈에 파일 없음: ${file}`
          : r.rejected === "license"
            ? `허용되지 않은 라이선스(${r.license ?? "표기 없음"}): ${file}`
            : `촬영자 정보 없음: ${file}`;
      misses.push({ playerId, reason });
      // 기존 사진이 있어도 라이선스가 바뀌었을 수 있으므로 지운다 → 이니셜 아바타
      await ctx.db.photo.deleteMany({ where: { playerId, takenDownAt: null } });
      ctx.log.warn("photos", `${slugById.get(playerId)}: ${reason} → 이니셜 아바타`);
      continue;
    }
    await upsertPhoto(ctx.db, { playerId, ...r.photo, checkedAt });
    ctx.log.count("photos");
  }
  return misses;
}

// ---------------------------------------------------------------- 경기별 기록 (FPL element-summary)

export function fplMatchStatRow(h: FplHistoryRow) {
  return {
    minutes: h.minutes,
    goals: h.goals_scored,
    assists: h.assists,
    xg: h.expected_goals,
    xa: h.expected_assists,
    yellowCards: h.yellow_cards,
    redCards: h.red_cards,
    shots: null,
    wasHome: h.was_home,
    extra: JSON.stringify({
      starts: h.starts,
      saves: h.saves,
      cleanSheets: h.clean_sheets,
      goalsConceded: h.goals_conceded,
      tackles: h.tackles,
      recoveries: h.recoveries,
      clearancesBlocksInterceptions: h.clearances_blocks_interceptions,
      defensiveContribution: h.defensive_contribution,
      bonus: h.bonus,
    }),
  };
}

/**
 * 경기별 기록이 어느 팀으로 뛴 것인지. FPL 의 was_home 과 경기의 홈·원정 구단으로 정한다.
 * opponent_team 이 경기 상대와 맞지 않으면(데이터 불일치) null 을 돌려 저장하지 않는다.
 */
export function matchStatTeams(
  h: Pick<FplHistoryRow, "was_home" | "opponent_team">,
  match: { homeClubId: number; awayClubId: number },
  clubIdByFpl: Map<number, number>,
): { clubId: number; opponentClubId: number } | null {
  const clubId = h.was_home ? match.homeClubId : match.awayClubId;
  const opponentClubId = h.was_home ? match.awayClubId : match.homeClubId;
  return clubIdByFpl.get(h.opponent_team) === opponentClubId ? { clubId, opponentClubId } : null;
}

/** history_past 한 줄 → PlayerSeasonHistory 행. FPL 이 그 시즌에 집계하지 않은 지표는 0 대신 null. */
export function seasonHistoryRow(h: FplHistoryPastRow) {
  const s = h.season_name;
  const expected = seasonAtLeast(s, FPL_METRIC_FIRST_SEASON.expected);
  const detail = seasonAtLeast(s, FPL_METRIC_FIRST_SEASON.defensiveDetail);
  return {
    season: s,
    source: "fpl",
    fplCode: h.element_code,
    minutes: h.minutes,
    starts: seasonAtLeast(s, FPL_METRIC_FIRST_SEASON.starts) ? h.starts : null,
    goals: h.goals_scored,
    assists: h.assists,
    xg: expected ? h.expected_goals : null,
    xa: expected ? h.expected_assists : null,
    xgi: expected ? h.expected_goal_involvements : null,
    cleanSheets: h.clean_sheets,
    goalsConceded: h.goals_conceded,
    ownGoals: h.own_goals,
    penaltiesSaved: h.penalties_saved,
    penaltiesMissed: h.penalties_missed,
    yellowCards: h.yellow_cards,
    redCards: h.red_cards,
    saves: h.saves,
    bonus: h.bonus,
    totalPoints: h.total_points,
    tackles: detail ? h.tackles : null,
    recoveries: detail ? h.recoveries : null,
    clearancesBlocksInterceptions: detail ? h.clearances_blocks_interceptions : null,
    defensiveContribution: seasonAtLeast(s, FPL_METRIC_FIRST_SEASON.defensiveContribution) ? h.defensive_contribution : null,
  };
}

/**
 * 시드 선수의 element-summary 한 번으로 (1) 이번 시즌 경기별 기록 (2) 지난 시즌 합계(history_past)를 저장한다.
 * 추가 호출 없음.
 */
export async function syncPlayerHistories(ctx: Ctx, players: { id: number; fplId: number; slug: string }[], opts: { force?: boolean } = {}) {
  const matchByFixture = new Map(
    (
      await ctx.db.match.findMany({
        where: { fplFixtureId: { not: null } },
        select: { id: true, fplFixtureId: true, homeClubId: true, awayClubId: true },
      })
    ).map((m) => [m.fplFixtureId!, m]),
  );
  const clubIdByFpl = new Map(
    (await ctx.db.club.findMany({ where: { fplTeamId: { not: null } }, select: { id: true, fplTeamId: true } })).map((c) => [
      c.fplTeamId!,
      c.id,
    ]),
  );
  let rows = 0;
  let pastRows = 0;
  let teamMismatch = 0;
  for (const p of players) {
    try {
      const { data } = await ctx.fpl.elementSummary(p.fplId, opts);
      for (const h of data.history) {
        const match = matchByFixture.get(h.fixture);
        if (!match) {
          ctx.log.warn("history", `${p.slug}: 경기 ${h.fixture} 가 Match 에 없음`);
          continue;
        }
        const teams = matchStatTeams(h, match, clubIdByFpl);
        if (!teams) {
          teamMismatch++;
          ctx.log.warn("history", `${p.slug}: 경기 ${h.fixture} 상대 팀(${h.opponent_team})이 경기 정보와 다름 → 팀 정보 비워 둠`);
        }
        const row = { ...fplMatchStatRow(h), clubId: teams?.clubId ?? null, opponentClubId: teams?.opponentClubId ?? null };
        await ctx.db.playerMatchStat.upsert({
          where: { playerId_matchId_source: { playerId: p.id, matchId: match.id, source: "fpl" } },
          create: { ...row, playerId: p.id, matchId: match.id, source: "fpl" },
          update: row,
        });
        rows++;
      }
      for (const h of data.history_past) {
        const row = seasonHistoryRow(h);
        await ctx.db.playerSeasonHistory.upsert({
          where: { playerId_season_source: { playerId: p.id, season: row.season, source: row.source } },
          create: { ...row, playerId: p.id },
          update: row,
        });
        pastRows++;
      }
    } catch (err) {
      ctx.log.error("history", `${p.slug}: element-summary 실패 — ${String(err)}`);
      ctx.log.count("historyFailures");
    }
  }
  ctx.log.info("history", `경기별 기록 ${rows}행, 지난 시즌 합계 ${pastRows}행 저장 (${players.length}명)`);
  ctx.log.count("matchStatRows", rows);
  ctx.log.count("seasonHistoryRows", pastRows);
  if (teamMismatch) ctx.log.count("matchStatTeamMismatch", teamMismatch);
}

// ---------------------------------------------------------------- API-Football (키가 있을 때만)

export async function syncApiFootball(ctx: Ctx, season: string, targetClubIds: number[], opts: { onlyMatchIds?: number[] } = {}) {
  if (!ctx.apiFootball) {
    ctx.log.warn("api-football", "API_FOOTBALL_KEY 없음 → API-Football 단계 건너뜀 (모듈·예산 관리·테스트는 준비됨)");
    ctx.log.count("apiFootballSkipped");
    return;
  }
  const af = ctx.apiFootball;
  const seasonYear = Number(season.slice(0, 4));

  // 구단 API-Football 팀 ID 를 reep teams.csv 에서 채운다 (호출 예산 소모 없음)
  const clubs = await ctx.db.club.findMany({ where: { fplTeamId: { not: null } } });
  const missing = clubs.filter((c) => !c.apiFootballTeamId && c.wikidataQid);
  if (missing.length) {
    const teams = await downloadReepTeams(ctx.http);
    const ids = await findTeamApiFootballIds(teams.file, new Set(missing.map((c) => c.wikidataQid!)));
    for (const c of missing) {
      const id = ids.get(c.wikidataQid!);
      if (id) await ctx.db.club.update({ where: { id: c.id }, data: { apiFootballTeamId: id } });
      else ctx.log.warn("api-football", `${c.nameEn}: reep 에서 API-Football 팀 ID 못 찾음`);
    }
  }
  const clubByAf = new Map(
    (await ctx.db.club.findMany({ where: { apiFootballTeamId: { not: null } } })).map((c) => [c.apiFootballTeamId!, c]),
  );
  const players = await ctx.db.player.findMany({ where: { apiFootballId: { not: null } } });
  const playerByAf = new Map(players.map((p) => [p.apiFootballId!, p]));

  const tasks: QueueTask[] = [];
  // 우선순위 0: 대상 구단 경기 목록 → Match.apiFootballFixtureId 연결
  for (const club of clubs.filter((c) => targetClubIds.includes(c.id) && c.apiFootballTeamId)) {
    tasks.push({
      key: `fixtures:${club.shortName}`,
      priority: 0,
      run: async () => {
        for (const f of await af.teamFixtures(club.apiFootballTeamId!, seasonYear)) {
          const home = clubByAf.get(f.teams.home.id);
          const away = clubByAf.get(f.teams.away.id);
          if (!home || !away) continue;
          const day = new Date(f.fixture.date);
          const from = new Date(day.getTime() - 12 * 3600_000);
          const to = new Date(day.getTime() + 12 * 3600_000);
          const m = await ctx.db.match.findFirst({ where: { homeClubId: home.id, awayClubId: away.id, date: { gte: from, lte: to } } });
          if (m && m.apiFootballFixtureId !== f.fixture.id) {
            await ctx.db.match.update({ where: { id: m.id }, data: { apiFootballFixtureId: f.fixture.id } });
          }
        }
      },
    });
  }
  // 우선순위 1: 끝난 경기 선수 기록 (최근 경기부터, 아직 api-football 기록이 없는 경기만)
  const runFixturePlayers = async () => {
    const matches = await ctx.db.match.findMany({
      where: {
        finished: true,
        apiFootballFixtureId: { not: null },
        OR: [{ homeClubId: { in: targetClubIds } }, { awayClubId: { in: targetClubIds } }],
        ...(opts.onlyMatchIds ? { id: { in: opts.onlyMatchIds } } : {}),
        stats: { none: { source: "api-football" } },
      },
      orderBy: { date: "desc" },
    });
    const sub: QueueTask[] = matches.map((m) => ({
      key: `fixture-players:${m.apiFootballFixtureId}`,
      priority: 1,
      run: async () => {
        for (const line of await af.fixturePlayers(m.apiFootballFixtureId!)) {
          const p = playerByAf.get(line.apiFootballPlayerId);
          if (!p) continue; // 시드 대상 선수만 저장
          const row = {
            minutes: line.minutes,
            goals: line.goals,
            assists: line.assists,
            shots: line.shots,
            yellowCards: line.yellowCards,
            redCards: line.redCards,
            extra: JSON.stringify(line.extra),
          };
          await ctx.db.playerMatchStat.upsert({
            where: { playerId_matchId_source: { playerId: p.id, matchId: m.id, source: "api-football" } },
            create: { ...row, playerId: p.id, matchId: m.id, source: "api-football" },
            update: row,
          });
        }
      },
    }));
    return runPriorityQueue(sub, ctx.budget);
  };

  const first = await runPriorityQueue(tasks, ctx.budget);
  const second = first.deferred.length ? null : await runFixturePlayers();
  for (const r of [first, second]) {
    if (!r) continue;
    for (const f of r.failed) ctx.log.error("api-football", `${f.key} 실패: ${f.error}`);
    if (r.deferred.length) ctx.log.warn("api-football", `예산 도달로 ${r.deferred.length}건 다음 실행으로 미룸`, r.deferred);
    ctx.log.count("apiFootballCalls", r.done.length);
  }
  ctx.log.info("api-football", `오늘 사용 ${await ctx.budget.used()}/${ctx.budget.cap}회`);
}

export { BudgetExceededError };

// ---------------------------------------------------------------- docs/unmatched.md

export interface PhotoMiss {
  playerId: number;
  reason: string;
}

export async function writeUnmatchedReport(
  ctx: Ctx,
  outcomes: IdentityOutcome[],
  photoMisses: PhotoMiss[],
  teamShortById: Map<number, string>,
) {
  const failed = outcomes.filter((o) => o.result.status !== "matched");
  const fallback = outcomes.filter((o) => o.result.status === "matched" && o.result.method !== "reep-opta");
  const players = await ctx.db.player.findMany({ include: { photo: true } });
  const noAf = players.filter((p) => p.wikidataQid && !p.apiFootballId);
  const noPhoto = players.filter((p) => !p.photo);
  const missReason = new Map(photoMisses.map((m) => [m.playerId, m.reason]));

  const lines: string[] = [
    "# 매칭 실패·누락 목록",
    "",
    `> 자동 생성: \`${ctx.name}\` 실행 (${new Date().toISOString()}). 직접 고치지 말고 스크립트를 다시 돌린다.`,
    "> 매칭 규칙: ① FPL code = reep `key_opta_numeric` → 위키데이터 QID (생년월일 대조) ② 위키데이터 생년월일 + 이름 + 소속 구단(P54). 확신할 수 없으면 비워 둔다.",
    "",
    `## FPL ↔ 위키데이터 매칭 실패 (${failed.length}명)`,
    "",
  ];
  if (failed.length === 0) lines.push("없음.");
  else {
    lines.push("| FPL id | 선수 | 구단 | 생년월일 | 상태 | 이유 | 후보 QID |", "|---|---|---|---|---|---|---|");
    for (const o of failed) {
      const r = o.result as Extract<MatchResult, { status: "unmatched" | "ambiguous" }>;
      lines.push(
        `| ${o.element.id} | ${o.element.first_name} ${o.element.second_name} | ${teamShortById.get(o.element.team) ?? "?"} | ${o.element.birth_date ?? "-"} | ${r.status} | ${r.reason} | ${(r.candidates ?? []).join(", ") || "-"} |`,
      );
    }
  }
  lines.push("", `## 대체 규칙(생년월일·이름·구단)으로 매칭된 선수 (${fallback.length}명) — 사람 확인 권장`, "");
  if (fallback.length === 0) lines.push("없음.");
  else {
    lines.push("| FPL id | 선수 | 위키데이터 | 비고 |", "|---|---|---|---|");
    for (const o of fallback) {
      const r = o.result as Extract<MatchResult, { status: "matched" }>;
      lines.push(`| ${o.element.id} | ${o.element.first_name} ${o.element.second_name} | ${r.qid} | ${r.note ?? "-"} |`);
    }
  }
  lines.push("", `## 위키데이터 ↔ API-Football ID 없음 (${noAf.length}명)`, "");
  lines.push(noAf.length ? noAf.map((p) => `- ${p.nameEn} (\`${p.slug}\`, ${p.wikidataQid})`).join("\n") : "없음.");
  lines.push("", `## 사진 없음 → 이니셜 아바타 (${noPhoto.length}명)`, "");
  lines.push(
    noPhoto.length
      ? noPhoto
          .map((p) => `- ${p.nameEn} (\`${p.slug}\`): ${missReason.get(p.id) ?? (p.wikidataQid ? "위키데이터 대표 사진(P18) 없음" : "위키데이터 미매칭")}`)
          .join("\n")
      : "없음.",
  );
  lines.push("");
  await writeFile(path.resolve(process.cwd(), "docs/unmatched.md"), lines.join("\n"));
  ctx.log.info("report", `docs/unmatched.md 작성 (매칭 실패 ${failed.length}, 사진 없음 ${noPhoto.length})`);
}
