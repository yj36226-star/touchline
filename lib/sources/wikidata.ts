// 위키데이터 SPARQL 클라이언트 (CC0). 커뮤니티 편집이라 오류가 있을 수 있다.
// User-Agent 필수 (http.ts 가 HTTP_USER_AGENT 를 붙인다). 갱신 주기: 주 1회 (CLAUDE.md 10장).
import { z } from "zod";
import { createThrottle, fetchJson, type HttpClientConfig } from "./http";

export const WIKIDATA_SPARQL = "https://query.wikidata.org/sparql";
export const WIKIDATA_TTL_MS = 7 * 24 * 60 * 60 * 1000;
/** 위키데이터 질의 사이 최소 간격. 연속 질의에 HTTP 429 를 받은 적이 있다 (2026-12-05). */
export const WIKIDATA_MIN_INTERVAL_MS = 2000;

/** 위키데이터 날짜 정밀도: 9 = 연, 10 = 월, 11 = 일 */
export type DatePrecision = 9 | 10 | 11;

const bindingValue = z.object({ value: z.string() });
const sparqlSchema = z.object({
  results: z.object({ bindings: z.array(z.record(z.string(), bindingValue)) }),
});
type Row = Record<string, string | undefined>;

const QID_RE = /^Q\d+$/;

export function assertQids(qids: string[]): void {
  for (const q of qids) if (!QID_RE.test(q)) throw new Error(`잘못된 QID: ${q}`);
}

function qidOf(uri: string | undefined): string | null {
  if (!uri) return null;
  const m = uri.match(/\/entity\/(Q\d+)$/);
  return m ? m[1] : null;
}

/** "http://commons.wikimedia.org/wiki/Special:FilePath/A%20B.jpg" → "A B.jpg" */
export function commonsFileName(uri: string | undefined): string | null {
  if (!uri) return null;
  const m = uri.match(/Special:FilePath\/(.+)$/);
  if (!m) return null;
  try {
    return decodeURIComponent(m[1]);
  } catch {
    return null;
  }
}

/** 정밀도가 day 가 아니면 날짜를 그대로 믿지 않는다. 연·월 정밀도는 값과 함께 정밀도를 돌려준다. */
export function parseWikidataTime(
  value: string | undefined,
  precision: string | undefined,
): { date: Date; precision: DatePrecision } | null {
  if (!value) return null;
  const p = Number(precision ?? 11);
  if (p < 9) return null; // 10년·세기 단위는 쓰지 않는다
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return { date: d, precision: Math.min(11, p) as DatePrecision };
}

export function footFromLabels(labels: string[]): "LEFT" | "RIGHT" | "BOTH" | null {
  const set = new Set<"LEFT" | "RIGHT" | "BOTH">();
  for (const l of labels) {
    if (/ambi|both|two-footed/i.test(l)) set.add("BOTH");
    else if (/left/i.test(l)) set.add("LEFT");
    else if (/right/i.test(l)) set.add("RIGHT");
  }
  if (set.size === 1) return [...set][0];
  if (set.has("BOTH") || (set.has("LEFT") && set.has("RIGHT"))) return "BOTH";
  return null;
}

export interface WikidataPlayer {
  qid: string;
  labelEn: string | null;
  labelKo: string | null;
  /** 일 단위 정밀도일 때만 채운다. */
  birthDate: Date | null;
  nationalities: { ko: string | null; en: string | null }[];
  positions: { ko: string | null; en: string | null }[];
  foot: "LEFT" | "RIGHT" | "BOTH" | null;
  imageFile: string | null;
}

export interface WikidataCareerEntry {
  playerQid: string;
  clubQid: string;
  clubEn: string | null;
  clubKo: string | null;
  start: { date: Date; precision: DatePrecision } | null;
  end: { date: Date; precision: DatePrecision } | null;
  isLoan: boolean;
  isNationalTeam: boolean;
}

export interface WikidataCandidate {
  qid: string;
  labelEn: string | null;
  birthDate: string; // YYYY-MM-DD
  clubQids: string[];
}

