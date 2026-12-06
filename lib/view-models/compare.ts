// 선수 비교 (/compare?a=slug&b=slug) 화면 조각. 순수 함수.
// 수치·백분위·방사형 축은 lib/analysis(computePercentiles·buildRadar) 결과를 그대로 옮긴다.
// 이 파일은 해석 문장을 만들지 않는다. "더 나은 쪽"은 지표 방향(높을수록/낮을수록 좋음)에 따른 단순 대소 비교다.
import {
  METRICS,
  MIN_POOL_SIZE,
  POSITION_LABEL as ANALYSIS_POSITION_LABEL,
  buildRadar,
  comparisonPool,
  computePercentiles,
  describePool,
  formatMinutes,
  formatPercentile,
  josa,
  positionMetrics,
  type MetricPercentile,
  type PlayerPercentiles,
  type Position,
} from "@/lib/analysis";
import type { LeagueData } from "./build-analysis";
import { isoDayText } from "./build-analysis";
import { clubChip } from "./build-player";
import type { ClubChip } from "./common";
import { POSITION_LABEL, initialsOf } from "./format";
import { commonsImageSrc } from "./photo";
import type { PlayerRecord } from "./records";

export type CompareSlot = "a" | "b";

/** 고르기 목록의 선수 한 명 */
export interface CompareOption {
  slug: string;
  name: string;
  /** 검색용 영문 이름 */
  nameEn: string;
  position: Position;
  positionLabel: string;
}

/** 고르기 목록 묶음 (구단별) */
export interface CompareOptionGroup {
  label: string;
  options: CompareOption[];
}

export interface ComparePickerView {
  a: string | null;
  b: string | null;
  aGroups: CompareOptionGroup[];
  bGroups: CompareOptionGroup[];
  /** 두 번째 선수 목록을 첫 번째 선수 포지션으로 좁혔을 때 안내 */
  bFilterNote: string | null;
}

export interface CompareSideView {
  slot: CompareSlot;
  slug: string;
  name: string;
  nameEn: string;
  initials: string;
  photoUrl: string | null;
  club: ClubChip | null;
  positionLabel: string;
  minutesText: string;
  lowSample: boolean;
  /** 출전이 너무 적어 백분위를 계산하지 않음 */
  ratingWithheld: boolean;
  sampleNote: string;
}

export interface CompareCell {
  valueText: string;
  percentile: number | null;
  percentileText: string;
}

export interface CompareMetricRow {
  key: string;
  label: string;
  termKey: string;
  directionText: string;
  a: CompareCell;
  b: CompareCell;
  /** 더 나은 쪽. null = 비교하지 않음 (값 없음·평가 보류) */
  better: CompareSlot | "same" | null;
  betterText: string;
}

export interface CompareRadarAxis {
  key: string;
  label: string;
  a: number | null;
  b: number | null;
  aDisplay: string;
  bDisplay: string;
}

export interface CompareReadyView {
  kind: "ready";
  position: Position;
  positionLabel: string;
  a: CompareSideView;
  b: CompareSideView;
  metrics: CompareMetricRow[];
  radar: { axes: CompareRadarAxis[]; ariaLabel: string } | null;
  /** 표본 부족·평가 보류 선수가 있을 때 안내 */
  caution: string | null;
  basis: string[];
  /** "이어서 비교해 보기": 첫 번째 선수와 같은 포지션의 다른 선수 (이번 시즌 출전시간 순) */
  moreCompares: { href: string; label: string }[];
}

export interface CompareNoticeView {
  kind: "notice";
  /** 화면 머리말 */
  title: string;
  message: string;
  /** 이미 고른 선수 (있으면 이름·포지션을 보여 준다) */
  chosen: CompareSideView[];
  /** 안내와 함께 보여 줄 같은 포지션 선수 주소 */
  suggestions: { href: string; label: string }[];
}

export interface CompareEmptyView {
  kind: "empty";
  /** 처음 온 사람을 위한 비교 예시 (같은 포지션이고 둘 다 이번 시즌 기록이 있는 쌍만) */
  examples: { href: string; label: string; note: string }[];
}

