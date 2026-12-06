// 경기 후 예측 점검 (순수 함수). 끝난 경기의 예측과 실제 결과를 견주고, 빗나간 이유를 "데이터로 확인되는 것"만 적는다.
// 부상·결장·전술 같은 원인은 이 모델에 들어 있지 않아서, 확인하지 못했다고 밝힌다 (이유를 지어내지 않는다).
import { outcomeOf, type Outcome, type Prediction } from "./prediction";

export interface TeamMatchData {
  /** 이 경기 선수 기록으로 모은 기대 득점(xG) 합. 선수 기록이 이 구단을 덮지 못하면 null */
  xg: number | null;
  shots: number | null;
  redCards: number;
}

export interface ReviewInput {
  pred: Prediction;
  homeName: string;
  awayName: string;
  homeScore: number;
  awayScore: number;
  home: TeamMatchData;
  away: TeamMatchData;
  /** 올 시즌 무승부 비율 (0~1) */
  seasonDrawRate: number | null;
}

export interface Review {
  actual: Outcome;
  predicted: Outcome;
  hit: boolean;
  /** 모델이 실제 결과에 준 확률 (%) */
  actualProb: number;
  /** 확인된 이유 (숫자 포함 한 문장씩) */
  reasons: string[];
  /** 확인하지 못한 것 */
  unchecked: string;
}

const LABEL: Record<Outcome, string> = {
  H: "홈 승",
  D: "무승부",
  A: "원정 승",
};
export const outcomeLabel = (o: Outcome) => LABEL[o];

export function actualOutcome(h: number, a: number): Outcome {
  return h > a ? "H" : h === a ? "D" : "A";
}

export function reviewMatch(i: ReviewInput): Review {
  const { pred } = i;
  const actual = actualOutcome(i.homeScore, i.awayScore);
  const predicted = outcomeOf(pred);
  const hit = actual === predicted;
  const prob = { H: pred.homeWin, D: pred.draw, A: pred.awayWin }[actual];
  const reasons: string[] = [];

  const sides = [
    {
      name: i.homeName,
      exp: pred.expectedHomeGoals,
      got: i.homeScore,
      d: i.home,
    },
    {
      name: i.awayName,
      exp: pred.expectedAwayGoals,
      got: i.awayScore,
      d: i.away,
    },
  ];

  if (!hit) {
    if (prob <= 20)
      reasons.push(
        `실제 결과(${LABEL[actual]})는 예측에서 ${prob}%뿐이던 드문 결과입니다. 확률이 낮아도 열 번에 한두 번은 일어납니다.`,
      );
    else
      reasons.push(
        `실제 결과(${LABEL[actual]})도 예측에서 ${prob}%였던 가능한 결과입니다. 가장 높게 본 ${LABEL[predicted]}(${Math.max(pred.homeWin, pred.draw, pred.awayWin)}%)와 큰 차이가 없었습니다.`,
      );
    if (actual === "D" && i.seasonDrawRate !== null)
      reasons.push(
        `무승부는 모델이 가장 맞히기 어려운 결과입니다. 올 시즌 무승부 비율은 ${Math.round(i.seasonDrawRate * 100)}%라 늘 한쪽 승으로 예측하면 이만큼은 빗나갑니다.`,
      );
  }

  for (const s of sides) {
    const diff = s.got - s.exp;
    if (diff >= 1.5)
      reasons.push(
        `${s.name}의 득점이 예상(${s.exp.toFixed(1)}골)을 크게 웃돌아 ${s.got}골이었습니다.`,
      );
    else if (diff <= -1.5)
      reasons.push(
        `${s.name}의 득점이 예상(${s.exp.toFixed(1)}골)에 못 미쳐 ${s.got}골에 그쳤습니다.`,
      );
    if (s.d.xg !== null) {
      const gap = s.got - s.d.xg;
      if (gap >= 1)
        reasons.push(
          `${s.name}의 득점(${s.got}골)이 기회의 질(기대 득점 ${s.d.xg.toFixed(1)})보다 많아 마무리가 잘 풀렸습니다.`,
        );
      else if (gap <= -1)
        reasons.push(
          `${s.name}의 득점(${s.got}골)이 기회의 질(기대 득점 ${s.d.xg.toFixed(1)})보다 적어 마무리가 아쉬웠습니다.`,
        );
    }
    if (s.d.redCards > 0)
      reasons.push(
        `${s.name}에서 퇴장이 ${s.d.redCards}명 나왔습니다. 11 대 11을 전제로 한 예측과 경기 조건이 달라졌습니다.`,
      );
  }

  const total = i.homeScore + i.awayScore;
  const margin = Math.abs(i.homeScore - i.awayScore);
  if (margin >= 3)
    reasons.push(
      `${margin}골 차 대승부입니다. 평균 득점을 바탕으로 한 모델은 이런 큰 점수 차를 잘 설명하지 못합니다.`,
    );
  else if (total >= 6)
    reasons.push(
      `합계 ${total}골이 터진 경기라 평균 득점 기준 예측과 많이 달랐습니다.`,
    );

  if (hit && reasons.length === 0)
    reasons.push(
      `예측한 방향(${LABEL[predicted]})으로 끝났고, 득점도 예상(${pred.expectedHomeGoals.toFixed(1)} : ${pred.expectedAwayGoals.toFixed(1)})과 크게 다르지 않았습니다.`,
    );
  if (!hit && reasons.length === 1)
    reasons.push(
      "기록상 특별한 이상 신호는 없었습니다. 결과가 갈린 것은 경기 안의 우연에 가깝습니다.",
    );

  return {
    actual,
    predicted,
    hit,
    actualProb: prob,
    reasons,
    unchecked:
      "선수 부상·결장, 선발 명단, 전술 변화, 날씨·심판 판정은 터치라인의 계산에 들어 있지 않아 원인으로 확인하지 못했습니다.",
  };
}
