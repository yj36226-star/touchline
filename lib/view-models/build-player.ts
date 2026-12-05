// DB 원자료(PlayerDetailRecord) + 분석 결과(PlayerAnalysis) → 선수 상세 화면 모양(PlayerDetailView) 변환.
// 순수 함수. 실제 기록(FPL·위키데이터·수동 입력)은 그대로, 해석·백분위·추정치는 분석 결과만 옮긴다.
// 분석 결과가 없으면(이번 시즌 기록 없음) 분석 자리는 "정보 없음"(empty)으로 둔다.
import type { PlayerAnalysis } from "@/lib/analysis";
import {
  NO_ANALYSIS_REASON,
  buildEstimateView,
  buildKeyMetricViews,
  buildRadarView,
  buildSample,
  buildScoutingView,
  buildValueLine,
  buildValueMetricsView,
  estimateIsDraft,
  matchComments,
  toInsightView,
} from "./build-analysis";
import { empty, ready, type ClubChip, type Insight } from "./common";
import { commonsImageSrc } from "./photo";
import { clubHref } from "./club-slugs";
import {
  FOOT_LABEL,
  POSITION_LABEL,
  TRANSFER_TYPE_LABEL,
  ageOn,
  formatDate,
  formatDecimal,
  formatInt,
  formatMoneyKrw,
  formatShortDate,
  initialsOf,
  toDecimalYear,
} from "./format";
import type {
  CareerBarView,
  CareerEventView,
  SeasonStatsView,
  IssueView,
  PlayerDetailView,
  PlayerSummaryView,
  RecentMatchView,
  TransferFeeView,
  PressValuationView,
} from "./player";
import type {
  ClubRecord,
  MatchStatRecord,
  PlayerDetailRecord,
  PlayerRecord,
  StintRecord,
  TransferRecord,
  ValuationRecord,
} from "./records";

export function clubChip(club: ClubRecord | null): ClubChip | null {
  if (!club) return null;
  return { nameKo: club.nameKo, shortName: club.shortName, color: club.color, href: clubHref(club.shortName) };
}

export function buildPlayerSummary(p: PlayerRecord): PlayerSummaryView {
  return {
    slug: p.slug,
    nameKo: p.nameKo,
    nameEn: p.nameEn,
    initials: initialsOf(p.nameEn),
    club: clubChip(p.currentClub),
    positionLabel: p.positionDetail ?? POSITION_LABEL[p.position],
    photoUrl: commonsImageSrc(p.photo?.imageUrl, 120),
  };
}

export function buildPlayerDetail(rec: PlayerDetailRecord, analysis: PlayerAnalysis | null = null): PlayerDetailView {
  const { player } = rec;
  const a = analysis;
  // 나이 기준일: 데이터 스냅숏 시각 (현재 시각을 읽지 않아 페이지를 정적으로 만들 수 있다)
  const asOf = rec.season?.snapshotAt ?? null;
  const name = player.nameKo ?? player.nameEn;
  const comments = matchComments(a);
  // 상세 사진은 200px 칸(고해상도 화면 2배)이라 500px 썸네일. 커먼즈 주소가 아니면 사진 없음으로 본다.
  const photoSrc = commonsImageSrc(player.photo?.imageUrl, 500);

  return {
    profile: {
      slug: player.slug,
      nameKo: player.nameKo,
      nameEn: player.nameEn,
      initials: initialsOf(player.nameEn),
      club: clubChip(player.currentClub),
      position: player.position,
      positionLabel: POSITION_LABEL[player.position],
      positionDetail: player.positionDetail,
      age: player.birthDate && asOf ? ageOn(player.birthDate, asOf) : null,
      birthDateText: player.birthDate ? formatDate(player.birthDate) : null,
      // 국적은 대표팀 기준 우선, 없으면 시민권 (2026-12-05 사용자 결정)
      nationality: player.nationalTeam ?? player.nationality,
      nationalityBasis: player.nationalTeam ? "national-team" : player.nationality ? "citizenship" : null,
      footLabel: player.foot ? FOOT_LABEL[player.foot] : null,
      photo:
        player.photo && photoSrc
        ? {
            imageUrl: photoSrc,
            author: player.photo.author,
            license: player.photo.license,
            licenseUrl: player.photo.licenseUrl,
            sourcePageUrl: player.photo.sourcePageUrl,
          }
        : null,
      summary: a ? ready(toInsightView(a.insights.headline)) : empty(NO_ANALYSIS_REASON),
    },
    value: {
      latestTransfer: latestTransfer(rec.transfers),
      estimate: buildEstimateView(a),
      estimateDraft: estimateIsDraft(a),
      press: latestPress(rec.valuations),
    },
    sample: buildSample(rec, a),
    seasonStats: buildSeasonStats(rec),
    keyMetrics: buildKeyMetricViews(player.position, a),
    extraInsights: a ? a.insights.extra.map(toInsightView) : [],
    recentForm: a ? ready(toInsightView(a.form.insight)) : empty(NO_ANALYSIS_REASON),
    career: {
      events: buildCareerEvents(rec.stints, rec.transfers),
      bars: buildCareerBars(rec.stints),
      valueLine: buildValueLine(rec.valuations),
      untilYear: asOf ? toDecimalYear(asOf) : null,
      sourceNote: "소속 이력: 위키데이터(커뮤니티 편집, 오류 가능) · 이적: 구단 공식 발표 등 출처 링크",
    },
    radar: buildRadarView(a, name),
    scouting: buildScoutingView(a),
    valueMetrics: buildValueMetricsView(a),
    issues: rec.issues
      .slice()
      .sort((x, y) => y.date.getTime() - x.date.getTime())
      .map(
        (i): IssueView => ({
          dateText: formatDate(i.date),
          title: i.title,
          summary: i.summary,
          status: i.status,
          statusLabel: i.status === "ongoing" ? "진행 중" : "종결",
          outcome: i.outcome,
          source: { url: i.sourceUrl, name: i.sourceName },
        }),
      ),
    recentMatches: rec.matchStats.slice(0, 5).map((s) => {
      const comment: Insight | undefined = comments.get(s.matchId);
      return {
        ...buildRecentMatch(s, player.currentClubId),
        comment: comment ? ready(comment) : empty(a ? "한 줄 평 없음" : NO_ANALYSIS_REASON),
      };
    }),
    dataAsOfText: asOf ? `${formatDate(asOf)} FPL 데이터 기준` : null,
  };
}

