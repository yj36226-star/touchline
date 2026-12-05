// 홈 "이번 주 주목할 선수"가 받는 선수별 분석 요약. 순수 함수.
// (가성비 순위·선수별 추정가치 표는 2026-12-05 사용자 결정으로 삭제. 선수 상세의 가성비 지표는 build-player 가 만든다.)
// 선정 기준은 화면에 그대로 표기한다. 문장은 분석 모듈이 만든 해석(근거 포함)만 쓴다.
import { FORM_CHANGE_ABS, type PlayerAnalysis } from "@/lib/analysis";
import { buildPlayerSummary } from "./build-player";
import { toInsightView } from "./build-analysis";
import type { Insight } from "./common";
import type { PlayerSummaryView } from "./player";
import type { PlayerDetailRecord } from "./records";

export interface FormRowView {
  insight: Insight;
  /** 최근 5경기가 시즌 평균보다 좋아졌다고 분석이 판단했는가 (form.up) */
  improved: boolean;
  /** 좋아진 폭 (시즌 값 대비 비율, 주목 선수 정렬용) */
  score: number | null;
  /** 가장 많이 좋아진 지표의 최근 5경기 값 vs 시즌 값 (홈 막대 한 쌍, 90분당). 없으면 null */
  pair: { label: string; recent: number; season: number } | null;
}

export interface PlayerAnalysisRow {
  player: PlayerSummaryView;
  /** 포지션 4구분 (홈 출전시간 타일이 같은 포지션끼리 묶을 때) */
  position: PlayerDetailRecord["player"]["position"];
  /** 이번 시즌 출전시간. 기록 없으면 null */
  minutes: number | null;
  lowSample: boolean;
  analyzed: boolean;
  form: FormRowView | null;
}

export function buildAnalysisRow(rec: PlayerDetailRecord, a: PlayerAnalysis | null): PlayerAnalysisRow {
  const player = buildPlayerSummary(rec.player);
  if (!a) {
    return {
      player,
      position: rec.player.position,
      minutes: rec.season?.minutes ?? null,
      lowSample: true,
      analyzed: false,
      form: null,
    };
  }

  const improvedDeltas = a.form.deltas.filter((d) => d.improved === true && d.before !== null && d.after !== null);
  const deltaScore = (d: (typeof improvedDeltas)[number]) =>
    Math.abs((d.after as number) - (d.before as number)) / Math.max(Math.abs(d.before as number), FORM_CHANGE_ABS);
  const score = a.form.insight.id === "form.up" && improvedDeltas.length > 0 ? Math.max(...improvedDeltas.map(deltaScore)) : null;
  const top = improvedDeltas.slice().sort((x, y) => deltaScore(y) - deltaScore(x))[0];
  const pair = top ? { label: top.label, recent: top.after as number, season: top.before as number } : null;

  return {
    player,
    position: rec.player.position,
    minutes: a.percentiles.sample.minutes,
    lowSample: a.percentiles.sample.lowSample,
    analyzed: true,
    form: { insight: toInsightView(a.form.insight), improved: a.form.insight.id === "form.up", score, pair },
  };
}

/** 주목할 선수 선정 기준 (화면에 그대로 표기) */
export const FEATURED_CRITERIA =
  "최근 5경기(출전 경기 기준) 90분당 기록이 시즌 평균보다 뚜렷이 좋아진 선수 중 좋아진 폭이 큰 순. 최근 5경기 출전이 적거나(표본 부족) 시즌 기록이 없는 선수는 뺍니다.";

/** 이번 주 주목할 선수: 최근 폼이 오른 선수 (분석의 form.up 판정) 중 오른 폭이 큰 순 */
export function pickFeatured(rows: PlayerAnalysisRow[], limit = 4): (PlayerAnalysisRow & { form: FormRowView })[] {
  return rows
    .filter((r): r is PlayerAnalysisRow & { form: FormRowView } => r.form !== null && r.form.improved && !r.form.insight.lowSample)
    .sort((a, b) => (b.form.score ?? 0) - (a.form.score ?? 0))
    .slice(0, limit);
}
