// 경기력 분석: 최근 5경기 vs 시즌, 사건(감독 교체·부상 등) 전후 비교, 경기별 한 줄 평 (CLAUDE.md 8장 9번, 9장 맥락 분리).
import {
  CLEAN_SHEET_MIN_MINUTES,
  DEFCON_MATCH_THRESHOLD,
  FORM_CHANGE_ABS,
  FORM_CHANGE_RATIO,
  FORM_METRICS,
  FORM_WINDOW,
  MATCH_GK_SAVES,
  MATCH_MISSED_XG,
  SPLIT_MIN_MINUTES,
} from "./config";
import { METRICS, formatMetric, formatMinutes, formatNumber, josa, matchTotals, metricValue } from "./metrics";
import type { Confidence, Evidence, Insight, MatchLine, MetricKey, Position, SplitEvent } from "./types";

export interface FormSplit {
  label: string;
  matches: number;
  minutes: number;
  goals: number;
  assists: number;
  /** 90분당 값. null = 데이터 없음 또는 출전 0분 */
  per90: Partial<Record<MetricKey, number | null>>;
  /** 구간 출전시간 < SPLIT_MIN_MINUTES */
  lowSample: boolean;
}

export type Direction = "up" | "down" | "flat" | "unknown";

export interface FormDelta {
  key: MetricKey;
  label: string;
  before: number | null;
  after: number | null;
  diff: number | null;
  direction: Direction;
  /** 좋아졌는가 (실점처럼 낮을수록 좋은 지표 반영). 판단 불가면 null */
  improved: boolean | null;
}

export interface FormComparison {
  window: number;
  recent: FormSplit;
  season: FormSplit;
  /** before = 시즌, after = 최근 */
  deltas: FormDelta[];
  insight: Insight;
}

export interface EventComparison {
  event: SplitEvent;
  before: FormSplit;
  after: FormSplit;
  deltas: FormDelta[];
  insight: Insight;
}

const byDateAsc = (a: MatchLine, b: MatchLine) => a.date.localeCompare(b.date);

export function playedMatches(matches: MatchLine[]): MatchLine[] {
  return matches.filter((m) => m.minutes > 0).sort(byDateAsc);
}

export function buildSplit(label: string, lines: MatchLine[], keys: MetricKey[]): FormSplit {
  const totals = matchTotals(lines);
  return {
    label,
    matches: lines.length,
    minutes: totals.minutes,
    goals: totals.goals,
    assists: totals.assists,
    per90: Object.fromEntries(keys.map((k) => [k, metricValue(k, totals)])),
    lowSample: totals.minutes < SPLIT_MIN_MINUTES,
  };
}

export function changeDirection(before: number | null, after: number | null): Direction {
  if (before === null || after === null) return "unknown";
  const diff = after - before;
  const threshold = Math.max(FORM_CHANGE_ABS, Math.abs(before) * FORM_CHANGE_RATIO);
  if (Math.abs(diff) < threshold) return "flat";
  return diff > 0 ? "up" : "down";
}

export function computeDeltas(before: FormSplit, after: FormSplit, keys: MetricKey[]): FormDelta[] {
  return keys.map((key) => {
    const b = before.per90[key] ?? null;
    const a = after.per90[key] ?? null;
    const direction = changeDirection(b, a);
    const higher = METRICS[key].higherIsBetter;
    return {
      key,
      label: METRICS[key].label,
      before: b,
      after: a,
      diff: a !== null && b !== null ? a - b : null,
      direction,
      improved: direction === "up" ? higher : direction === "down" ? !higher : null,
    };
  });
}

function splitEvidence(split: FormSplit, key: MetricKey): Evidence {
  const def = METRICS[key];
  const v = split.per90[key] ?? null;
  return {
    key,
    label: `${split.label} ${def.label}`,
    value: v,
    display: formatMetric(key, v),
    context: `${split.matches}경기 · ${formatMinutes(split.minutes)}`,
  };
}

/** 변화 폭(기준값 대비 비율)이 가장 큰 지표 */
function biggestChange(deltas: FormDelta[]): FormDelta | null {
  const moved = deltas.filter((d) => d.direction === "up" || d.direction === "down");
  if (moved.length === 0) return null;
  const score = (d: FormDelta) => Math.abs(d.diff ?? 0) / Math.max(Math.abs(d.before ?? 0), FORM_CHANGE_ABS);
  return moved.reduce((best, d) => (score(d) > score(best) ? d : best));
}

