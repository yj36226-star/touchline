// 위키미디어 커먼즈 사진 정보 조회 (CLAUDE.md 2·3·4장).
// CC0 · CC BY · CC BY-SA · 퍼블릭 도메인만 통과시킨다 (퍼블릭 도메인: 2026-12-05 사용자 결정으로 추가).
// 그 밖(NC·ND, GFDL 단독, 공정 이용 등)이나
// 촬영자 정보가 없으면 null → 화면에서 이니셜 아바타로 대체한다.
import { z } from "zod";
import { createThrottle, fetchJson, type HttpClientConfig } from "./http";

export const COMMONS_API = "https://commons.wikimedia.org/w/api.php";
export const COMMONS_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const PHOTO_WIDTH = 480;

export interface CommonsPhoto {
  fileName: string;
  imageUrl: string;
  author: string;
  license: string; // 정규화된 이름: "CC0 1.0", "CC BY 4.0", "CC BY-SA 3.0 AT", "Public domain" 등
  licenseUrl: string | null;
  sourcePageUrl: string;
}

export type PhotoRejectReason = "missing" | "license" | "no-author";

const metaValue = z.object({ value: z.string() }).optional();
const pageSchema = z.object({
  title: z.string(),
  missing: z.boolean().optional(),
  imageinfo: z
    .array(
      z.object({
        url: z.string(),
        thumburl: z.string().optional(),
        descriptionurl: z.string(),
        extmetadata: z
          .object({
            LicenseShortName: metaValue,
            LicenseUrl: metaValue,
            Artist: metaValue,
          })
          .partial()
          .optional(),
      }),
    )
    .optional(),
});
const responseSchema = z.object({
  query: z
    .object({
      normalized: z.array(z.object({ from: z.string(), to: z.string() })).optional(),
      pages: z.array(pageSchema),
    })
    .optional(),
});

const ALLOWED = [/^CC0(?: 1\.0)?$/i, /^CC BY(?:-SA)? \d\.\d(?: [a-z]{2,3})?$/i];
/** 커먼즈 LicenseShortName 의 퍼블릭 도메인 표기 (PD-USGov 등 템플릿도 대개 "Public domain" 으로 온다) */
const PUBLIC_DOMAIN = /^(?:public domain|pd|public domain mark(?: 1\.0)?)$/i;
export const PUBLIC_DOMAIN_LICENSE = "Public domain";

/** 허용 라이선스면 정규화된 이름, 아니면 null. */
export function normalizeLicense(shortName: string | undefined): string | null {
  if (!shortName) return null;
  const s = shortName.trim().replace(/\s+/g, " ");
  if (PUBLIC_DOMAIN.test(s)) return PUBLIC_DOMAIN_LICENSE;
  if (/\b(NC|ND)\b/i.test(s)) return null;
  if (!ALLOWED.some((re) => re.test(s))) return null;
  if (/^CC0/i.test(s)) return "CC0 1.0";
  const m = s.match(/^CC (BY(?:-SA)?) (\d\.\d)(?: ([a-z]{2,3}))?$/i)!;
  return `CC ${m[1].toUpperCase()} ${m[2]}${m[3] ? ` ${m[3].toUpperCase()}` : ""}`;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", apos: "'", nbsp: " " };

/** extmetadata Artist 의 HTML 을 평문으로. */
export function htmlToText(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&(#\d+|[a-z]+);/gi, (m, e: string) => {
      if (ENTITIES[e.toLowerCase()]) return ENTITIES[e.toLowerCase()];
      if (e.startsWith("#")) return String.fromCodePoint(Number(e.slice(1)));
      return m;
    })
    .replace(/\s+/g, " ")
    .trim();
}

/** 추적용 쿼리스트링(utm_*)을 떼어 낸다. */
export function cleanUrl(url: string): string {
  try {
    const u = new URL(url);
    for (const k of [...u.searchParams.keys()]) if (k.startsWith("utm_")) u.searchParams.delete(k);
    return u.toString();
  } catch {
    return url;
  }
}

/** 커먼즈 제목 정규화: "File:" 접두사, 밑줄 → 공백, 첫 글자 대문자. */
export function fileTitle(fileName: string): string {
  const name = fileName.replace(/^File:/i, "").replace(/_/g, " ").trim();
  return `File:${name.charAt(0).toUpperCase()}${name.slice(1)}`;
}