/** 비교 첫 화면 예시 (2026-12-07 선수비교 시안). 없는 선수·다른 포지션 쌍은 걸러서 보여 준다 */
export const EXAMPLE_PAIRS: { a: string; b: string; note: string }[] = [
  { a: "florian-wirtz", b: "alexis-mac-allister", note: "같은 팀 두 미드필더" },
  { a: "florian-wirtz", b: "bradley-barcola", note: "같은 팀 미드필더 두 명" },
  { a: "bukayo-saka", b: "cole-palmer", note: "서로 다른 팀의 에이스" },
  { a: "alexander-isak", b: "viktor-gyokeres", note: "공격수 대결" },
];

export interface ComparePageView {
  picker: ComparePickerView;
  result: CompareReadyView | CompareNoticeView | CompareEmptyView;
}

const SUGGESTION_COUNT = 4;

function displayName(p: PlayerRecord): string {
  return p.nameKo ?? p.nameEn;
}

/** 주소 값 정리: 문자열 하나만, 너무 길면 버린다 */
export function readSlug(v: string | string[] | undefined): string | null {
  const s = Array.isArray(v) ? v[0] : v;
  if (typeof s !== "string") return null;
  const t = s.trim();
  return t.length > 0 && t.length <= 100 ? t : null;
}

export function compareHref(a: string | null, b: string | null): string {
  const q = new URLSearchParams();
  if (a) q.set("a", a);
  if (b) q.set("b", b);
  const s = q.toString();
  return s ? `/compare?${s}` : "/compare";
}

function groupOptions(players: PlayerRecord[]): CompareOptionGroup[] {
  const groups = new Map<string, CompareOptionGroup>();
  for (const p of players) {
    const label = p.currentClub?.nameKo ?? "소속 정보 없음";
    const g = groups.get(label) ?? { label, options: [] };
    g.options.push({
      slug: p.slug,
      name: displayName(p),
      nameEn: p.nameEn,
      position: p.position,
      positionLabel: p.positionDetail ?? POSITION_LABEL[p.position],
    });
    groups.set(label, g);
  }
  const order = (pos: Position) => ["GK", "DEF", "MID", "FWD"].indexOf(pos);
  return [...groups.values()]
    .map((g) => ({
      ...g,
      options: g.options.sort(
        (x, y) =>
          order(x.position) - order(y.position) ||
          x.name.localeCompare(y.name, "ko"),
      ),
    }))
    .sort((x, y) =>
      x.label === "소속 정보 없음"
        ? 1
        : y.label === "소속 정보 없음"
          ? -1
          : x.label.localeCompare(y.label, "ko"),
    );
}

function seasonLine(league: LeagueData | null, p: PlayerRecord) {
  if (!league || p.fplId === null) return null;
  return league.league.find((s) => s.fplId === p.fplId) ?? null;
}

function sideView(
  slot: CompareSlot,
  p: PlayerRecord,
  pp: PlayerPercentiles | null,
): CompareSideView {
  const minutes = pp?.sample.minutes ?? null;
  return {
    slot,
    slug: p.slug,
    name: displayName(p),
    nameEn: p.nameEn,
    initials: initialsOf(p.nameEn),
    photoUrl: commonsImageSrc(p.photo?.imageUrl, 120),
    club: clubChip(p.currentClub),
    positionLabel: p.positionDetail ?? POSITION_LABEL[p.position],
    minutesText:
      minutes === null
        ? "이번 시즌 기록 없음"
        : `이번 시즌 ${formatMinutes(minutes)} 출전`,
    lowSample: pp?.sample.lowSample ?? false,
    ratingWithheld: pp?.ratingWithheld ?? false,
    sampleNote: !pp
      ? "이번 시즌 FPL 기록이 없습니다."
      : pp.ratingWithheld
        ? `출전 ${formatMinutes(pp.ratingMinMinutes)} 미만이라 백분위를 계산하지 않았습니다.`
        : pp.sample.lowSample
          ? `출전 ${formatMinutes(pp.sample.minMinutes)} 미만이라 표본이 적습니다. 참고용으로 보세요.`
          : `표본 기준(${formatMinutes(pp.sample.minMinutes)} 이상) 충족`,
  };
}