function confidenceForSplits(a: FormSplit, b: FormSplit): Confidence {
  if (a.lowSample || b.lowSample) return "low";
  // 5경기 안팎의 짧은 구간은 흔들림이 커서 high 를 주지 않는다
  return "medium";
}

/** 최근 N경기(출전 경기 기준) vs 시즌 전체 */
export function compareRecentForm(matches: MatchLine[], position: Position, window = FORM_WINDOW): FormComparison {
  const keys = FORM_METRICS[position];
  const played = playedMatches(matches);
  const recentLines = played.slice(-window);
  const recent = buildSplit(`최근 ${recentLines.length}경기`, recentLines, keys);
  const season = buildSplit("시즌", played, keys);
  const deltas = computeDeltas(season, recent, keys);
  const lead = keys[0];
  const evidenceBase = [splitEvidence(recent, lead), splitEvidence(season, lead)];

  let insight: Insight;
  if (played.length === 0) {
    insight = {
      id: "form.no-matches",
      text: "이번 시즌 출전 기록이 없다.",
      evidence: [{ key: "minutes", label: "출전시간", value: 0, display: formatMinutes(0) }],
      confidence: "low",
      tone: "neutral",
      lowSample: true,
    };
  } else if (recent.lowSample) {
    insight = {
      id: "form.low-sample",
      text: `${recent.label} 출전이 ${formatMinutes(recent.minutes)}뿐이라 최근 경기력을 판단하기 이르다.`,
      evidence: evidenceBase,
      confidence: "low",
      tone: "neutral",
      lowSample: true,
    };
  } else {
    const big = biggestChange(deltas);
    if (!big) {
      insight = {
        id: "form.flat",
        text: `${recent.label} 기록은 시즌 평균과 비슷하다.`,
        evidence: evidenceBase,
        confidence: confidenceForSplits(recent, season),
        tone: "neutral",
        lowSample: false,
      };
    } else {
      const def = METRICS[big.key];
      insight = {
        id: big.improved ? "form.up" : "form.down",
        text: `${recent.label} ${josa(def.label, "은/는")} ${josa(formatMetric(big.key, big.after), "으로/로")} 시즌 평균 ${formatMetric(big.key, big.before)}보다 ${big.direction === "up" ? "높다" : "낮다"}.`,
        evidence: [splitEvidence(recent, big.key), splitEvidence(season, big.key)],
        confidence: confidenceForSplits(recent, season),
        tone: big.improved ? "positive" : "negative",
        lowSample: false,
      };
    }
  }
  return { window, recent, season, deltas, insight };
}

/** 사건 전후 비교. 사건 당일 경기는 "이후"에 넣는다 */
export function compareAroundEvent(matches: MatchLine[], position: Position, event: SplitEvent): EventComparison {
  const keys = FORM_METRICS[position];
  const played = playedMatches(matches);
  const day = (iso: string) => iso.slice(0, 10);
  const before = buildSplit(`${event.label} 이전`, played.filter((m) => day(m.date) < event.date), keys);
  const after = buildSplit(`${event.label} 이후`, played.filter((m) => day(m.date) >= event.date), keys);
  const deltas = computeDeltas(before, after, keys);
  const lead = keys[0];
  const eventEvidence: Evidence = {
    key: "event",
    label: "사건",
    value: null,
    display: `${event.date} ${event.label}`,
    context: event.sourceUrl,
  };

  let insight: Insight;
  if (before.lowSample || after.lowSample) {
    const short = before.lowSample ? before : after;
    insight = {
      id: "event.low-sample",
      text: `${short.label} 출전이 ${formatMinutes(short.minutes)}뿐이라 전후를 비교하기 이르다.`,
      evidence: [eventEvidence, splitEvidence(before, lead), splitEvidence(after, lead)],
      confidence: "low",
      tone: "neutral",
      lowSample: true,
    };
  } else {
    const big = biggestChange(deltas);
    const caveat = " 상대·일정 등 다른 요인도 섞여 있어 사건 때문이라고 단정할 수는 없다.";
    if (!big) {
      insight = {
        id: "event.flat",
        text: `${event.label} 전후 기록에 큰 차이가 없다.`,
        evidence: [eventEvidence, splitEvidence(before, lead), splitEvidence(after, lead)],
        confidence: "medium",
        tone: "neutral",
        lowSample: false,
      };
    } else {
      const def = METRICS[big.key];
      insight = {
        id: big.improved ? "event.up" : "event.down",
        text: `${event.label} 이후 ${josa(def.label, "이/가")} ${formatMetric(big.key, big.before)}에서 ${josa(formatMetric(big.key, big.after), "으로/로")} ${big.direction === "up" ? "올랐다" : "내려갔다"}.${caveat}`,
        evidence: [eventEvidence, splitEvidence(before, big.key), splitEvidence(after, big.key)],
        confidence: "medium",
        tone: big.improved ? "positive" : "negative",
        lowSample: false,
      };
    }
  }
  return { event, before, after, deltas, insight };
}