export function buildDetailsQuery(qids: string[]): string {
  assertQids(qids);
  return `SELECT ?p ?labelEn ?labelKo ?dob ?dobPrec ?nat ?natLabelKo ?natLabelEn ?pos ?posLabelKo ?posLabelEn ?footLabel ?image WHERE {
  VALUES ?p { ${qids.map((q) => `wd:${q}`).join(" ")} }
  OPTIONAL { ?p rdfs:label ?labelEn FILTER(lang(?labelEn)="en") }
  OPTIONAL { ?p rdfs:label ?labelKo FILTER(lang(?labelKo)="ko") }
  OPTIONAL { ?p p:P569/psv:P569 [ wikibase:timeValue ?dob ; wikibase:timePrecision ?dobPrec ] }
  OPTIONAL { ?p wdt:P27 ?nat .
    OPTIONAL { ?nat rdfs:label ?natLabelKo FILTER(lang(?natLabelKo)="ko") }
    OPTIONAL { ?nat rdfs:label ?natLabelEn FILTER(lang(?natLabelEn)="en") } }
  OPTIONAL { ?p wdt:P413 ?pos .
    OPTIONAL { ?pos rdfs:label ?posLabelKo FILTER(lang(?posLabelKo)="ko") }
    OPTIONAL { ?pos rdfs:label ?posLabelEn FILTER(lang(?posLabelEn)="en") } }
  OPTIONAL { ?p wdt:P552 ?foot . ?foot rdfs:label ?footLabel FILTER(lang(?footLabel)="en") }
  OPTIONAL { ?p wdt:P18 ?image }
}`;
}

/** 커먼즈 카테고리(P373) 질의 (Phase 8 사진 후보). 값은 "Bukayo Saka" 처럼 "Category:" 없이 온다 */
export function buildCommonsCategoryQuery(qids: string[]): string {
  assertQids(qids);
  return `SELECT ?p ?cat WHERE {
  VALUES ?p { ${qids.map((q) => `wd:${q}`).join(" ")} }
  ?p wdt:P373 ?cat .
}`;
}

/** P373 이 여러 개면 이름 순 첫 값 (실행마다 같도록) */
export function parseCommonsCategories(data: unknown): Map<string, string> {
  const out = new Map<string, string>();
  for (const r of rows(data)) {
    const qid = qidOf(r.p);
    const cat = r.cat?.trim();
    if (!qid || !cat) continue;
    const prev = out.get(qid);
    if (!prev || cat < prev) out.set(qid, cat);
  }
  return out;
}

export function buildCareerQuery(qids: string[]): string {
  assertQids(qids);
  return `SELECT ?p ?st ?club ?clubLabelEn ?clubLabelKo ?start ?startPrec ?end ?endPrec ?acqLabel ?isNat WHERE {
  VALUES ?p { ${qids.map((q) => `wd:${q}`).join(" ")} }
  ?p p:P54 ?st . ?st ps:P54 ?club .
  OPTIONAL { ?st pqv:P580 [ wikibase:timeValue ?start ; wikibase:timePrecision ?startPrec ] }
  OPTIONAL { ?st pqv:P582 [ wikibase:timeValue ?end ; wikibase:timePrecision ?endPrec ] }
  OPTIONAL { ?st pq:P1642 ?acq . ?acq rdfs:label ?acqLabel FILTER(lang(?acqLabel)="en") }
  OPTIONAL { ?club rdfs:label ?clubLabelEn FILTER(lang(?clubLabelEn)="en") }
  OPTIONAL { ?club rdfs:label ?clubLabelKo FILTER(lang(?clubLabelKo)="ko") }
  BIND(EXISTS { ?club wdt:P31/wdt:P279* wd:Q1194951 } AS ?isNat)
}`;
}