function cell(
  m: MetricPercentile | undefined,
  pp: PlayerPercentiles,
): CompareCell {
  if (!m)
    return {
      valueText: "정보 없음",
      percentile: null,
      percentileText: "비교 불가",
    };
  let percentileText: string;
  if (m.percentile !== null)
    percentileText = `같은 포지션 ${formatPercentile(m.percentile)}`;
  else if (pp.ratingWithheld) percentileText = "평가 보류 (출전 부족)";
  else if (m.value === null) percentileText = "기록 없음";
  else if (pp.poolTooSmall || m.poolSize < MIN_POOL_SIZE)
    percentileText = `비교군 부족 (${m.poolSize}명)`;
  else percentileText = "비교 불가";
  return { valueText: m.display, percentile: m.percentile, percentileText };
}

/** 지표 방향에 따른 단순 대소 비교. 표기 값이 같으면 "같음" */
export function betterSide(
  a: MetricPercentile | undefined,
  b: MetricPercentile | undefined,
  withheld: { a: boolean; b: boolean },
): { better: CompareSlot | "same" | null; text: string } {
  if (!a || !b || a.value === null || b.value === null)
    return { better: null, text: "비교 불가 (기록 없음)" };
  if (withheld.a || withheld.b)
    return { better: null, text: "비교 보류 (출전 부족 선수 포함)" };
  if (a.display === b.display) return { better: "same", text: "같음" };
  const aBetter = a.higherIsBetter ? a.value > b.value : a.value < b.value;
  return { better: aBetter ? "a" : "b", text: "" };
}

function poolBasis(
  league: LeagueData,
  position: Position,
  minMinutes: number,
): string {
  const size = comparisonPool(league.league, position, minMinutes).length;
  return describePool(position, minMinutes, size);
}

function samePositionSuggestions(
  players: PlayerRecord[],
  league: LeagueData | null,
  base: PlayerRecord,
  fixed: CompareSlot,
): { href: string; label: string }[] {
  // 같은 포지션에서 이번 시즌 출전시간이 많은 순
  const minutesOf = (p: PlayerRecord) => seasonLine(league, p)?.minutes ?? -1;
  return players
    .filter(
      (p) =>
        p.position === base.position &&
        p.slug !== base.slug &&
        minutesOf(p) > 0,
    )
    .sort((x, y) => minutesOf(y) - minutesOf(x))
    .slice(0, SUGGESTION_COUNT)
    .map((p) => ({
      href:
        fixed === "a"
          ? compareHref(base.slug, p.slug)
          : compareHref(p.slug, base.slug),
      label: `${displayName(p)} (${p.currentClub?.nameKo ?? "소속 정보 없음"})`,
    }));
}

export interface CompareInput {
  players: PlayerRecord[];
  league: LeagueData | null;
  a: string | null;
  b: string | null;
}

