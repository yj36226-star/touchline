// 선수 사진 고르기 규칙 (Phase 8). 커먼즈 후보(선수 카테고리 파일 + P18) 중 가장 나은 한 장을 고른다.
// 규칙과 점수는 아래 상수에 모으고 docs/photo-rules.md 에 공개한다. 상수를 바꾸면 문서도 같이 고친다.
// 원칙: 확신이 없으면 지금 사진(위키데이터 P18 대표 사진)을 유지한다. 나빠지면 안 된다.
// 얼굴 인식은 하지 않는다. 제목·카테고리·설명·크기·촬영일 같은 메타데이터만 본다.
import type { CandidateFile } from "./commons";

/** 꼭 지켜야 하는 조건 (하나라도 어기면 후보에서 뺀다) */
export const PHOTO_REQUIREMENTS = {
  /** 사진 형식. SVG·영상·PDF 는 사람 사진이 아니다 */
  mimes: ["image/jpeg", "image/png"] as readonly string[],
  /** 짧은 변이 이보다 작으면 너무 작다 (px) */
  minShortSide: 400,
} as const;

/** 점수 (더하기·빼기). 같은 점수면 촬영일이 최근인 것, 그다음 파일 이름 순 */
export const PHOTO_WEIGHTS = {
  /** 현재 소속 구단 이름이 제목·카테고리·설명에 있고, 촬영일이 입단 이후 */
  currentClubConfirmed: 8,
  /** 현재 소속 구단 이름은 있지만 촬영일을 모름 */
  currentClubUndated: 3,
  /** 촬영일이 최근 2년 안 */
  recent2y: 2,
  /** 촬영일이 최근 2~4년 */
  recent4y: 1,
  /** 촬영일이 6년보다 오래됨 */
  old6y: -2,
  /** 제목에 "(cropped)": 사람이 한 명만 남도록 잘라 낸 사진인 경우가 많다 */
  cropped: 2,
  /** 세로 사진 (인물 위주) */
  portrait: 2,
  /** 짧은 변 1000px 이상 */
  hiRes: 1,
  /** 제목에 선수 이름이 있음 */
  nameInTitle: 1,
  /** 국가대표 경기·대회 사진 */
  nationalTeam: -5,
  /** 예전 구단 사진 (현재 구단 근거가 없을 때만) */
  formerClub: -4,
  /** 유소년·연령별 경기 */
  youth: -3,
  /** 다른 사람도 함께 찍힌 사진 */
  multiplePeople: -6,
} as const;

/** 사진 묶음 카테고리를 더 내려가 볼 이름 ("Declan Rice by year" → "Declan Rice in 2025") */
const GROUPING_SUBCAT = /\bby (?:year|season|club|team|month)\b/i;

/**
 * 하위 카테고리 고르기: 현재 구단 이름이 있는 것, 그다음 최근 연도("in 2025") 순. 국가대표·유소년·예전 구단은 뺀다.
 * 묶음 카테고리("by year")는 따로 돌려준다 (한 단계 더 내려가 볼 것)
 */
export function chooseSubcategories(subcats: string[], ctx: PickContext, max: number = PHOTO_THRESHOLDS.maxSubcategories) {
  const grouping = subcats.filter((c) => GROUPING_SUBCAT.test(c));
  const scored = subcats
    .filter((c) => !GROUPING_SUBCAT.test(c))
    .filter((c) => !NATIONAL_WORDS.test(c) && !YOUTH_WORDS.test(c) && !countryMatch(c))
    .map((c) => {
      const year = Number(c.match(/\b((?:19|20)\d{2})\b/)?.[1] ?? 0);
      const club = mentions(c, ctx.currentClubAliases);
      const former = !club && mentions(c, ctx.formerClubAliases);
      return { c, year, club, former };
    })
    .filter((x) => !x.former && (x.club || x.year >= ctx.today.getUTCFullYear() - 3))
    .sort((a, b) => Number(b.club) - Number(a.club) || b.year - a.year || (a.c < b.c ? -1 : 1));
  return { chosen: scored.slice(0, max).map((x) => x.c), grouping };
}

