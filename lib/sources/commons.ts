// 위키미디어 커먼즈 사진 정보 조회 (CLAUDE.md 2·3·4장).
// CC0 · CC BY · CC BY-SA · 퍼블릭 도메인만 통과시킨다 (퍼블릭 도메인: 2026-12-05 사용자 결정으로 추가).
// 그 밖(NC·ND, GFDL 단독, 공정 이용 등)이나
// 촬영자 정보가 없으면 null → 화면에서 이니셜 아바타로 대체한다.
import { z } from "zod";
import { fetchJson, type HttpClientConfig } from "./http";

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
  };
}
export type CommonsClient = ReturnType<typeof createCommonsClient>;