export function parseImageInfo(
  data: unknown,
  requested: string[],
): Map<string, { photo: CommonsPhoto } | { rejected: PhotoRejectReason; license?: string }> {
  const parsed = responseSchema.parse(data);
  const normalized = new Map((parsed.query?.normalized ?? []).map((n) => [n.from, n.to]));
  const byTitle = new Map((parsed.query?.pages ?? []).map((p) => [p.title, p]));
  const out = new Map<string, { photo: CommonsPhoto } | { rejected: PhotoRejectReason; license?: string }>();
  for (const fileName of requested) {
    const t = fileTitle(fileName);
    const page = byTitle.get(normalized.get(t) ?? t);
    const info = page?.imageinfo?.[0];
    if (!page || page.missing || !info) {
      out.set(fileName, { rejected: "missing" });
      continue;
    }
    const meta = info.extmetadata ?? {};
    const rawLicense = meta.LicenseShortName?.value;
    const license = normalizeLicense(rawLicense);
    if (!license) {
      out.set(fileName, { rejected: "license", license: rawLicense });
      continue;
    }
    const author = htmlToText(meta.Artist?.value ?? "");
    if (!author) {
      out.set(fileName, { rejected: "no-author", license });
      continue;
    }
    out.set(fileName, {
      photo: {
        fileName,
        imageUrl: cleanUrl(info.thumburl ?? info.url),
        author: author.slice(0, 300),
        license,
        licenseUrl: meta.LicenseUrl?.value ? cleanUrl(meta.LicenseUrl.value) : null,
        sourcePageUrl: cleanUrl(info.descriptionurl),
      },
    });
  }
  return out;
}

// ---- 구단 엠블럼 (Phase 4d) ----
// 사진과 같은 라이선스 필터를 쓴다. 엠블럼은 촬영자가 아니라 "저작자" 칸이 구단 이름인 경우가 많고
// 퍼블릭 도메인(PD-textlogo 등)이면 비어 있을 수 있어 저작자는 있으면 기록만 한다.

export interface CommonsCrestInfo {
  fileName: string;
  /** 원본 파일 주소 (upload.wikimedia.org) */
  originalUrl: string;
  sourcePageUrl: string;
  license: string;
  licenseUrl: string | null;
  author: string | null;
  /** 커먼즈가 주는 파일 SHA-1. 바뀌었을 때만 다시 받는 기준 */
  sha1: string;
  mime: string;
  width: number;
  height: number;
  /** 커먼즈 "Restrictions" (예: trademarked) */
  restrictions: string | null;
}

export type CrestInfoResult = { crest: CommonsCrestInfo } | { rejected: "missing" | "license" | "format"; detail?: string };

const crestPageSchema = z.object({
  title: z.string(),
  missing: z.boolean().optional(),
  imageinfo: z
    .array(
      z.object({
        url: z.string(),
        descriptionurl: z.string(),
        sha1: z.string(),
        mime: z.string(),
        width: z.number(),
        height: z.number(),
        extmetadata: z
          .object({ LicenseShortName: metaValue, LicenseUrl: metaValue, Artist: metaValue, Restrictions: metaValue })
          .partial()
          .optional(),
      }),
    )
    .optional(),
});
const crestResponseSchema = z.object({
  query: z
    .object({
      normalized: z.array(z.object({ from: z.string(), to: z.string() })).optional(),
      pages: z.array(crestPageSchema),
    })
    .optional(),
});

export const CREST_MIMES = ["image/svg+xml", "image/png"] as const;

export function parseCrestInfo(data: unknown, requested: string[]): Map<string, CrestInfoResult> {
  const parsed = crestResponseSchema.parse(data);
  const normalized = new Map((parsed.query?.normalized ?? []).map((n) => [n.from, n.to]));
  const byTitle = new Map((parsed.query?.pages ?? []).map((p) => [p.title, p]));
  const out = new Map<string, CrestInfoResult>();
  for (const fileName of requested) {
    const t = fileTitle(fileName);
    const page = byTitle.get(normalized.get(t) ?? t);
    const info = page?.imageinfo?.[0];
    if (!page || page.missing || !info) {
      out.set(fileName, { rejected: "missing" });
      continue;
    }
    const meta = info.extmetadata ?? {};
    const license = normalizeLicense(meta.LicenseShortName?.value);
    if (!license) {
      out.set(fileName, { rejected: "license", detail: meta.LicenseShortName?.value });
      continue;
    }
    if (!(CREST_MIMES as readonly string[]).includes(info.mime)) {
      out.set(fileName, { rejected: "format", detail: info.mime });
      continue;
    }
    const author = htmlToText(meta.Artist?.value ?? "");
    out.set(fileName, {
      crest: {
        fileName,
        originalUrl: cleanUrl(info.url),
        sourcePageUrl: cleanUrl(info.descriptionurl),
        license,
        licenseUrl: meta.LicenseUrl?.value ? cleanUrl(meta.LicenseUrl.value) : null,
        author: author ? author.slice(0, 300) : null,
        sha1: info.sha1.toLowerCase(),
        mime: info.mime,
        width: info.width,
        height: info.height,
        restrictions: meta.Restrictions?.value ? htmlToText(meta.Restrictions.value) || null : null,
      },
    });
  }
  return out;
}