export function buildComparePage({
  players,
  league,
  a,
  b,
}: CompareInput): ComparePageView {
  const bySlug = new Map(players.map((p) => [p.slug, p]));
  const pa = a ? (bySlug.get(a) ?? null) : null;
  const pb = b ? (bySlug.get(b) ?? null) : null;

  const allGroups = groupOptions(players);
  const picker: ComparePickerView = {
    a: pa?.slug ?? null,
    b: pb?.slug ?? null,
    aGroups: allGroups,
    // 첫 번째 선수를 골랐으면 두 번째 목록은 같은 포지션만 (다른 포지션을 고른 선수도 목록에 남겨 선택 상태를 보존)
    bGroups: pa
      ? groupOptions(
          players.filter(
            (p) => p.position === pa.position || p.slug === pb?.slug,
          ),
        )
      : allGroups,
    bFilterNote: pa
      ? `${josa(displayName(pa), "과/와")} 같은 ${ANALYSIS_POSITION_LABEL[pa.position]}만 보여 줍니다.`
      : null,
  };

  const notice = (
    title: string,
    message: string,
    chosen: CompareSideView[] = [],
    suggestions: CompareNoticeView["suggestions"] = [],
  ): ComparePageView => ({
    picker,
    result: { kind: "notice", title, message, chosen, suggestions },
  });

  // 주소에 있는데 찾지 못한 선수
  const missing = [a && !pa ? a : null, b && !pb ? b : null].filter(
    (x): x is string => x !== null,
  );
  if (missing.length > 0) {
    return notice(
      "선수를 찾을 수 없습니다",
      `주소에 있는 선수(${missing.join(", ")})를 찾지 못했습니다. 지금 다루는 선수 가운데에서 다시 골라 주세요.`,
    );
  }

  if (!pa && !pb) {
    const minutesOf = (p: PlayerRecord) => seasonLine(league, p)?.minutes ?? 0;
    const examples = EXAMPLE_PAIRS.flatMap((e) => {
      const x = bySlug.get(e.a);
      const y = bySlug.get(e.b);
      if (!x || !y || x.position !== y.position) return [];
      if (minutesOf(x) <= 0 || minutesOf(y) <= 0) return [];
      return [
        {
          href: compareHref(x.slug, y.slug),
          label: `${displayName(x)} vs ${displayName(y)}`,
          note: e.note,
        },
      ];
    });
    return {
      picker,
      result: { kind: "empty", examples: examples.slice(0, 3) },
    };
  }

  const ppOf = (p: PlayerRecord): PlayerPercentiles | null => {
    const line = seasonLine(league, p);
    return line && league
      ? computePercentiles(
          line,
          league.league,
          league.ctx,
          positionMetrics(line.position),
        )
      : null;
  };

  if (!pa || !pb) {
    const one = (pa ?? pb) as PlayerRecord;
    const slot: CompareSlot = pa ? "a" : "b";
    return notice(
      "비교할 선수를 한 명 더 골라 주세요",
      `같은 포지션(${ANALYSIS_POSITION_LABEL[one.position]}) 선수끼리 비교합니다. 위 목록에서 고르거나 아래 선수 가운데 한 명을 눌러 보세요.`,
      [sideView(slot, one, ppOf(one))],
      samePositionSuggestions(players, league, one, slot),
    );
  }

  if (pa.slug === pb.slug) {
    return notice(
      "같은 선수를 두 번 골랐습니다",
      "서로 다른 두 선수를 골라 주세요.",
      [sideView("a", pa, ppOf(pa))],
      samePositionSuggestions(players, league, pa, "a"),
    );
  }

  const lineA = seasonLine(league, pa);
  const lineB = seasonLine(league, pb);
  const posA = lineA?.position ?? pa.position;
  const posB = lineB?.position ?? pb.position;

  if (posA !== posB) {
    return notice(
      "포지션이 달라 비교하지 않습니다",
      `${josa(displayName(pa), "은/는")} ${ANALYSIS_POSITION_LABEL[posA]}, ${josa(displayName(pb), "은/는")} ${ANALYSIS_POSITION_LABEL[posB]}입니다. ` +
        "포지션마다 보는 지표와 비교군(같은 포지션 선수 평균·백분위)이 달라, 같은 기준으로 나란히 놓으면 잘못 읽기 쉽습니다. " +
        `${josa(displayName(pa), "과/와")} 같은 ${ANALYSIS_POSITION_LABEL[posA]} 선수를 골라 주세요.`,
      [sideView("a", pa, ppOf(pa)), sideView("b", pb, ppOf(pb))],
      samePositionSuggestions(players, league, pa, "a"),
    );
  }

  if (!league || !lineA || !lineB) {
    const none = [
      !lineA ? displayName(pa) : null,
      !lineB ? displayName(pb) : null,
    ]
      .filter(Boolean)
      .join(", ");
    return notice(
      "비교할 기록이 없습니다",
      `${none}의 이번 시즌 FPL 기록이 없어 비교할 수 없습니다.`,
      [sideView("a", pa, ppOf(pa)), sideView("b", pb, ppOf(pb))],
      samePositionSuggestions(
        players,
        league,
        lineA ? pa : pb,
        lineA ? "a" : "b",
      ),
    );
  }

  const ppA = computePercentiles(
    lineA,
    league.league,
    league.ctx,
    positionMetrics(posA),
  );
  const ppB = computePercentiles(
    lineB,
    league.league,
    league.ctx,
    positionMetrics(posA),
  );
  const withheld = { a: ppA.ratingWithheld, b: ppB.ratingWithheld };

  const metrics: CompareMetricRow[] = positionMetrics(posA).map((key) => {
    const ma = ppA.metrics.find((m) => m.key === key);
    const mb = ppB.metrics.find((m) => m.key === key);
    const def = METRICS[key];
    const { better, text } = betterSide(ma, mb, withheld);
    return {
      key,
      label: def.label,
      termKey: def.glossarySlug,
      directionText: def.higherIsBetter ? "높을수록 좋음" : "낮을수록 좋음",
      a: cell(ma, ppA),
      b: cell(mb, ppB),
      better,
      betterText:
        better === "a"
          ? `${displayName(pa)} 우세`
          : better === "b"
            ? `${displayName(pb)} 우세`
            : text,
    };
  });

  const ra = buildRadar(ppA);
  const rb = buildRadar(ppB);
  const axes: CompareRadarAxis[] = ra.axes.map((x) => {
    const y = rb.axes.find((z) => z.key === x.key);
    return {
      key: x.key,
      label: x.shortLabel,
      a: x.playerPercentile,
      b: y?.playerPercentile ?? null,
      aDisplay: x.playerDisplay,
      bDisplay: y?.playerDisplay ?? "정보 없음",
    };
  });
  const anyRadar = axes.some((x) => x.a !== null || x.b !== null);
  const pct = (p: number | null) => formatPercentile(p);
  const radar = anyRadar
    ? {
        axes,
        ariaLabel:
          `두 선수 겹친 방사형 그래프. 축 값은 같은 포지션 백분위. ` +
          axes
            .map(
              (x) =>
                `${x.label}: ${displayName(pa)} ${pct(x.a)}, ${displayName(pb)} ${pct(x.b)}`,
            )
            .join("; ") +
          ".",
      }
    : null;

  const cautions: string[] = [];
  for (const [p, pp] of [
    [pa, ppA],
    [pb, ppB],
  ] as const) {
    if (pp.ratingWithheld)
      cautions.push(
        `${josa(displayName(p), "은/는")} 출전 ${formatMinutes(pp.ratingMinMinutes)} 미만이라 백분위와 우세 표시를 하지 않았습니다.`,
      );
    else if (pp.sample.lowSample)
      cautions.push(
        `${josa(displayName(p), "은/는")} 표본이 적어(출전 ${formatMinutes(pp.sample.minMinutes)} 미만) 수치가 크게 흔들릴 수 있습니다.`,
      );
  }

  const minMinutes = ppA.sample.minMinutes;
  return {
    picker,
    result: {
      kind: "ready",
      position: posA,
      positionLabel: ANALYSIS_POSITION_LABEL[posA],
      a: sideView("a", pa, ppA),
      b: sideView("b", pb, ppB),
      metrics,
      radar,
      caution: cautions.length > 0 ? cautions.join(" ") : null,
      moreCompares: samePositionSuggestions(players, league, pa, "a")
        .filter((x) => x.href !== compareHref(pa.slug, pb.slug))
        .slice(0, 3),
      basis: [
        `비교군: ${poolBasis(league, posA, minMinutes)} (${league.season} 시즌, 백분위는 각 선수 본인을 뺀 같은 포지션 선수와 비교)`,
        `최소 출전시간: ${formatMinutes(minMinutes)} (끝난 라운드 수에 맞춰 정함). 이보다 적으면 "표본 부족"`,
        `평가 보류: 출전 ${formatMinutes(ppA.ratingMinMinutes)} 미만이면 백분위·우세 표시를 하지 않음`,
        "수치는 90분당 환산 (합계 ÷ 출전시간 × 90). 선방률만 비율 그대로",
        "우세 표시는 지표 방향(높을수록/낮을수록 좋음)에 따른 단순 대소 비교이며, 표기 값이 같으면 같음",
        `기준일: ${isoDayText(league.ctx.asOf)} · ${league.ctx.gameweeksPlayed}라운드까지 · 출처 FPL`,
      ],
    },
  };
}
