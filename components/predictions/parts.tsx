// 승부예측 화면 조각 (서버 컴포넌트). 확률은 lib/league/prediction.ts 가 계산한 값을 그대로 그린다.
import { ClubMark } from "@/components/ui/primitives";
import type { Prediction } from "@/lib/league/prediction";

export interface ClubInfo {
  id: number;
  nameKo: string;
  shortName: string;
  color: string;
}

export const PREDICTION_NOTE =
  "승부예측은 지금까지의 경기 결과(득점·실점, 홈/원정, 최근 5경기)로 계산한 추정치이며 틀릴 수 있습니다. 배당·베팅 정보는 쓰지 않고, 베팅을 권하지 않습니다.";

/** 홈 승 / 무 / 원정 승 가로 막대 (글자와 숫자도 같이 적어 색에만 기대지 않는다) */
export function ProbBar({
  p,
  home,
  away,
  size = "md",
}: {
  p: Pick<Prediction, "homeWin" | "draw" | "awayWin">;
  home: string;
  away: string;
  size?: "sm" | "md";
}) {
  const h = size === "sm" ? "h-2.5" : "h-4";
  return (
    <div
      role="img"
      aria-label={`${home} 승 ${p.homeWin}%, 무승부 ${p.draw}%, ${away} 승 ${p.awayWin}%`}
    >
      <div className={`flex w-full -skew-x-[14deg] gap-0.5 overflow-hidden ${h}`}>
        <span className="bg-coral" style={{ width: `${p.homeWin}%` }} />
        <span className="bg-bar-muted" style={{ width: `${p.draw}%` }} />
        <span className="bg-cyan" style={{ width: `${p.awayWin}%` }} />
      </div>
      <div className="mt-1.5 flex justify-between font-num text-[14px] font-bold">
        <span className="text-coral-ink">{p.homeWin}%</span>
        <span className="text-ink-muted">무 {p.draw}%</span>
        <span className="text-accent">{p.awayWin}%</span>
      </div>
    </div>
  );
}

export function TeamHead({
  club,
  side,
}: {
  club: ClubInfo;
  side: "홈" | "원정";
}) {
  return (
    <div className="flex min-w-0 flex-col items-center gap-2 text-center">
      <ClubMark club={club} size={64} />
      <strong className="text-[17px] leading-tight">{club.nameKo}</strong>
      <span className="text-[13px] text-ink-muted">{side}</span>
    </div>
  );
}

const FORM_LABEL = { W: "승", D: "무", L: "패" } as const;
const FORM_CLASS = {
  W: "bg-up-soft text-up-ink",
  D: "bg-tile2 text-ink-muted",
  L: "bg-warn/20 text-warn",
} as const;

export function FormChips({ last5 }: { last5: ("W" | "D" | "L")[] }) {
  if (!last5.length) return <span className="text-ink-muted">기록 없음</span>;
  return (
    <span
      className="inline-flex gap-1"
      role="img"
      aria-label={`최근 ${last5.length}경기 ${last5.map((r) => FORM_LABEL[r]).join(" ")}`}
    >
      {last5.map((r, i) => (
        <b
          key={i}
          className={`inline-grid h-6 w-6 place-items-center rounded text-[12px] ${FORM_CLASS[r]}`}
        >
          {FORM_LABEL[r]}
        </b>
      ))}
    </span>
  );
}

/** "터치라인 / 팬 투표" 두 줄 비교 (팬 비율은 서버가 공개를 허락했을 때만 넘어온다) */
export function CompareRows({
  model,
  fan,
  fanTotal,
  home,
  away,
  hidden,
}: {
  model: { homeWin: number; draw: number; awayWin: number } | null;
  fan: { home: number; draw: number; away: number } | null;
  fanTotal: number;
  home: string;
  away: string;
  hidden: boolean;
}) {
  return (
    <div className="grid gap-2">
      <div className="grid grid-cols-[64px_1fr] items-center gap-2.5">
        <span className="text-[13px] text-ink-muted">터치라인</span>
        {model ? (
          <ProbBar p={model} home={home} away={away} size="sm" />
        ) : (
          <span className="text-[13px] text-ink-muted">
            예측 없음 (시즌 초반)
          </span>
        )}
      </div>
      <div className="grid grid-cols-[64px_1fr] items-center gap-2.5">
        <span className="text-[13px] text-ink-muted">팬 투표</span>
        {fan ? (
          <ProbBar
            p={{ homeWin: fan.home, draw: fan.draw, awayWin: fan.away }}
            home={home}
            away={away}
            size="sm"
          />
        ) : (
          <span className="rounded-[10px] border border-dashed border-bar-muted px-3 py-2 text-[13px] text-ink-muted">
            {hidden
              ? `내 예상을 고르면 팬 투표가 열립니다 (${fanTotal.toLocaleString("ko-KR")}명 참여)`
              : "투표한 팬이 아직 없습니다"}
          </span>
        )}
      </div>
    </div>
  );
}