export function buildCandidatesQuery(birthDates: string[]): string {
  for (const d of birthDates) if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Error(`잘못된 날짜: ${d}`);
  const values = birthDates.map((d) => `"${d}T00:00:00Z"^^xsd:dateTime`).join(" ");
  return `SELECT ?p ?dob (SAMPLE(?l) AS ?labelEn) (GROUP_CONCAT(DISTINCT STR(?club); separator=" ") AS ?clubs) WHERE {
  VALUES ?dob { ${values} }
  ?p wdt:P569 ?dob ; wdt:P106 wd:Q937857 .
  OPTIONAL { ?p rdfs:label ?l FILTER(lang(?l)="en") }
  OPTIONAL { ?p wdt:P54 ?club }
} GROUP BY ?p ?dob`;
}

/**
 * 구단 페이지용 정보 질의 (Phase 1c). 구단 여러 개를 질의 하나로 받는다 (UNION, 추가 호출 최소).
 * kind: inception(P571 창단) | venue(P115 홈 경기장) | capacity(경기장 P1083 수용 인원, P585 기준 시점)
 *     | coach(P286 감독, P580·P582 시작·종료) | website(P856). 폐기(deprecated) 순위 진술은 뺀다.
 */
export function buildClubProfileQuery(qids: string[]): string {
  assertQids(qids);
  // 라벨 OPTIONAL 은 ?item 이 있는 분기 안에만 둔다 (밖에 두면 ?item 이 빈 분기에서 전체 라벨을 훑어 시간 초과)
  const labels = `OPTIONAL { ?item rdfs:label ?labelEn FILTER(lang(?labelEn)="en") }
    OPTIONAL { ?item rdfs:label ?labelKo FILTER(lang(?labelKo)="ko") }`;
  return `SELECT ?club ?kind ?item ?labelEn ?labelKo ?time ?prec ?end ?rank ?num ?url WHERE {
  VALUES ?club { ${qids.map((q) => `wd:${q}`).join(" ")} }
  {
    BIND("inception" AS ?kind)
    ?club p:P571 ?st . ?st psv:P571 [ wikibase:timeValue ?time ; wikibase:timePrecision ?prec ] ; wikibase:rank ?rank .
  } UNION {
    BIND("venue" AS ?kind)
    ?club p:P115 ?st . ?st ps:P115 ?item ; wikibase:rank ?rank .
    OPTIONAL { ?st pqv:P580 [ wikibase:timeValue ?time ; wikibase:timePrecision ?prec ] }
    OPTIONAL { ?st pq:P582 ?end }
    ${labels}
  } UNION {
    BIND("capacity" AS ?kind)
    ?club wdt:P115 ?item . ?item p:P1083 ?cst . ?cst ps:P1083 ?num ; wikibase:rank ?rank .
    OPTIONAL { ?cst pq:P585 ?time }
  } UNION {
    BIND("coach" AS ?kind)
    ?club p:P286 ?st . ?st ps:P286 ?item ; wikibase:rank ?rank .
    OPTIONAL { ?st pqv:P580 [ wikibase:timeValue ?time ; wikibase:timePrecision ?prec ] }
    OPTIONAL { ?st pq:P582 ?end }
    ${labels}
  } UNION {
    BIND("website" AS ?kind)
    ?club p:P856 ?st . ?st ps:P856 ?url ; wikibase:rank ?rank .
  }
  FILTER(?rank != wikibase:DeprecatedRank)
}`;
}

export interface WikidataClubProfile {
  qid: string;
  founded: { date: Date; precision: DatePrecision } | null;
  stadium: { qid: string; nameEn: string | null; nameKo: string | null; capacity: number | null } | null;
  /** 종료일이 없는(또는 미래인) 감독 진술만. 끝난 감독을 현재 감독으로 보여 주지 않는다. */
  headCoach: { qid: string; nameEn: string | null; nameKo: string | null; since: { date: Date; precision: DatePrecision } | null } | null;
  officialWebsite: string | null;
}

interface ClubStmt {
  item: string | null;
  labelEn: string | null;
  labelKo: string | null;
  time: { date: Date; precision: DatePrecision } | null;
  rawTime: string | null;
  end: Date | null;
  preferred: boolean;
  num: number | null;
  url: string | null;
}