export const PHOTO_THRESHOLDS = {
  /** 세로 사진 기준: 높이 ≥ 너비 × 이 값 */
  portraitRatio: 1.1,
  hiResShortSide: 1000,
  /** 지금 사진보다 이만큼 점수가 높아야 바꾼다 */
  switchMargin: 2,
  /** 입단일을 모를 때 "현재 구단 사진"으로 인정하는 최근 기간(년) */
  undatedJoinRecentYears: 3,
  /** 카테고리 목록(가벼운 정보)에서 점수 순으로 추려 상세 정보를 받을 파일 수 (선수당) */
  shortlist: 10,
  /** 선수 카테고리에 바로 든 파일이 이보다 적으면 하위 카테고리("… in 2025", "… by year")도 본다 */
  subcategoryBelow: 10,
  /** 하위 카테고리는 이 수까지만 연다 (요청 수 제한) */
  maxSubcategories: 2,
} as const;

/** 사람 사진이 아닌 것 (제목 기준) */
const NON_PERSON =
  /\b(logo|crest|badge|emblem|stadium|arena|signature|autograph|statue|mural|sticker|trading card|banner|graffiti|wax figure|museum|display|exhibit\w*|map|diagram|chart|ticket|programme)\b/i;
/** 여러 사람이 찍힌 사진일 가능성이 큰 제목 */
const GROUP_WORDS = /\b(team photo|squad|line-?up|players|teammates|training session|celebrat\w*|trophy|parade|champions|huddle)\b/i;
const NATIONAL_WORDS =
  /\bnational (?:football |soccer )?(?:team|squad)\b|(?<!club )world cup\b|\buefa euro\b|\beuro 20\d\d\b|\bnations league\b|\bcopa am[eé]rica\b|\bafrica(?:n)? cup of nations\b|\bafcon\b|\basian cup\b|\bgold cup\b|\bolympic|\binternational friendly\b/i;
const YOUTH_WORDS = /\bU-?(?:1[5-9]|2[0-3])s?\b|\bunder-?(?:1[5-9]|2[0-3])s?\b|\byouth\b|\bacademy\b|\breserves\b|\bjuniors?\b/i;

/** 국가 이름 (국가대표 경기 제목 "England v Ghana" 식 판별용) */
export const COUNTRIES = [
  "England", "Scotland", "Wales", "Northern Ireland", "Republic of Ireland", "Ireland", "France", "Germany", "Spain",
  "Portugal", "Italy", "Netherlands", "Belgium", "Brazil", "Argentina", "Uruguay", "Colombia", "Ecuador", "Chile", "Peru",
  "Paraguay", "Bolivia", "Venezuela", "Mexico", "United States", "USA", "Canada", "Japan", "South Korea", "Korea Republic",
  "Australia", "Morocco", "Senegal", "Nigeria", "Ghana", "Egypt", "Cameroon", "Ivory Coast", "Côte d'Ivoire", "Algeria",
  "Tunisia", "Mali", "Croatia", "Serbia", "Switzerland", "Austria", "Denmark", "Sweden", "Norway", "Poland",
  "Czech Republic", "Czechia", "Ukraine", "Turkey", "Türkiye", "Greece", "Hungary", "Slovakia", "Slovenia", "Romania",
  "Georgia", "Iran", "Saudi Arabia", "Qatar", "Panama", "Costa Rica", "Jamaica", "Haiti", "New Zealand", "Iceland",
  "Finland", "Albania", "Bosnia and Herzegovina", "North Macedonia", "Montenegro", "Kosovo", "Israel", "Cape Verde",
  "Burkina Faso", "DR Congo", "Guinea", "Gabon", "Zambia", "South Africa", "Uzbekistan", "Jordan", "Iraq", "Curaçao",
  "Honduras", "Bulgaria", "Armenia", "Azerbaijan", "Kazakhstan", "Luxembourg", "Cyprus", "Faroe Islands", "Andorra",
  "Malta", "Moldova", "Lithuania", "Latvia", "Estonia", "Belarus", "Russia", "Liechtenstein", "San Marino", "Gibraltar",
] as const;

/** 구단 사진 판별에 쓰는 이름 (FPL short_name 기준). 없으면 구단 영어 이름에서 만든다 */
export const CLUB_PHOTO_ALIASES: Record<string, string[]> = {
  ARS: ["Arsenal"],
  CHE: ["Chelsea"],
  LIV: ["Liverpool"],
  MCI: ["Manchester City", "Man City"],
  MUN: ["Manchester United", "Man United", "Man Utd"],
  TOT: ["Tottenham Hotspur", "Tottenham", "Spurs"],
  AVL: ["Aston Villa"],
  NEW: ["Newcastle United", "Newcastle"],
  NFO: ["Nottingham Forest"],
  BHA: ["Brighton"],
  CRY: ["Crystal Palace"],
  EVE: ["Everton"],
  FUL: ["Fulham"],
  BRE: ["Brentford"],
  BOU: ["Bournemouth"],
  LEE: ["Leeds United", "Leeds"],
  SUN: ["Sunderland"],
};