function latestTransfer(transfers: TransferRecord[]): TransferFeeView | null {
  const t = transfers.slice().sort((a, b) => b.date.getTime() - a.date.getTime())[0];
  if (!t) return null;
  const money = t.fee !== null ? formatMoneyKrw(t.fee, t.currency) : null;
  return {
    feeText: money?.text ?? null,
    fxNote: money?.fxNote ?? null,
    originalText: money?.originalText ?? null,
    dateText: formatDate(t.date),
    typeLabel: TRANSFER_TYPE_LABEL[t.type],
    fromClub: t.fromClub?.nameKo ?? null,
    toClub: t.toClub?.nameKo ?? null,
    source: { url: t.sourceUrl, name: t.sourceName },
  };
}

function latestPress(valuations: ValuationRecord[]): PressValuationView | null {
  const v = valuations
    .filter((x) => x.type === "press" && x.amount !== null && x.sourceUrl)
    .sort((a, b) => b.asOf.getTime() - a.asOf.getTime())[0];
  if (!v || v.amount === null || !v.sourceUrl) return null;
  const money = formatMoneyKrw(v.amount, v.currency);
  return {
    amountText: money.text,
    fxNote: money.fxNote,
    originalText: money.originalText,
    asOfText: formatDate(v.asOf),
    source: { url: v.sourceUrl, name: v.sourceName ?? "출처" },
  };
}

/** 이번 시즌 누적 기록 → 첫 화면 시즌 타일. 포지션마다 보여 줄 줄만 고른다 (값은 FPL 기록 그대로) */
export function buildSeasonStats(rec: PlayerDetailRecord): SeasonStatsView | null {
  const s = rec.season;
  if (!s) return null;
  const pos = rec.player.position;
  const rows: SeasonStatsView["rows"] = [
    { label: "출전", value: `${formatInt(s.minutes)}분` },
    { label: "선발", value: `${formatInt(s.starts)}경기` },
  ];
  if (pos === "GK") {
    rows.push(
      { label: "무실점", termKey: "clean-sheet", value: `${formatInt(s.cleanSheets)}경기` },
      { label: "선방", value: formatInt(s.saves) },
      { label: "실점", value: formatInt(s.goalsConceded) },
    );
  } else {
    rows.push(
      { label: "득점 · 도움", value: `${s.goals} · ${s.assists}` },
      { label: "xG", termKey: "xg", value: formatDecimal(s.xg, 2) ?? "-" },
      { label: "xA", termKey: "xa", value: formatDecimal(s.xa, 2) ?? "-" },
    );
    if (pos === "DEF") rows.push({ label: "무실점", termKey: "clean-sheet", value: `${formatInt(s.cleanSheets)}경기` });
    else rows.push({ label: "xGI", value: formatDecimal(s.xgi, 2) ?? "-" });
  }
  rows.push({ label: "경고 · 퇴장", value: `${s.yellowCards} · ${s.redCards}` });
  return { season: s.season, appearancesText: `${formatInt(rec.appearances)}경기 출전`, rows };
}