/** 현재 진술 고르기: 종료일 없음(또는 asOf 이후) → 우선(preferred) 순위 → 시작이 가장 늦은 것 → QID 순 */
function pickCurrent(list: ClubStmt[], asOf: Date): ClubStmt | null {
  const open = list.filter((x) => x.item && (!x.end || x.end.getTime() > asOf.getTime()));
  open.sort(
    (a, b) =>
      Number(b.preferred) - Number(a.preferred) ||
      (b.time?.date.getTime() ?? -Infinity) - (a.time?.date.getTime() ?? -Infinity) ||
      (a.item! < b.item! ? -1 : 1),
  );
  return open[0] ?? null;
}

export function parseClubProfiles(data: unknown, asOf: Date = new Date()): Map<string, WikidataClubProfile> {
  const byClub = new Map<string, Record<string, ClubStmt[]>>();
  const seen = new Set<string>();
  for (const r of rows(data)) {
    const club = qidOf(r.club);
    const kind = r.kind;
    if (!club || !kind) continue;
    const key = [club, kind, r.item, r.time, r.end, r.num, r.url, r.rank].join("|");
    if (seen.has(key)) continue; // 라벨 언어 조합 때문에 같은 진술이 여러 줄로 올 수 있다
    seen.add(key);
    const kinds = byClub.get(club) ?? {};
    const end = r.end ? new Date(r.end) : null;
    (kinds[kind] ??= []).push({
      item: qidOf(r.item),
      labelEn: r.labelEn ?? null,
      labelKo: r.labelKo ?? null,
      time: parseWikidataTime(r.time, r.prec),
      rawTime: r.time ?? null,
      end: end && !Number.isNaN(end.getTime()) ? end : null,
      preferred: (r.rank ?? "").endsWith("PreferredRank"),
      num: r.num !== undefined && Number.isFinite(Number(r.num)) ? Math.round(Number(r.num)) : null,
      url: r.url ?? null,
    });
    byClub.set(club, kinds);
  }
  const out = new Map<string, WikidataClubProfile>();
  for (const [qid, k] of byClub) {
    // 창단: 우선 순위 → 가장 이른 날짜
    const inc = [...(k.inception ?? [])]
      .filter((x) => x.time)
      .sort((a, b) => Number(b.preferred) - Number(a.preferred) || a.time!.date.getTime() - b.time!.date.getTime())[0];
    const venue = pickCurrent(k.venue ?? [], asOf);
    // 수용 인원: 지금 경기장의 값 중 우선 순위 → 기준 시점(P585)이 가장 늦은 것 → 큰 값
    const caps = (k.capacity ?? [])
      .filter((x) => venue && x.item === venue.item && x.num !== null && x.num > 0)
      .sort(
        (a, b) =>
          Number(b.preferred) - Number(a.preferred) ||
          (b.rawTime ? Date.parse(b.rawTime) : -Infinity) - (a.rawTime ? Date.parse(a.rawTime) : -Infinity) ||
          b.num! - a.num!,
      );
    const coach = pickCurrent(k.coach ?? [], asOf);
    const site = [...(k.website ?? [])]
      .filter((x) => x.url && /^https?:\/\//.test(x.url))
      .sort((a, b) => Number(b.preferred) - Number(a.preferred) || (a.url! < b.url! ? -1 : 1))[0];
    out.set(qid, {
      qid,
      founded: inc?.time ?? null,
      stadium: venue ? { qid: venue.item!, nameEn: venue.labelEn, nameKo: venue.labelKo, capacity: caps[0]?.num ?? null } : null,
      headCoach: coach ? { qid: coach.item!, nameEn: coach.labelEn, nameKo: coach.labelKo, since: coach.time } : null,
      officialWebsite: site?.url ?? null,
    });
  }
  return out;
}

function rows(data: unknown): Row[] {
  const parsed = sparqlSchema.parse(data);
  return parsed.results.bindings.map((b) => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v.value])));
}