const CLUB_TOKENS = /^(?:A\.?F\.?C\.?|F\.?C\.?|C\.?F\.?|S\.?C\.?|S\.?L\.?|F\.?K\.?|S\.?K\.?|B\.?K\.?|S\.?V\.?|AS|SS|US|AC|CD|RC|RCD|SD|UD|CA|SE|EC|SA|SAD|S\.?A\.?D\.?|1\.)$/i;

/** "Brighton & Hove Albion F.C." → ["Brighton & Hove Albion"]. 4글자 미만이면 버린다 */
export function clubAliasesFromName(nameEn: string): string[] {
  const words = nameEn.replace(/\s*\([^)]*\)/g, "").split(/\s+/).filter(Boolean);
  const core = words.filter((w) => !CLUB_TOKENS.test(w));
  const alias = (core.length ? core : words).join(" ").trim();
  return alias.length >= 4 ? [alias] : [];
}

export interface PickContext {
  /** 선수 영어 이름 */
  playerName: string;
  /** 선수 커먼즈 카테고리 (P373) */
  ownCategory: string | null;
  /** 후보를 P373 카테고리에서 모았으면 true, 이름으로 짐작한 카테고리면 false */
  categoryFromWikidata: boolean;
  currentClubAliases: string[];
  formerClubAliases: string[];
  /** 현재 구단 입단일 (위키데이터 소속 이력) */
  joinedAt: Date | null;
  today: Date;
}

export interface TakenDate {
  date: Date;
  precision: "day" | "year";
}

export interface PhotoFeatures {
  takenAt: TakenDate | null;
  clubMentioned: boolean;
  /** 현재 구단 이름이 있고 촬영일이 입단 이후 → "현재 소속팀 사진" */
  currentClubConfirmed: boolean;
  nationalTeam: boolean;
  formerClub: boolean;
  youth: boolean;
  cropped: boolean;
  portrait: boolean;
  shortSide: number;
  nameInTitle: boolean;
  /** 이 선수 말고 다른 인물 카테고리 수 */
  otherPeople: number;
  groupTitle: boolean;
  multiplePeople: boolean;
  /** 한 사람 사진이라고 볼 만함: 여러 명 신호가 없고, 잘라 낸 사진이거나 세로 사진 */
  singlePerson: boolean;
}

