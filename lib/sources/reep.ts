// reep (github.com/withqwerty/reep, CC0) 공개 데이터 파일로 선수 ID 를 연결한다.
// - FPL element.code = reep key_opta_numeric (README 명시)
// - reep key_wikidata = 위키데이터 QID, key_api_football = API-Football 선수 ID
// 웹페이지 크롤링이 아니라 공개 CSV 파일 다운로드다. v0 데이터는 2026.25(2026-06-21)로 동결돼 있다.
import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";
import { fetchToFile, type HttpClientConfig } from "./http";

export const REEP_TEAMS_URL = "https://raw.githubusercontent.com/withqwerty/reep/main/data/teams.csv";
export const REEP_PEOPLE_URL = "https://raw.githubusercontent.com/withqwerty/reep/main/data/people.csv";
/** 데이터가 동결돼 있으므로 30일 캐시. */
export const REEP_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export interface ReepPerson {
  reepId: string;
  wikidataQid: string | null;
  name: string;
  dateOfBirth: string | null;
  optaNumeric: number | null;
  apiFootballId: number | null;
}

/** 따옴표·쉼표를 처리하는 CSV 한 레코드 파서. 레코드가 줄바꿈을 품으면 null(다음 줄과 이어 붙여야 함). */
export function parseCsvRecord(line: string): string[] | null {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (inQuotes) {
      if (c === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else inQuotes = false;
      } else cur += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ",") {
      out.push(cur);
      cur = "";
    } else cur += c;
  }
  if (inQuotes) return null;
  out.push(cur);
  return out;
}

function toInt(v: string | undefined): number | null {
  if (!v) return null;
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) ? n : null;
}

/** CSV 파일을 한 레코드씩 { 열이름: 값 } 으로 돌려준다. 필수 열이 없으면 형식 변경으로 보고 에러. */
export async function* readCsvRecords(file: string, requiredColumns: string[]): AsyncGenerator<Record<string, string>> {
  const rl = createInterface({ input: createReadStream(file, "utf8"), crlfDelay: Infinity });
  let header: string[] | null = null;
  let pending = "";
  for await (const raw of rl) {
    const line = pending ? `${pending}\n${raw}` : raw;
    const rec = parseCsvRecord(line);
    if (!rec) {
      pending = line;
      continue;
    }
    pending = "";
    if (!header) {
      header = rec;
      for (const col of requiredColumns) {
        if (!header.includes(col)) throw new Error(`reep CSV 형식이 바뀌었습니다: ${col} 열 없음 (${file})`);
      }
      continue;
    }
    const row: Record<string, string> = {};
    header.forEach((h, i) => (row[h] = rec[i] ?? ""));
    yield row;
  }
}

/**
 * people.csv 에서 optaNumeric(= FPL code)이 wanted 에 있는 사람만 돌려준다.
 * 같은 code 에 여러 행이 있으면 모두 돌려준다 (호출 쪽에서 모호함으로 처리).
 */
export async function findPeopleByOptaNumeric(file: string, wanted: Set<number>): Promise<Map<number, ReepPerson[]>> {
  const result = new Map<number, ReepPerson[]>();
  const cols = ["reep_id", "key_wikidata", "name", "date_of_birth", "key_opta_numeric", "key_api_football"];
  for await (const row of readCsvRecords(file, cols)) {
    const opta = toInt(row.key_opta_numeric);
    if (opta === null || !wanted.has(opta)) continue;
    const person: ReepPerson = {
      reepId: row.reep_id,
      wikidataQid: row.key_wikidata || null,
      name: row.name,
      dateOfBirth: row.date_of_birth || null,
      optaNumeric: opta,
      apiFootballId: toInt(row.key_api_football),
    };
    const list = result.get(opta) ?? [];
    list.push(person);
    result.set(opta, list);
  }
  return result;
}

/** people.csv 에서 위키데이터 QID 로 API-Football 선수 ID 를 찾는다 (FPL code 로 못 찾은 선수용). */
export async function findPeopleByWikidata(file: string, wanted: Set<string>): Promise<Map<string, ReepPerson[]>> {
  const result = new Map<string, ReepPerson[]>();
  const cols = ["reep_id", "key_wikidata", "name", "date_of_birth", "key_opta_numeric", "key_api_football"];
  for await (const row of readCsvRecords(file, cols)) {
    if (!row.key_wikidata || !wanted.has(row.key_wikidata)) continue;
    const list = result.get(row.key_wikidata) ?? [];
    list.push({
      reepId: row.reep_id,
      wikidataQid: row.key_wikidata,
      name: row.name,
      dateOfBirth: row.date_of_birth || null,
      optaNumeric: toInt(row.key_opta_numeric),
      apiFootballId: toInt(row.key_api_football),
    });
    result.set(row.key_wikidata, list);
  }
  return result;
}

/** teams.csv 에서 위키데이터 QID → API-Football 팀 ID. 값이 하나로 정해지지 않으면 넣지 않는다. */
export async function findTeamApiFootballIds(file: string, wanted: Set<string>): Promise<Map<string, number>> {
  const found = new Map<string, Set<number>>();
  for await (const row of readCsvRecords(file, ["key_wikidata", "key_api_football"])) {
    if (!row.key_wikidata || !wanted.has(row.key_wikidata)) continue;
    const id = toInt(row.key_api_football);
    if (id === null) continue;
    const set = found.get(row.key_wikidata) ?? new Set<number>();
    set.add(id);
    found.set(row.key_wikidata, set);
  }
  const result = new Map<string, number>();
  for (const [qid, ids] of found) if (ids.size === 1) result.set(qid, [...ids][0]);
  return result;
}

export async function downloadReepPeople(cfg: HttpClientConfig, opts: { force?: boolean } = {}) {
  return fetchToFile(cfg, "reep", REEP_PEOPLE_URL, "people.csv", {
    ttlMs: REEP_TTL_MS,
    force: opts.force,
    timeoutMs: 180_000,
    retries: 2,
  });
}

export async function downloadReepTeams(cfg: HttpClientConfig, opts: { force?: boolean } = {}) {
  return fetchToFile(cfg, "reep", REEP_TEAMS_URL, "teams.csv", {
    ttlMs: REEP_TTL_MS,
    force: opts.force,
    timeoutMs: 120_000,
    retries: 2,
  });
}