function pushUnique<T>(list: T[], item: T, key: (t: T) => string): void {
  if (!list.some((x) => key(x) === key(item))) list.push(item);
}

export function parseDetails(data: unknown): Map<string, WikidataPlayer> {
  const out = new Map<string, WikidataPlayer & { _foot: string[] }>();
  for (const r of rows(data)) {
    const qid = qidOf(r.p);
    if (!qid) continue;
    let p = out.get(qid);
    if (!p) {
      const dob = parseWikidataTime(r.dob, r.dobPrec);
      p = {
        qid,
        labelEn: r.labelEn ?? null,
        labelKo: r.labelKo ?? null,
        birthDate: dob && dob.precision === 11 ? dob.date : null,
        nationalities: [],
        positions: [],
        foot: null,
        imageFile: null,
        _foot: [],
      };
      out.set(qid, p);
    }
    if (r.nat) pushUnique(p.nationalities, { ko: r.natLabelKo ?? null, en: r.natLabelEn ?? null }, (x) => `${x.en}|${x.ko}`);
    if (r.pos) pushUnique(p.positions, { ko: r.posLabelKo ?? null, en: r.posLabelEn ?? null }, (x) => `${x.en}|${x.ko}`);
    if (r.footLabel && !p._foot.includes(r.footLabel)) p._foot.push(r.footLabel);
    // 대표 사진이 여러 장이면 파일명 순으로 첫 장 (실행마다 결과가 같도록)
    const img = commonsFileName(r.image);
    if (img && (!p.imageFile || img < p.imageFile)) p.imageFile = img;
  }
  const result = new Map<string, WikidataPlayer>();
  for (const [qid, p] of out) {
    const { _foot, ...rest } = p;
    result.set(qid, { ...rest, foot: footFromLabels(_foot) });
  }
  return result;
}