// ---------------------------------------------------------------------------
// 경기별 한 줄 평 (최근 5경기 기록표). 그 경기의 기록 사실만 요약한다.
// ---------------------------------------------------------------------------

export function matchComment(m: MatchLine, position: Position): Insight {
  const ev: Evidence[] = [{ key: "minutes", label: "출전시간", value: m.minutes, display: formatMinutes(m.minutes) }];
  if (m.minutes === 0) {
    return { id: "match.dnp", text: "출전하지 않았다.", evidence: ev, confidence: "high", tone: "neutral", lowSample: false };
  }

  const parts: string[] = [];
  let tone: Insight["tone"] = "neutral";
  const subbed = m.starts === 0;
  parts.push(subbed ? `교체로 ${formatMinutes(m.minutes)} 출전` : `${formatMinutes(m.minutes)} 출전`);

  if (m.goals > 0 || m.assists > 0) {
    const ga = [m.goals > 0 ? `${m.goals}골` : null, m.assists > 0 ? `${m.assists}도움` : null].filter(Boolean).join(" ");
    parts.push(ga);
    ev.push({ key: "goals", label: "득점", value: m.goals, display: `${m.goals}` });
    ev.push({ key: "assists", label: "도움", value: m.assists, display: `${m.assists}` });
    tone = "positive";
  } else if ((position === "FWD" || position === "MID") && m.xg !== null && m.xg >= MATCH_MISSED_XG) {
    parts.push(`xG ${formatNumber(m.xg, 2)}의 기회에도 무득점`);
    ev.push({ key: "xg", label: "xG(기대득점)", value: m.xg, display: formatNumber(m.xg, 2) });
  }

  if ((position === "GK" || position === "DEF") && m.cleanSheet && m.minutes >= CLEAN_SHEET_MIN_MINUTES) {
    parts.push("무실점");
    ev.push({ key: "clean_sheet", label: "무실점", value: 1, display: "예" });
    tone = "positive";
  }
  if (position === "GK" && m.saves !== null && m.saves >= MATCH_GK_SAVES) {
    parts.push(`선방 ${m.saves}회`);
    ev.push({ key: "saves", label: "선방", value: m.saves, display: `${m.saves}회` });
  }
  const defconMin = DEFCON_MATCH_THRESHOLD[position];
  if (defconMin !== null && m.defensiveContribution !== null && m.defensiveContribution >= defconMin) {
    parts.push(`수비 기여 ${m.defensiveContribution}회`);
    ev.push({
      key: "defensive_contribution",
      label: "수비 기여",
      value: m.defensiveContribution,
      display: `${m.defensiveContribution}회`,
      context: `FPL 가산점 기준 ${defconMin}회`,
    });
    if (tone === "neutral") tone = "positive";
  }
  if (m.redCards > 0) {
    parts.push("퇴장");
    ev.push({ key: "red_cards", label: "퇴장", value: m.redCards, display: `${m.redCards}` });
    tone = "negative";
  }
  const keeperOrBack = position === "GK" || position === "DEF";
  if (keeperOrBack && m.cleanSheet === false && m.goalsConceded !== null && m.goalsConceded > 0) {
    parts.push(`출전 중 ${m.goalsConceded}실점`);
    ev.push({ key: "goals_conceded", label: "출전 중 실점", value: m.goalsConceded, display: `${m.goalsConceded}` });
  }
  if (parts.length === 1 && !keeperOrBack) parts.push("공격포인트 없음");

  return {
    id: "match.summary",
    text: `${parts.join(", ")}.`,
    evidence: ev,
    // 경기 기록 사실의 요약이라 확신도는 높다 (한 경기로 선수를 평가하지 않는다)
    confidence: "high",
    tone,
    lowSample: false,
  };
}

/** 최근 N경기 기록표 (결장 경기 포함, 최신순) */
export function recentMatchTable(
  matches: MatchLine[],
  position: Position,
  count = FORM_WINDOW,
): { match: MatchLine; comment: Insight }[] {
  return [...matches]
    .sort(byDateAsc)
    .slice(-count)
    .reverse()
    .map((match) => ({ match, comment: matchComment(match, position) }));
}
