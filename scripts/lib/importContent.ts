// content/ 수동 입력 파일을 검증해 DB 로 가져온다. example: true 파일은 건너뛴다.
// 같은 (선수, 날짜, 출처 URL) 레코드가 이미 있으면 다시 넣지 않는다.
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { contentKinds, NAME_OVERRIDES_FILE, nameOverridesFileSchema, type ContentKind, type NameOverrideEntry } from "../../lib/db/content";
import { createIssue, createTransfer, createValuation } from "../../lib/db/writes";
import type { Ctx } from "./context";
import { parseIsoDate } from "./select";

/** content 날짜를 Date 로. 스키마를 통과했어도 null 이면 원인을 알려 주는 오류를 낸다 (QA 2번). */
function requireDate(value: unknown, field: string): Date {
  const d = typeof value === "string" ? parseIsoDate(value) : null;
  if (!d) throw new Error(`${field} 날짜가 없거나 잘못됨: ${JSON.stringify(value)} (YYYY-MM-DD, 실제 있는 날짜)`);
  return d;
}

export async function loadContentFiles(root: string, kind: ContentKind) {
  const dir = path.join(root, kind);
  const files = (await readdir(dir).catch(() => [] as string[])).filter((f) => f.endsWith(".json")).sort();
  const out: { file: string; example: boolean; entries: unknown[] }[] = [];
  for (const f of files) {
    const raw = JSON.parse(await readFile(path.join(dir, f), "utf8"));
    const parsed = contentKinds[kind].parse(raw); // 형식이 틀리면 여기서 에러 (출처 없는 입력 차단)
    out.push({ file: `${kind}/${f}`, example: parsed.example === true, entries: parsed.entries });
  }
  return out;
}

/** content/names/ko.json 을 읽어 검증한다. 파일이 없으면 빈 목록. */
export async function loadNameOverrides(root: string): Promise<NameOverrideEntry[]> {
  let raw: string;
  try {
    raw = await readFile(path.join(root, NAME_OVERRIDES_FILE), "utf8");
  } catch {
    return [];
  }
  return nameOverridesFileSchema.parse(JSON.parse(raw)).entries;
}

/** 한국어 이름 보정을 Player.nameKo 에 적용한다. 위키데이터 동기화 뒤에 불러야 보정이 이긴다. */
export async function applyNameOverrides(ctx: Ctx, root = path.resolve(process.cwd(), "content")) {
  let entries: NameOverrideEntry[];
  try {
    entries = await loadNameOverrides(root);
  } catch (err) {
    ctx.log.error("names", `${NAME_OVERRIDES_FILE} 검증 실패: ${err instanceof Error ? err.message : String(err)}`);
    ctx.log.count("contentErrors");
    return;
  }
  let applied = 0;
  for (const e of entries) {
    const r = await ctx.db.player.updateMany({ where: { slug: e.playerSlug }, data: { nameKo: e.nameKo } });
    if (r.count === 0) {
      ctx.log.warn("names", `${NAME_OVERRIDES_FILE}: 선수 slug 없음 ${e.playerSlug}`);
      continue;
    }
    applied++;
  }
  ctx.log.info("names", `한국어 이름 보정 ${applied}/${entries.length}건 적용`);
  ctx.log.count("nameOverrides", applied);
}

export async function importContent(ctx: Ctx, root = path.resolve(process.cwd(), "content")) {
  const playerBySlug = new Map((await ctx.db.player.findMany({ select: { id: true, slug: true } })).map((p) => [p.slug, p.id]));
  const clubByQid = new Map(
    (await ctx.db.club.findMany({ where: { wikidataQid: { not: null } }, select: { id: true, wikidataQid: true } })).map((c) => [
      c.wikidataQid!,
      c.id,
    ]),
  );
  await applyNameOverrides(ctx, root);
  let imported = 0;
  for (const kind of Object.keys(contentKinds) as ContentKind[]) {
    let files;
    try {
      files = await loadContentFiles(root, kind);
    } catch (err) {
      ctx.log.error("content", `${kind} 검증 실패: ${err instanceof Error ? err.message : String(err)}`);
      ctx.log.count("contentErrors");
      continue;
    }
    for (const f of files) {
      if (f.example) {
        ctx.log.info("content", `${f.file}: EXAMPLE 파일 → 가져오지 않음`);
        continue;
      }
      for (const raw of f.entries) {
        const e = raw as { playerSlug: string; sourceUrl: string } & Record<string, unknown>;
        const playerId = playerBySlug.get(e.playerSlug);
        if (!playerId) {
          ctx.log.error("content", `${f.file}: 선수 slug 없음 ${e.playerSlug}`);
          ctx.log.count("contentErrors");
          continue;
        }
        try {
          if (kind === "transfers") {
            const date = requireDate(e.date, "date");
            if (await ctx.db.transfer.findFirst({ where: { playerId, date, sourceUrl: e.sourceUrl } })) continue;
            const club = (q: unknown) => (q ? (clubByQid.get(q as string) ?? null) : null);
            if (e.fromClubQid && !club(e.fromClubQid)) ctx.log.warn("content", `${f.file}: 구단 ${String(e.fromClubQid)} 없음 → 비워 둠`);
            if (e.toClubQid && !club(e.toClubQid)) ctx.log.warn("content", `${f.file}: 구단 ${String(e.toClubQid)} 없음 → 비워 둠`);
            await createTransfer(ctx.db, {
              playerId,
              date,
              fromClubId: club(e.fromClubQid),
              toClubId: club(e.toClubQid),
              fee: e.fee as number | null,
              currency: e.currency as string | null,
              type: e.type as "PERMANENT",
              sourceUrl: e.sourceUrl,
              sourceName: e.sourceName as string,
            });
          } else if (kind === "valuations") {
            const asOf = requireDate(e.asOf, "asOf");
            if (await ctx.db.valuation.findFirst({ where: { playerId, asOf, sourceUrl: e.sourceUrl } })) continue;
            await createValuation(ctx.db, {
              playerId,
              type: "press",
              asOf,
              amount: e.amount as number,
              currency: e.currency as string,
              sourceUrl: e.sourceUrl,
              sourceName: e.sourceName as string,
            });
          } else {
            const date = requireDate(e.date, "date");
            if (await ctx.db.issue.findFirst({ where: { playerId, date, sourceUrl: e.sourceUrl } })) continue;
            await createIssue(ctx.db, {
              playerId,
              date,
              title: e.title,
              summary: e.summary,
              status: e.status,
              outcome: e.outcome ?? null,
              sourceUrl: e.sourceUrl,
              sourceName: e.sourceName,
            });
          }
          imported++;
        } catch (err) {
          ctx.log.error("content", `${f.file} (${e.playerSlug}) 저장 실패: ${err instanceof Error ? err.message : String(err)}`);
          ctx.log.count("contentErrors");
        }
      }
    }
  }
  ctx.log.info("content", `수동 입력 ${imported}건 가져옴`);
  ctx.log.count("contentImported", imported);
}