export function parseCareer(data: unknown): Map<string, WikidataCareerEntry[]> {
  const out = new Map<string, WikidataCareerEntry[]>();
  const seen = new Set<string>();
  for (const r of rows(data)) {
    const playerQid = qidOf(r.p);
    const clubQid = qidOf(r.club);
    if (!playerQid || !clubQid) continue;
    // 같은 진술(statement)이 레이블 언어 조합 때문에 여러 줄로 올 수 있다
    const key = `${r.st}|${r.start}|${r.end}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const list = out.get(playerQid) ?? [];
    list.push({
      playerQid,
      clubQid,
      clubEn: r.clubLabelEn ?? null,
      clubKo: r.clubLabelKo ?? null,
      start: parseWikidataTime(r.start, r.startPrec),
      end: parseWikidataTime(r.end, r.endPrec),
      isLoan: /loan/i.test(r.acqLabel ?? ""),
      isNationalTeam: r.isNat === "true",
    });
    out.set(playerQid, list);
  }
  for (const list of out.values()) {
    list.sort((a, b) => (a.start?.date.getTime() ?? 0) - (b.start?.date.getTime() ?? 0));
  }
  return out;
}

export function parseCandidates(data: unknown): WikidataCandidate[] {
  const out: WikidataCandidate[] = [];
  for (const r of rows(data)) {
    const qid = qidOf(r.p);
    if (!qid || !r.dob) continue;
    out.push({
      qid,
      labelEn: r.labelEn || null,
      birthDate: r.dob.slice(0, 10),
      clubQids: (r.clubs ?? "")
        .split(" ")
        .map((u) => qidOf(u))
        .filter((q): q is string => !!q),
    });
  }
  return out;
}

/**
 * 구단 로고 이미지(P154) 질의 (Phase 4d 구단 엠블럼). 폐기(deprecated) 순위는 뺀다.
 * 값은 커먼즈 파일(Special:FilePath 주소). 라이선스는 커먼즈 API 로 따로 확인한다.
 */
export function buildClubLogoQuery(qids: string[]): string {
  assertQids(qids);
  return `SELECT ?club ?logo ?rank WHERE {
  VALUES ?club { ${qids.map((q) => `wd:${q}`).join(" ")} }
  ?club p:P154 ?st . ?st ps:P154 ?logo ; wikibase:rank ?rank .
  FILTER(?rank != wikibase:DeprecatedRank)
}`;
}

/** 구단 QID → 커먼즈 로고 파일명. 진술이 여럿이면 선호(preferred) 순위, 같으면 파일명 순으로 하나. */
export function parseClubLogos(data: unknown): Map<string, string> {
  const rows = sparqlSchema.parse(data).results.bindings;
  const best = new Map<string, { file: string; preferred: boolean }>();
  for (const b of rows) {
    const qid = qidOf(b.club?.value);
    const file = commonsFileName(b.logo?.value);
    if (!qid || !file) continue;
    const preferred = (b.rank?.value ?? "").endsWith("PreferredRank");
    const cur = best.get(qid);
    if (!cur || (preferred && !cur.preferred) || (preferred === cur.preferred && file < cur.file)) {
      best.set(qid, { file, preferred });
    }
  }
  return new Map([...best].map(([k, v]) => [k, v.file]));
}

function chunk<T>(list: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

export function createWikidataClient(cfg: HttpClientConfig, minIntervalMs = WIKIDATA_MIN_INTERVAL_MS) {
  const beforeNetwork = createThrottle(cfg, minIntervalMs);
  async function query(sparql: string, opts: { force?: boolean }): Promise<unknown> {
    const r = await fetchJson(cfg, "wikidata", WIKIDATA_SPARQL, {
      method: "POST",
      body: new URLSearchParams({ query: sparql }).toString(),
      headers: {
        Accept: "application/sparql-results+json",
        "Content-Type": "application/x-www-form-urlencoded",
      },
      cacheKey: `${WIKIDATA_SPARQL}#${sparql}`,
      ttlMs: WIKIDATA_TTL_MS,
      force: opts.force,
      timeoutMs: 60_000,
      retries: 2,
      beforeNetwork,
    });
    return r.data;
  }

  return {
    async playerDetails(qids: string[], opts: { force?: boolean } = {}) {
      const result = new Map<string, WikidataPlayer>();
      for (const part of chunk([...new Set(qids)].sort(), 50)) {
        for (const [k, v] of parseDetails(await query(buildDetailsQuery(part), opts))) result.set(k, v);
      }
      return result;
    },
    async careers(qids: string[], opts: { force?: boolean } = {}) {
      const result = new Map<string, WikidataCareerEntry[]>();
      for (const part of chunk([...new Set(qids)].sort(), 25)) {
        for (const [k, v] of parseCareer(await query(buildCareerQuery(part), opts))) result.set(k, v);
      }
      return result;
    },
    /** 구단 페이지 정보. 구단 수가 적어(빅6) 질의 1회 */
    async clubProfiles(qids: string[], opts: { force?: boolean; asOf?: Date } = {}) {
      const result = new Map<string, WikidataClubProfile>();
      for (const part of chunk([...new Set(qids)].sort(), 20)) {
        for (const [k, v] of parseClubProfiles(await query(buildClubProfileQuery(part), opts), opts.asOf)) result.set(k, v);
      }
      return result;
    },
    /** 구단 로고 파일명(P154). 구단 20개면 질의 1회 */
    async clubLogos(qids: string[], opts: { force?: boolean } = {}) {
      const result = new Map<string, string>();
      for (const part of chunk([...new Set(qids)].sort(), 50)) {
        for (const [k, v] of parseClubLogos(await query(buildClubLogoQuery(part), opts))) result.set(k, v);
      }
      return result;
    },
    /** 선수별 커먼즈 카테고리 이름(P373) */
    async commonsCategories(qids: string[], opts: { force?: boolean } = {}) {
      const result = new Map<string, string>();
      for (const part of chunk([...new Set(qids)].sort(), 100)) {
        for (const [k, v] of parseCommonsCategories(await query(buildCommonsCategoryQuery(part), opts))) result.set(k, v);
      }
      return result;
    },
    async candidatesByBirthDate(birthDates: string[], opts: { force?: boolean } = {}) {
      const result: WikidataCandidate[] = [];
      for (const part of chunk([...new Set(birthDates)].sort(), 10)) {
        result.push(...parseCandidates(await query(buildCandidatesQuery(part), opts)));
      }
      return result;
    },
  };
}
export type WikidataClient = ReturnType<typeof createWikidataClient>;

