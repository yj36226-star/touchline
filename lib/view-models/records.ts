// lib/db/queries 가 돌려주는 원자료(record) 모양.
// Prisma 결과를 구조적으로 만족하도록 필요한 필드만 적는다.
// 순수 변환 함수(build-player.ts)가 이 타입만 알면 되므로 테스트에서 픽스처로 바로 만들 수 있다.
import type { FplSeasonStatRow, PastSeasonLine } from "@/lib/analysis";

export interface ClubRecord {
  id: number;
  nameKo: string;
  nameEn: string;
  shortName: string;
  color: string;
}

export interface PlayerRecord {
  id: number;
  slug: string;
  nameKo: string | null;
  nameEn: string;
  birthDate: Date | null;
  /** 시민권 (위키데이터 P27) */
  nationality: string | null;
  /** 성인 대표팀 기준 국적. 있으면 화면에 이것을 쓴다 (2026-12-05 사용자 결정) */
  nationalTeam: string | null;
  fplId: number | null;
  position: "GK" | "DEF" | "MID" | "FWD";
  positionDetail: string | null;
  foot: "LEFT" | "RIGHT" | "BOTH" | null;
  currentClubId: number | null;
  currentClub: ClubRecord | null;
  photo: {
    imageUrl: string;
    author: string;
    license: string;
    licenseUrl: string | null;
    sourcePageUrl: string;
  } | null;
}

export interface StintRecord {
  startDate: Date | null;
  startPrecision: number | null;
  endDate: Date | null;
  endPrecision: number | null;
  type: "PERMANENT" | "LOAN";
  club: { nameKo: string; nameEn: string };
}

export interface TransferRecord {
  date: Date;
  fee: number | null;
  currency: string | null;
  type: "PERMANENT" | "LOAN" | "FREE";
  sourceUrl: string;
  sourceName: string;
  fromClub: { nameKo: string } | null;
  toClub: { nameKo: string } | null;
}

export interface ValuationRecord {
  amount: number | null;
  amountLow: number | null;
  amountHigh: number | null;
  currency: string;
  asOf: Date;
  type: "press" | "estimate";
  sourceUrl: string | null;
  sourceName: string | null;
  calcVersion: string | null;
}

export interface IssueRecord {
  date: Date;
  title: string;
  summary: string;
  status: "ongoing" | "closed";
  outcome: string | null;
  sourceUrl: string;
  sourceName: string;
}

/** PlayerMatchStat + Match. 분석 어댑터(toMatchLine)에도 그대로 넘긴다 */
export interface MatchStatRecord {
  matchId: number;
  minutes: number;
  goals: number;
  assists: number;
  shots: number | null;
  xg: number | null;
  xa: number | null;
  yellowCards: number;
  redCards: number;
  /** 소스별 추가 필드 JSON (FPL: 선방·태클 등) */
  extra: string | null;
  /** 이 경기 홈 여부 (FPL was_home). 없으면(api-football 행·옛 데이터) 현재 소속으로 판단 */
  wasHome?: boolean | null;
  /** 이 경기에서 뛴 팀 (시즌 중 이적한 선수는 현재 소속과 다를 수 있다) */
  clubId?: number | null;
  /** 상대 팀. 경기 상대와 맞지 않으면 data 가 비워 둔다 */
  opponentClub?: { id: number; nameKo: string; shortName: string } | null;
  match: {
    date: Date;
    gameweek: number | null;
    finished: boolean;
    homeScore: number | null;
    awayScore: number | null;
    homeClubId: number;
    awayClubId: number;
    homeClub: { nameKo: string; shortName: string };
    awayClub: { nameKo: string; shortName: string };
  };
}

/** FplSeasonStat 한 줄 (분석 입력 모양 + 시즌·스냅숏 시각) */
export interface SeasonStatRecord extends FplSeasonStatRow {
  season: string;
  snapshotAt: Date;
}

export interface PlayerDetailRecord {
  player: PlayerRecord;
  stints: StintRecord[];
  transfers: TransferRecord[];
  valuations: ValuationRecord[];
  issues: IssueRecord[];
  /** 이번 시즌 끝난 경기 기록 전부, 최신순 (결장 포함). 앞 5개가 최근 5경기 */
  matchStats: MatchStatRecord[];
  /** 시즌 출전 경기 수 (출전시간 > 0) */
  appearances: number;
  season: SeasonStatRecord | null;
  /** 지난 시즌들 프리미어리그 합계 (PlayerSeasonHistory, source fpl). 미집계 지표는 null 그대로 */
  pastSeasons?: PastSeasonLine[];
}