/** 소속 이력 → 구단별 가로 막대. 바로 이어지는 같은 구단 완전 소속은 하나로 합친다 (buildCareerEvents 와 같은 규칙) */
export function buildCareerBars(stints: StintRecord[]): CareerBarView[] {
  const sorted = stints
    .filter((s): s is StintRecord & { startDate: Date } => s.startDate !== null)
    .sort((a, b) => a.startDate.getTime() - b.startDate.getTime());
  const bars: (CareerBarView & { endDate: Date | null; endPrecision: number | null; startLabel: string })[] = [];
  for (const s of sorted) {
    const last = bars[bars.length - 1];
    const kind = s.type === "LOAN" ? "loan" : "permanent";
    if (
      last &&
      last.kind === "permanent" &&
      kind === "permanent" &&
      last.club === s.club.nameKo &&
      last.endDate !== null &&
      last.endDate.getTime() === s.startDate.getTime()
    ) {
      last.endDate = s.endDate;
      last.endPrecision = s.endPrecision;
      last.end = s.endDate ? toDecimalYear(s.endDate, s.endPrecision) : null;
      continue;
    }
    bars.push({
      club: s.club.nameKo,
      kind,
      start: toDecimalYear(s.startDate, s.startPrecision),
      end: s.endDate ? toDecimalYear(s.endDate, s.endPrecision) : null,
      periodText: "",
      endDate: s.endDate,
      endPrecision: s.endPrecision,
      startLabel: formatDate(s.startDate, s.startPrecision),
    });
  }
  return bars.map(({ endDate, endPrecision, startLabel, ...b }) => ({
    ...b,
    periodText: `${startLabel} ~ ${endDate ? formatDate(endDate, endPrecision) : "현재"}`,
  }));
}

/**
 * 소속 이력 → 사건 목록.
 * 위키데이터는 같은 구단의 유스·1군 계약을 나눠 적는 경우가 있어,
 * 바로 이어지는 같은 구단 완전 소속은 하나로 합친다.
 */
export function buildCareerEvents(stints: StintRecord[], transfers: TransferRecord[]): CareerEventView[] {
  const sorted = stints
    .filter((s): s is StintRecord & { startDate: Date } => s.startDate !== null)
    .sort((a, b) => a.startDate.getTime() - b.startDate.getTime());

  const events: CareerEventView[] = [];
  let prev: (StintRecord & { startDate: Date }) | null = null;
  for (const s of sorted) {
    const continues =
      prev &&
      prev.type === "PERMANENT" &&
      s.type === "PERMANENT" &&
      prev.club.nameEn === s.club.nameEn &&
      prev.endDate !== null &&
      prev.endDate.getTime() === s.startDate.getTime();
    if (!continues) {
      const isLoan = s.type === "LOAN";
      events.push({
        kind: isLoan ? "loan" : "join",
        kindLabel: isLoan ? "임대" : "입단",
        year: toDecimalYear(s.startDate, s.startPrecision),
        dateText: formatDate(s.startDate, s.startPrecision),
        title: `${s.club.nameKo} ${isLoan ? "임대" : "입단"}`,
        detail: s.endDate ? `~ ${formatDate(s.endDate, s.endPrecision)}` : "현재 소속",
      });
    }
    prev = s;
  }

  for (const t of transfers) {
    const route = [t.fromClub?.nameKo, t.toClub?.nameKo].filter(Boolean).join(" → ");
    events.push({
      kind: "transfer",
      kindLabel: TRANSFER_TYPE_LABEL[t.type],
      year: toDecimalYear(t.date),
      dateText: formatDate(t.date),
      title: route ? `${route} ${TRANSFER_TYPE_LABEL[t.type]}` : TRANSFER_TYPE_LABEL[t.type],
      detail: t.fee !== null ? `이적료 ${formatMoneyKrw(t.fee, t.currency).text}` : "이적료 비공개",
      source: { url: t.sourceUrl, name: t.sourceName },
    });
  }

  return events.sort((a, b) => a.year - b.year);
}

export function buildRecentMatch(s: MatchStatRecord, clubId: number | null): Omit<RecentMatchView, "comment"> {
  const m = s.match;
  // 홈/원정: data 가 경기마다 남긴 was_home 이 있으면 그것을, 없으면 현재 소속 구단으로 판단한다.
  // 시즌 중 이적한 선수는 이전 구단 경기도 홈/원정·결과가 맞게 나온다.
  const wasHome = s.wasHome ?? null;
  const isHome = wasHome !== null ? wasHome : clubId !== null && m.homeClubId === clubId;
  const isAway = wasHome !== null ? !wasHome : clubId !== null && m.awayClubId === clubId;
  const known = isHome || isAway;
  const scored = m.homeScore !== null && m.awayScore !== null;
  const opponentName = s.opponentClub?.nameKo ?? (isHome ? m.awayClub.nameKo : m.homeClub.nameKo);

  let resultText: string | null = null;
  let resultKind: RecentMatchView["resultKind"] = null;
  if (m.finished && scored) {
    const home = m.homeScore as number;
    const away = m.awayScore as number;
    if (known) {
      const ours = isHome ? home : away;
      const theirs = isHome ? away : home;
      resultKind = ours > theirs ? "W" : ours < theirs ? "L" : "D";
      resultText = `${resultKind === "W" ? "승" : resultKind === "L" ? "패" : "무"} ${ours}–${theirs}`;
    } else {
      resultText = `${home}–${away}`;
    }
  }

  return {
    dateText: formatShortDate(m.date),
    opponent: known ? opponentName : `${m.homeClub.nameKo} vs ${m.awayClub.nameKo}`,
    venueLabel: known ? (isHome ? "홈" : "원정") : null,
    resultText,
    resultKind,
    minutes: s.minutes,
    goals: s.goals,
    assists: s.assists,
    shots: s.shots,
    xgText: formatDecimal(s.xg, 2),
  };
}