/**
 * 위키데이터 포지션(P413) 영어 라벨 → 한국어 축구 용어. 한국어 라벨이 없거나 들쭉날쭉해서 직접 맞춘다.
 * 사전에 없으면 위키데이터 한국어 라벨, 그것도 없으면 영어 라벨을 그대로 쓴다.
 */
export const POSITION_KO: Record<string, string> = {
  goalkeeper: "골키퍼",
  defender: "수비수",
  "centre-back": "센터백",
  "center-back": "센터백",
  "full-back": "풀백",
  "left-back": "레프트백",
  "right-back": "라이트백",
  "wing-back": "윙백",
  sweeper: "스위퍼",
  midfielder: "미드필더",
  "defensive midfielder": "수비형 미드필더",
  "central midfielder": "중앙 미드필더",
  "attacking midfielder": "공격형 미드필더",
  "wide midfielder": "측면 미드필더",
  "left midfielder": "왼쪽 미드필더",
  "right midfielder": "오른쪽 미드필더",
  "wing half": "윙 하프",
  winger: "윙어",
  "left winger": "왼쪽 윙어",
  "right winger": "오른쪽 윙어",
  forward: "공격수",
  attacker: "공격수",
  striker: "스트라이커",
  "centre-forward": "센터 포워드",
  "center forward": "센터 포워드",
  "second striker": "세컨드 스트라이커",
};

export function positionLabelKo(p: { ko: string | null; en: string | null }): string | null {
  const key = p.en?.toLowerCase().trim();
  return (key && POSITION_KO[key]) || p.ko || p.en;
}

const YOUTH_OR_OTHER = /under[- ]?\d+|\bU-?\d+\b|youth|olympic|amateur|\bB\b|futsal|beach|women|universiade|military|students?/i;

/** "노르웨이 축구 국가대표팀" → "노르웨이", "England men's national association football team" → "England" */
export function countryFromNationalTeamLabel(label: string | null, lang: "ko" | "en"): string | null {
  if (!label) return null;
  const s =
    lang === "ko"
      ? label.replace(/\s*(남자\s*)?(축구\s*)?국가\s*대표팀$/, "")
      : label.replace(/\s+(men's\s+)?national\s+(association\s+)?(football|soccer)\s+team$/i, "");
  return s.trim() && s.trim() !== label.trim() ? s.trim() : null;
}

/**
 * 소속 이력(P54)에서 성인 국가대표팀을 고른다 (대표팀 기준 국적, 2026-12-05 사용자 결정).
 * 연령별·올림픽·B팀은 제외. 여러 성인 대표팀이면 가장 최근에 시작한 팀.
 * 성인 대표 경력이 없으면 null (화면은 시민권 nationality 로 대체).
 */
export function seniorNationalTeam(
  entries: WikidataCareerEntry[],
): { qid: string; nameKo: string | null; nameEn: string | null } | null {
  const senior = entries.filter(
    (e) => e.isNationalTeam && !YOUTH_OR_OTHER.test(e.clubEn ?? "") && !/U-?\d+|청소년|올림픽|여자/.test(e.clubKo ?? ""),
  );
  if (senior.length === 0) return null;
  const pick = [...senior].sort((a, b) => (b.start?.date.getTime() ?? 0) - (a.start?.date.getTime() ?? 0))[0];
  return {
    qid: pick.clubQid,
    nameKo: countryFromNationalTeamLabel(pick.clubKo, "ko"),
    nameEn: countryFromNationalTeamLabel(pick.clubEn, "en"),
  };
}