export function createCommonsClient(cfg: HttpClientConfig) {
  return {
    /** 파일명 → 사진 정보. 한 번에 최대 50개 (MediaWiki titles 제한). */
    async imageInfo(fileNames: string[], opts: { force?: boolean } = {}) {
      const result = new Map<string, { photo: CommonsPhoto } | { rejected: PhotoRejectReason; license?: string }>();
      const unique = [...new Set(fileNames)].sort();
      for (let i = 0; i < unique.length; i += 50) {
        const part = unique.slice(i, i + 50);
        const params = new URLSearchParams({
          action: "query",
          format: "json",
          formatversion: "2",
          prop: "imageinfo",
          iiprop: "url|extmetadata",
          iiurlwidth: String(PHOTO_WIDTH),
          iiextmetadatafilter: "LicenseShortName|LicenseUrl|Artist",
          titles: part.map(fileTitle).join("|"),
        });
        const r = await fetchJson(cfg, "commons", `${COMMONS_API}?${params}`, {
          ttlMs: COMMONS_TTL_MS,
          force: opts.force,
        });
        for (const [k, v] of parseImageInfo(r.data, part)) result.set(k, v);
      }
      return result;
    },
    /** 엠블럼 파일 정보 (원본 주소·SHA-1·크기·라이선스). 한 번에 최대 50개 */
    async crestInfo(fileNames: string[], opts: { force?: boolean } = {}) {
      const result = new Map<string, CrestInfoResult>();
      const unique = [...new Set(fileNames)].sort();
      for (let i = 0; i < unique.length; i += 50) {
        const part = unique.slice(i, i + 50);
        const params = new URLSearchParams({
          action: "query",
          format: "json",
          formatversion: "2",
          prop: "imageinfo",
          iiprop: "url|extmetadata|sha1|mime|size",
          iiextmetadatafilter: "LicenseShortName|LicenseUrl|Artist|Restrictions",
          titles: part.map(fileTitle).join("|"),
        });
        const r = await fetchJson(cfg, "commons", `${COMMONS_API}?${params}`, {
          ttlMs: COMMONS_TTL_MS,
          force: opts.force,
        });
        for (const [k, v] of parseCrestInfo(r.data, part)) result.set(k, v);
      }
      return result;
    },
  };
}
export type CommonsClient = ReturnType<typeof createCommonsClient>;

// ---- 선수 사진 후보 (Phase 8) ----
// 선수 이름 카테고리(위키데이터 P373)의 파일들과 P18 대표 사진을 후보로 모은다. 웹페이지 HTML 은 읽지 않고 API 만 쓴다(3장).
// 점수 규칙은 lib/sources/photoPick.ts, 공개 문서는 docs/photo-rules.md.

/** 후보 조회 사이 최소 간격. 0.5초·1초 간격 모두 10회쯤 뒤 HTTP 429(24초 대기)를 받았다 (2026-12-05, User-Agent 연락처 미설정 상태) */
export const COMMONS_MIN_INTERVAL_MS = 2500;
/** 카테고리 한 곳에서 볼 최대 파일 수 (최근에 카테고리에 들어온 순). 50개씩 나눠 받는다 */
export const CATEGORY_MAX_FILES = 150;

export interface CandidateFile {
  /** "File:" 없는 커먼즈 파일 이름 */
  fileName: string;
  width: number;
  height: number;
  mime: string;
  /** 커먼즈 표기 그대로 (거부 사유 기록용) */
  rawLicense: string | null;
  /** 허용 라이선스면 정규화된 이름, 아니면 null */
  license: string | null;
  licenseUrl: string | null;
  author: string | null;
  imageUrl: string;
  sourcePageUrl: string;
  /** 촬영일 원문 (DateTimeOriginal, HTML 제거) */
  dateTaken: string | null;
  /** 숨김이 아닌 파일 카테고리 */
  categories: string[];
  /** 파일 설명 (HTML 제거, 600자까지) */
  description: string;
  /** 라이선스·촬영자·촬영일까지 받은 상세 정보인가 (false = 카테고리 목록에서 받은 가벼운 정보) */
  hasMeta: boolean;
}

