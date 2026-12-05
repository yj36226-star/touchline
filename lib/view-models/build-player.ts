// DB 원자료(PlayerDetailRecord) → 선수 상세 화면 모양(PlayerDetailView) 변환.
// 순수 함수. 분석 결과는 아직 없으므로(analysis 병렬 작업 중) 분석 자리는 PENDING 으로 둔다.
// 실제 기록(FPL·위키데이터·수동 입력)만 값으로 채우고, 해석·백분위·추정치는 만들지 않는다.
import { PENDING, type Analysis, type ClubChip } from "./common";
import {
  FOOT_LABEL,
  POSITION_LABEL,
  TRANSFER_TYPE_LABEL,
  ageOn,
  formatDate,
  formatDecimal,
  formatInt,
  formatMoney,
  formatMoneyRange,
  formatShortDate,
  initialsOf,
  toDecimalYear,
} from "./format";
import type {
  CareerEventView,
  EstimatedValueView,
  IssueView,
  KeyMetricView,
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

/** 추정가치 계산 방법 안내 위치. analysis 의 공개 문서 경로가 정해지면 바꾼다. */
export const ESTIMATE_METHOD_URL = "/glossary#estimated-value";

export function clubChip(club: ClubRecord | null): ClubChip | null {
  if (!club) return null;
  return { nameKo: club.nameKo, shortName: club.shortName, color: club.color };
}

export function buildPlayerSummary(p: PlayerRecord): PlayerSummaryView {
  return {
    slug: p.slug,
    nameKo: p.nameKo,
    nameEn: p.nameEn,
    initials: initialsOf(p.nameEn),
    club: clubChip(p.currentClub),
    positionLabel: p.positionDetail ?? POSITION_LABEL[p.position],
    photoUrl: p.photo?.imageUrl ?? null,
  };
}

export function buildPlayerDetail(rec: PlayerDetailRecord): PlayerDetailView {
  const { player } = rec;
  // 나이 기준일: 데이터 스냅숏 시각 (현재 시각을 읽지 않아 페이지를 정적으로 만들 수 있다)
  const asOf = rec.season?.snapshotAt ?? null;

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
      nationality: player.nationality,
      footLabel: player.foot ? FOOT_LABEL[player.foot] : null,
      photo: player.photo
        ? {
            imageUrl: player.photo.imageUrl,
            author: player.photo.author,
            license: player.photo.license,
            licenseUrl: player.photo.licenseUrl,
            sourcePageUrl: player.photo.sourcePageUrl,
          }
        : null,
      summary: PENDING,
    },
    value: {
      latestTransfer: latestTransfer(rec.transfers),
      estimate: latestEstimate(rec.valuations),
      press: latestPress(rec.valuations),
    },
    sample: {
      season: rec.season?.season ?? null,
      minutes: rec.season?.minutes ?? null,
      // 표본 부족 기준은 lib/analysis/config.ts 가 정한다. 연결 전에는 판단하지 않는다.
      insufficient: null,
    },
    keyMetrics: buildKeyMetrics(rec),
    career: {
      events: buildCareerEvents(rec.stints, rec.transfers),
      valueLine: PENDING,
      untilYear: asOf ? toDecimalYear(asOf) : null,
      sourceNote: "소속 이력: 위키데이터(커뮤니티 편집, 오류 가능) · 이적: 구단 공식 발표 등 출처 링크",
    },
    radar: PENDING,
    scouting: PENDING,
    valueMetrics: PENDING,
    issues: rec.issues
      .slice()
      .sort((a, b) => b.date.getTime() - a.date.getTime())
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
    recentMatches: rec.recentStats.slice(0, 5).map((s) => buildRecentMatch(s, player.currentClubId)),
    dataAsOfText: asOf ? `${formatDate(asOf)} FPL 데이터 기준` : null,
  };
}

