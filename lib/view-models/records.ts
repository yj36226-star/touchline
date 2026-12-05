// lib/db/queries 가 돌려주는 원자료(record) 모양.
// Prisma 결과를 구조적으로 만족하도록 필요한 필드만 적는다.
// 순수 변환 함수(build-player.ts)가 이 타입만 알면 되므로 테스트에서 픽스처로 바로 만들 수 있다.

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
  nationality: string | null;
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

export interface MatchStatRecord {
  minutes: number;
  goals: number;
  assists: number;
  shots: number | null;
  xg: number | null;
  xa: number | null;
  match: {
    date: Date;
    finished: boolean;
    homeScore: number | null;
    awayScore: number | null;
    homeClubId: number;
    awayClubId: number;
    homeClub: { nameKo: string };
    awayClub: { nameKo: string };
  };
}

export interface SeasonStatRecord {
  season: string;
  position: "GK" | "DEF" | "MID" | "FWD";
  minutes: number;
  starts: number;
  goals: number;
  assists: number;
  xg: number;
  xa: number;
  cleanSheets: number;
  goalsConceded: number;
  saves: number;
  snapshotAt: Date;
}

export interface PlayerDetailRecord {
  player: PlayerRecord;
  stints: StintRecord[];
  transfers: TransferRecord[];
  valuations: ValuationRecord[];
  issues: IssueRecord[];
  /** 최신순 */
  recentStats: MatchStatRecord[];
  /** 시즌 출전 경기 수 (출전시간 > 0) */
  appearances: number;
  season: SeasonStatRecord | null;
}