const candidateMeta = z
  .object({
    LicenseShortName: metaValue,
    LicenseUrl: metaValue,
    Artist: metaValue,
    DateTimeOriginal: metaValue,
    Categories: metaValue,
    ImageDescription: metaValue,
  })
  .partial()
  .optional();
const candidatePageSchema = z.object({
  title: z.string(),
  missing: z.boolean().optional(),
  categories: z.array(z.object({ title: z.string() })).optional(),
  imageinfo: z
    .array(
      z.object({
        url: z.string(),
        thumburl: z.string().optional(),
        descriptionurl: z.string(),
        width: z.number(),
        height: z.number(),
        mime: z.string(),
        extmetadata: candidateMeta,
      }),
    )
    .optional(),
});
const candidateResponseSchema = z.object({
  continue: z.record(z.string(), z.string()).optional(),
  query: z
    .object({
      normalized: z.array(z.object({ from: z.string(), to: z.string() })).optional(),
      pages: z.array(candidatePageSchema).optional(),
    })
    .optional(),
});

function toCandidate(page: z.infer<typeof candidatePageSchema>): CandidateFile | null {
  const info = page.imageinfo?.[0];
  if (page.missing || !info) return null;
  const meta = info.extmetadata ?? {};
  const rawLicense = meta.LicenseShortName?.value?.trim() || null;
  const author = htmlToText(meta.Artist?.value ?? "");
  const date = htmlToText(meta.DateTimeOriginal?.value ?? "");
  return {
    fileName: page.title.replace(/^File:/, ""),
    width: info.width,
    height: info.height,
    mime: info.mime,
    rawLicense,
    license: normalizeLicense(rawLicense ?? undefined),
    licenseUrl: meta.LicenseUrl?.value ? cleanUrl(meta.LicenseUrl.value) : null,
    author: author ? author.slice(0, 300) : null,
    imageUrl: cleanUrl(info.thumburl ?? info.url),
    sourcePageUrl: cleanUrl(info.descriptionurl),
    dateTaken: date ? date.slice(0, 100) : null,
    categories: page.categories
      ? page.categories.map((c) => c.title.replace(/^Category:/, ""))
      : (meta.Categories?.value ?? "")
          .split("|")
          .map((c) => c.trim())
          .filter(Boolean),
    description: htmlToText(meta.ImageDescription?.value ?? "").slice(0, 600),
    hasMeta: !!info.extmetadata,
  };
}

/**
 * 후보 응답 파싱. 카테고리 목록이 길면 다음 응답에 imageinfo 없이 카테고리만 이어서 오므로
 * 그런 페이지는 extraCategories 로 따로 돌려준다 (부르는 쪽이 합친다).
 */
export function parseCandidatePages(data: unknown): {
  files: CandidateFile[];
  extraCategories: Map<string, string[]>;
  continueParams: Record<string, string> | null;
} {
  const parsed = candidateResponseSchema.parse(data);
  const files: CandidateFile[] = [];
  const extraCategories = new Map<string, string[]>();
  for (const page of parsed.query?.pages ?? []) {
    const c = toCandidate(page);
    if (c) files.push(c);
    else if (page.categories?.length) {
      extraCategories.set(
        page.title.replace(/^File:/, ""),
        page.categories.map((x) => x.title.replace(/^Category:/, "")),
      );
    }
  }
  return { files, extraCategories, continueParams: parsed.continue ?? null };
}

/** 카테고리 목록용 가벼운 속성 (extmetadata 없음: 커먼즈 서버 부담이 크다) */
const LIST_PROPS = {
  prop: "imageinfo|categories",
  iiprop: "url|size|mime",
  iiurlwidth: String(PHOTO_WIDTH),
  clshow: "!hidden",
  cllimit: "max",
};

/** 상세 속성 (라이선스·촬영자·촬영일·설명·카테고리) */
const CANDIDATE_PROPS = {
  prop: "imageinfo",
  iiprop: "url|extmetadata|size|mime",
  iiurlwidth: String(PHOTO_WIDTH),
  iiextmetadatafilter: "LicenseShortName|LicenseUrl|Artist|DateTimeOriginal|Categories|ImageDescription",
};

const subcatResponseSchema = z.object({
  query: z.object({ categorymembers: z.array(z.object({ title: z.string() })) }).optional(),
});