function latestTransfer(transfers: TransferRecord[]): TransferFeeView | null {
  const t = transfers.slice().sort((a, b) => b.date.getTime() - a.date.getTime())[0];
  if (!t) return null;
  return {
    feeText: t.fee !== null ? formatMoney(t.fee, t.currency) : null,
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
  return {
    amountText: formatMoney(v.amount, v.currency),
    asOfText: formatDate(v.asOf),
    source: { url: v.sourceUrl, name: v.sourceName ?? "출처" },
  };
}

function latestEstimate(valuations: ValuationRecord[]): Analysis<EstimatedValueView> {
  const v = valuations
    .filter((x) => x.type === "estimate" && x.amountLow !== null && x.amountHigh !== null && x.calcVersion)
    .sort((a, b) => b.asOf.getTime() - a.asOf.getTime())[0];
  if (!v || v.amountLow === null || v.amountHigh === null || !v.calcVersion) return PENDING;
  return {
    status: "ready",
    data: {
      rangeText: formatMoneyRange(v.amountLow, v.amountHigh, v.currency),
      asOfText: formatDate(v.asOf),
      calcVersion: v.calcVersion,
      // 사용자 승인 여부는 analysis 플래그로 받는다. 받기 전까지는 안전하게 "시안"으로 표시.
      isDraft: true,
      methodUrl: ESTIMATE_METHOD_URL,
      inputsSummary: "나이·출전시간·공격포인트·xG·계약기간·최근 이적료 기준",
    },
  };
}

function buildKeyMetrics(rec: PlayerDetailRecord): KeyMetricView[] {
  const s = rec.season;
  const apps = rec.appearances;
  const metric = (m: Omit<KeyMetricView, "percentile" | "insight">): KeyMetricView => ({
    ...m,
    percentile: PENDING,
    insight: PENDING,
  });
  const minutesCard = metric({
    key: "minutes",
    label: "출전시간",
    valueText: s ? `${formatInt(s.minutes)}분` : null,
    detail: s ? `${formatInt(apps)}경기 출전 · 선발 ${formatInt(s.starts)}회` : undefined,
  });

  if (rec.player.position === "GK") {
    return [
      minutesCard,
      metric({ key: "saves", label: "선방", valueText: s ? formatInt(s.saves) : null }),
      metric({ key: "clean_sheets", label: "클린시트", termKey: "clean-sheet", valueText: s ? formatInt(s.cleanSheets) : null }),
      metric({ key: "goals_conceded", label: "실점", valueText: s ? formatInt(s.goalsConceded) : null }),
    ];
  }
  return [
    metric({
      key: "goal_involvements",
      label: "공격포인트",
      termKey: "attacking-points",
      valueText: s ? formatInt(s.goals + s.assists) : null,
      detail: s ? `${formatInt(s.goals)}골 ${formatInt(s.assists)}도움` : undefined,
    }),
    metric({
      key: "xg",
      label: "기대득점",
      termKey: "xg",
      valueText: s ? formatDecimal(s.xg, 2) : null,
      detail: s ? `실제 득점 ${formatInt(s.goals)}` : undefined,
    }),
    metric({
      key: "xa",
      label: "기대도움",
      termKey: "xa",
      valueText: s ? formatDecimal(s.xa, 2) : null,
      detail: s ? `실제 도움 ${formatInt(s.assists)}` : undefined,
    }),
    minutesCard,
  ];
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
      detail: t.fee !== null ? `이적료 ${formatMoney(t.fee, t.currency)}` : "이적료 비공개",
      source: { url: t.sourceUrl, name: t.sourceName },
    });
  }

  return events.sort((a, b) => a.year - b.year);
}

export function buildRecentMatch(s: MatchStatRecord, clubId: number | null): RecentMatchView {
  const m = s.match;
  const isHome = clubId !== null && m.homeClubId === clubId;
  const isAway = clubId !== null && m.awayClubId === clubId;
  const known = isHome || isAway;
  const scored = m.homeScore !== null && m.awayScore !== null;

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
    opponent: known ? (isHome ? m.awayClub.nameKo : m.homeClub.nameKo) : `${m.homeClub.nameKo} vs ${m.awayClub.nameKo}`,
    venueLabel: known ? (isHome ? "홈" : "원정") : null,
    resultText,
    resultKind,
    minutes: s.minutes,
    goals: s.goals,
    assists: s.assists,
    shots: s.shots,
    xgText: formatDecimal(s.xg, 2),
    comment: PENDING,
  };
}