export interface ScoredCandidate {
  file: CandidateFile;
  /** 꼭 지킬 조건을 통과했나 */
  eligible: boolean;
  excludedReason: string | null;
  score: number;
  features: PhotoFeatures;
  /** 점수 내역 (로그용) */
  reasons: string[];
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

function fold(s: string): string {
  return s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[øœ]/g, "o")
    .replace(/æ/g, "ae")
    .replace(/ß/g, "ss")
    .replace(/[đð]/g, "d")
    .replace(/ł/g, "l")
    .replace(/ı/g, "i");
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** 단어 경계로 이름을 찾는다 (악센트·대소문자 무시) */
export function mentions(text: string, names: string[]): boolean {
  const t = fold(text);
  return names.some((n) => {
    const f = fold(n).trim();
    if (!f) return false;
    return new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(f)}(?![\\p{L}\\p{N}])`, "u").test(t);
  });
}

function titleText(fileName: string): string {
  return fileName.replace(/\.[a-z0-9]+$/i, "").replace(/_/g, " ");
}

function utcDay(y: number, m: number, d: number): Date | null {
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  return new Date(Date.UTC(y, m - 1, d));
}

/** 촬영일: DateTimeOriginal → 제목 → 카테고리 순. 연도만 알면 precision "year" */
export function parseTakenDate(file: Pick<CandidateFile, "dateTaken" | "fileName" | "categories">): TakenDate | null {
  const sources = [file.dateTaken ?? "", titleText(file.fileName), file.categories.join(" | ")];
  for (const s of sources) {
    const iso = s.match(/\b((?:19|20)\d{2})[-:.](\d{2})[-:.](\d{2})\b/);
    if (iso) {
      const d = utcDay(Number(iso[1]), Number(iso[2]), Number(iso[3]));
      if (d) return { date: d, precision: "day" };
    }
    const dmy = s.match(new RegExp(`\\b(\\d{1,2}) (${MONTHS.join("|")}) ((?:19|20)\\d{2})\\b`, "i"));
    if (dmy) {
      const d = utcDay(Number(dmy[3]), MONTHS.indexOf(dmy[2].toLowerCase()) + 1, Number(dmy[1]));
      if (d) return { date: d, precision: "day" };
    }
    const dmyShort = s.match(new RegExp(`\\b(\\d{1,2}) (${MONTHS.join("|")}) (\\d{2})\\b`, "i"));
    if (dmyShort) {
      const d = utcDay(2000 + Number(dmyShort[3]), MONTHS.indexOf(dmyShort[2].toLowerCase()) + 1, Number(dmyShort[1]));
      if (d) return { date: d, precision: "day" };
    }
  }
  for (const s of sources) {
    const y = s.match(/\b((?:19|20)\d{2})\b/);
    if (y) return { date: new Date(Date.UTC(Number(y[1]), 6, 1)), precision: "year" };
  }
  return null;
}

const META_CATEGORY =
  /\b(files?|photo(?:graph)?s?|images?|pictures?|work|warning|template|extracted|retouched|portraits?|licen[cs]e|cc-|uploads?|stadium|f\.?c\.?|a\.?f\.?c\.?|club|team|football|soccer|players?|match|cup|league|season|by|from|with|of|at|the|and|in|on|people|men|women|ball|kit|training|supporters|fans|referees?|association|celebrations?|quality|media|needing|categor\w*|wiki\w*|commons|uefa|fifa|premier|sports?|unidentified|taken|location|camera|nikon|canon|sony)\b/i;
const NAME_PARTICLE = /^(?:van|von|der|den|de|da|das|do|dos|di|del|della|le|la|el|al|bin|ben|mac|mc|st\.?|jr\.?)$/i;
const COUNTRY_SET = new Set(COUNTRIES.map((c) => fold(c)));

/** 카테고리가 사람 이름처럼 보이나 ("Mason Mount", "Gabriel Jesus in 2023", "Nick Pope (association football player)") */
export function looksLikePerson(category: string): boolean {
  const base = category
    .replace(/\s*\([^)]*\)/g, "")
    .replace(/ in \d{4}$/, "")
    .trim();
  if (!base || /\d/.test(base) || META_CATEGORY.test(base)) return false;
  if (COUNTRY_SET.has(fold(base))) return false;
  const words = base.split(/\s+/);
  if (words.length > 5) return false;
  return words.every((w) => NAME_PARTICLE.test(w) || /^[\p{Lu}][\p{L}'’.-]*$/u.test(w));
}

function nameTokens(name: string): string[] {
  return fold(name)
    .split(/[\s-]+/)
    .filter((t) => t.length >= 3 && !NAME_PARTICLE.test(t));
}

/** 카테고리가 이 선수 자신을 가리키나 */
function isSelf(category: string, ctx: PickContext): boolean {
  const base = category.replace(/\s*\([^)]*\)/g, "").replace(/ in \d{4}$/, "").trim();
  if (ctx.ownCategory && fold(base) === fold(ctx.ownCategory.replace(/\s*\([^)]*\)/g, "").trim())) return true;
  return fold(base) === fold(ctx.playerName);
}

function countryMatch(text: string): boolean {
  const alt = COUNTRIES.map((c) => escapeRe(fold(c))).join("|");
  const t = fold(text);
  const vs = new RegExp(`(?<![\\p{L}])(?:${alt})\\s+(?:v|vs\\.?|–|-|\\d+\\s*[–-]\\s*\\d+)\\s+(?:${alt})(?![\\p{L}])`, "u");
  return vs.test(t);
}

function yearsBetween(a: Date, b: Date): number {
  return (b.getTime() - a.getTime()) / (365.25 * 24 * 3600 * 1000);
}

/**
 * 후보 하나를 평가한다. prescreen: 카테고리 목록의 가벼운 정보(라이선스·촬영자 없음)로 미리 추릴 때 true.
 * 이때는 라이선스·촬영자 조건을 건너뛴다 (상세 정보를 받은 뒤 다시 평가한다).
 */
export function evaluateCandidate(file: CandidateFile, ctx: PickContext, opts: { prescreen?: boolean } = {}): ScoredCandidate {
  const W = PHOTO_WEIGHTS;
  const T = PHOTO_THRESHOLDS;
  const title = titleText(file.fileName);
  const cats = file.categories.join(" | ");
  const everything = `${title} | ${cats} | ${file.description}`;
  const takenAt = parseTakenDate(file);
  const shortSide = Math.min(file.width, file.height);

  const clubMentioned = mentions(everything, ctx.currentClubAliases);
  let afterJoin = false;
  if (takenAt) {
    if (ctx.joinedAt) {
      afterJoin =
        takenAt.precision === "day"
          ? takenAt.date.getTime() >= ctx.joinedAt.getTime()
          : takenAt.date.getUTCFullYear() > ctx.joinedAt.getUTCFullYear();
    } else {
      afterJoin = yearsBetween(takenAt.date, ctx.today) <= T.undatedJoinRecentYears;
    }
  }
  const nationalTeam = NATIONAL_WORDS.test(`${title} | ${cats}`) || countryMatch(`${title} | ${cats}`);
  const currentClubConfirmed = clubMentioned && afterJoin && !nationalTeam;
  const formerClub = !currentClubConfirmed && mentions(`${title} | ${cats}`, ctx.formerClubAliases);
  const youth = YOUTH_WORDS.test(`${title} | ${cats}`);
  const cropped = /\(cropped\)|\bcropped\b|\bcrop\b/i.test(title);
  const portrait = file.height >= file.width * T.portraitRatio;
  const nameInTitle = nameTokens(ctx.playerName).some((t) => fold(title).includes(t));
  const otherPeople = file.categories.filter((c) => looksLikePerson(c) && !isSelf(c, ctx)).length;
  const groupTitle = GROUP_WORDS.test(title);
  const multiplePeople = otherPeople > 0 || groupTitle;
  const singlePerson = !multiplePeople && (cropped || portrait);

  const features: PhotoFeatures = {
    takenAt,
    clubMentioned,
    currentClubConfirmed,
    nationalTeam,
    formerClub,
    youth,
    cropped,
    portrait,
    shortSide,
    nameInTitle,
    otherPeople,
    groupTitle,
    multiplePeople,
    singlePerson,
  };

  let excludedReason: string | null = null;
  if (!opts.prescreen && !file.license) excludedReason = `허용되지 않은 라이선스(${file.rawLicense ?? "표기 없음"})`;
  else if (!opts.prescreen && !file.author) excludedReason = "촬영자 정보 없음";
  else if (!PHOTO_REQUIREMENTS.mimes.includes(file.mime)) excludedReason = `사진 형식 아님(${file.mime})`;
  else if (shortSide < PHOTO_REQUIREMENTS.minShortSide) excludedReason = `너무 작음(${file.width}×${file.height})`;
  else if (NON_PERSON.test(title)) excludedReason = "사람 사진이 아닌 듯함(로고·경기장 등)";

  const reasons: string[] = [];
  let score = 0;
  const add = (w: number, why: string) => {
    score += w;
    reasons.push(`${w > 0 ? "+" : ""}${w} ${why}`);
  };
  if (currentClubConfirmed) add(W.currentClubConfirmed, "현재 구단·입단 이후");
  else if (clubMentioned && !takenAt && !nationalTeam) add(W.currentClubUndated, "현재 구단(촬영일 모름)");
  if (takenAt) {
    const age = yearsBetween(takenAt.date, ctx.today);
    if (age <= 2) add(W.recent2y, "최근 2년");
    else if (age <= 4) add(W.recent4y, "최근 4년");
    else if (age > 6) add(W.old6y, "6년 넘음");
  }
  if (cropped) add(W.cropped, "잘라 낸 사진");
  if (portrait) add(W.portrait, "세로 사진");
  if (shortSide >= T.hiResShortSide) add(W.hiRes, "해상도 충분");
  if (nameInTitle) add(W.nameInTitle, "제목에 이름");
  if (nationalTeam) add(W.nationalTeam, "국가대표");
  if (formerClub) add(W.formerClub, "예전 구단");
  if (youth) add(W.youth, "유소년·연령별");
  if (multiplePeople) add(W.multiplePeople, `여러 명(${groupTitle ? "제목" : `다른 인물 ${otherPeople}`})`);

  return { file, eligible: excludedReason === null, excludedReason, score, features, reasons };
}

export type PickKind = "keep" | "switch" | "new" | "none";

export interface PickResult {
  kind: PickKind;
  chosen: ScoredCandidate | null;
  baseline: ScoredCandidate | null;
  /** 쉬운 말 설명 (로그·보고서) */
  why: string;
}

function compare(a: ScoredCandidate, b: ScoredCandidate): number {
  if (b.score !== a.score) return b.score - a.score;
  const ta = a.features.takenAt?.date.getTime() ?? 0;
  const tb = b.features.takenAt?.date.getTime() ?? 0;
  if (tb !== ta) return tb - ta;
  return a.file.fileName < b.file.fileName ? -1 : a.file.fileName > b.file.fileName ? 1 : 0;
}

/**
 * 카테고리 목록(가벼운 정보)에서 상세 정보를 받을 파일을 점수 순으로 추린다.
 * 꼭 지킬 조건(형식·크기·사람 사진)을 통과하고 여러 명 사진이 아닌 것만. 커먼즈 요청을 줄이기 위한 단계다
 */
export function shortlistCandidates(files: CandidateFile[], ctx: PickContext, size: number = PHOTO_THRESHOLDS.shortlist): CandidateFile[] {
  return files
    .map((f) => evaluateCandidate(f, ctx, { prescreen: true }))
    .filter((c) => c.eligible && !c.features.multiplePeople)
    .sort(compare)
    .slice(0, size)
    .map((c) => c.file);
}

/** 바꿔도 될 만큼 확실한 후보인가 */
export function isConfident(c: ScoredCandidate, ctx: PickContext): boolean {
  const f = c.features;
  // 제목에 이름이 없으면 잘라 낸 사진만 (경기 전경·전시물 같은 사진을 피한다)
  return (
    c.eligible &&
    f.singlePerson &&
    !f.nationalTeam &&
    !f.youth &&
    f.currentClubConfirmed &&
    (f.nameInTitle || f.cropped) &&
    (ctx.categoryFromWikidata || f.nameInTitle)
  );
}

/**
 * baseline: 지금 사진(P18). 라이선스·촬영자가 확인되면 유지 후보가 된다 (크기·형식 규칙은 지금 사진에 소급하지 않는다).
 * 1) 지금 사진이 있으면: 확실한 후보가 지금 사진보다 switchMargin 이상 높을 때만 바꾼다.
 * 2) 지금 사진이 없으면: 확실한 후보, 없으면 한 사람 사진 + 국가대표·유소년 아님(P373 카테고리 파일만)으로 새로 넣는다.
 */
export function pickPhoto(baselineFile: CandidateFile | null, candidates: CandidateFile[], ctx: PickContext): PickResult {
  const baseline = baselineFile ? evaluateCandidate(baselineFile, ctx) : null;
  const baselineOk = baseline && baseline.file.license && baseline.file.author ? baseline : null;
  const seen = new Set<string>();
  const scored: ScoredCandidate[] = [];
  for (const f of candidates) {
    if (seen.has(f.fileName)) continue;
    seen.add(f.fileName);
    scored.push(evaluateCandidate(f, ctx));
  }
  const confident = scored.filter((c) => isConfident(c, ctx)).sort(compare);

  if (baselineOk) {
    const best = confident.find((c) => c.file.fileName !== baselineOk.file.fileName);
    if (best && best.score >= baselineOk.score + PHOTO_THRESHOLDS.switchMargin) {
      const what = baselineOk.features.currentClubConfirmed ? "더 나은 현재 구단 사진" : "현재 구단 사진으로 교체";
      return { kind: "switch", chosen: best, baseline: baselineOk, why: `${what} (점수 ${baselineOk.score} → ${best.score})` };
    }
    return {
      kind: "keep",
      chosen: baselineOk,
      baseline: baselineOk,
      why: baselineOk.features.currentClubConfirmed ? "지금 사진이 이미 현재 구단 사진" : best ? "더 나은 후보가 충분히 낫지 않음" : "확실한 현재 구단 사진 후보 없음",
    };
  }

  if (confident.length) return { kind: "new", chosen: confident[0], baseline, why: "대표 사진이 없어 현재 구단 사진으로 채움" };
  if (ctx.categoryFromWikidata) {
    const fallback = scored
      .filter((c) => c.eligible && c.features.singlePerson && !c.features.nationalTeam && !c.features.youth && (c.features.nameInTitle || c.features.cropped))
      .sort(compare);
    if (fallback.length) return { kind: "new", chosen: fallback[0], baseline, why: "대표 사진이 없어 한 사람 사진으로 채움" };
  }
  return { kind: "none", chosen: null, baseline, why: baseline ? `지금 사진 사용 불가(${baseline.excludedReason ?? "라이선스"}) · 대체 후보 없음` : "후보 없음" };
}