/** "Bukayo Saka" · "Category:Bukayo_Saka" → "Category:Bukayo Saka" */
export function categoryTitle(name: string): string {
  const n = name.replace(/^Category:/i, "").replace(/_/g, " ").trim();
  return `Category:${n.charAt(0).toUpperCase()}${n.slice(1)}`;
}

export function createPhotoCandidateClient(cfg: HttpClientConfig, minIntervalMs = COMMONS_MIN_INTERVAL_MS) {
  const beforeNetwork = createThrottle(cfg, minIntervalMs);
  async function get(params: Record<string, string>, force?: boolean) {
    const qs = new URLSearchParams({ action: "query", format: "json", formatversion: "2", ...params });
    const r = await fetchJson(cfg, "commons", `${COMMONS_API}?${qs}`, {
      ttlMs: COMMONS_TTL_MS,
      force,
      timeoutMs: 20_000,
      retries: 3,
      beforeNetwork,
    });
    return parseCandidatePages(r.data);
  }
  return {
    /**
     * 카테고리에 든 파일(하위 카테고리 제외)의 가벼운 정보 (hasMeta: false, 라이선스·촬영자 없음).
     * 카테고리에 최근 들어온 순으로 최대 maxFiles 개. 상세 정보는 fileInfo 로 추린 파일만 받는다
     */
    async categoryFiles(category: string, opts: { force?: boolean; maxFiles?: number } = {}): Promise<CandidateFile[]> {
      const max = opts.maxFiles ?? CATEGORY_MAX_FILES;
      const byName = new Map<string, CandidateFile>();
      const pending = new Map<string, string[]>();
      let cont: Record<string, string> | null = {};
      // 카테고리 이어받기(clcontinue)만 남은 응답도 따라가야 하므로 gcmcontinue 기준으로 멈춘다
      while (cont) {
        const r = await get(
          {
            generator: "categorymembers",
            gcmtitle: categoryTitle(category),
            gcmtype: "file",
            gcmlimit: "50",
            gcmsort: "timestamp",
            gcmdir: "desc",
            ...LIST_PROPS,
            ...cont,
          },
          opts.force,
        );
        for (const f of r.files) {
          const prev = byName.get(f.fileName);
          if (prev) prev.categories = [...new Set([...prev.categories, ...f.categories])];
          else byName.set(f.fileName, f);
        }
        for (const [name, cats] of r.extraCategories) pending.set(name, [...(pending.get(name) ?? []), ...cats]);
        cont = r.continueParams;
        if (cont && !cont.clcontinue && byName.size >= max) break;
      }
      for (const [name, cats] of pending) {
        const f = byName.get(name);
        if (f) f.categories = [...new Set([...f.categories, ...cats])];
      }
      return [...byName.values()].slice(0, max);
    },
    /** 하위 카테고리 이름 ("Category:" 없이). 최대 200개 */
    async subcategories(category: string, opts: { force?: boolean } = {}): Promise<string[]> {
      const qs = new URLSearchParams({
        action: "query",
        format: "json",
        formatversion: "2",
        list: "categorymembers",
        cmtitle: categoryTitle(category),
        cmtype: "subcat",
        cmlimit: "200",
      });
      const r = await fetchJson(cfg, "commons", `${COMMONS_API}?${qs}`, {
        ttlMs: COMMONS_TTL_MS,
        force: opts.force,
        timeoutMs: 20_000,
        retries: 3,
        beforeNetwork,
      });
      return subcatResponseSchema
        .parse(r.data)
        .query?.categorymembers.map((m) => m.title.replace(/^Category:/, "")) ?? [];
    },
    /** 파일 이름으로 후보 정보 (P18·사람이 고른 파일). 한 번에 최대 50개 */
    async fileInfo(fileNames: string[], opts: { force?: boolean } = {}): Promise<Map<string, CandidateFile>> {
      const out = new Map<string, CandidateFile>();
      const unique = [...new Set(fileNames)].sort();
      for (let i = 0; i < unique.length; i += 50) {
        const part = unique.slice(i, i + 50);
        const r = await get({ titles: part.map(fileTitle).join("|"), ...CANDIDATE_PROPS }, opts.force);
        const byTitle = new Map(r.files.map((f) => [fileTitle(f.fileName), f]));
        for (const name of part) {
          const f = byTitle.get(fileTitle(name));
          if (f) out.set(name, f);
        }
      }
      return out;
    },
  };
}
export type PhotoCandidateClient = ReturnType<typeof createPhotoCandidateClient>;
