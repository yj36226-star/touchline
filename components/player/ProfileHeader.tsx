// 선수 첫 화면 위 줄 (시안 B 원장형): 1. 프로필 타일(사진 + 이름 + 한 줄 요약) · 2. 가치 타일(추정가치 크게 + 이적료 + 언론 보도)
// · 시즌 기록 타일. 타일 배치는 components/player/PlayerBoard.tsx 가 정한다.
import Image from "next/image";
import Link from "next/link";
import type { Insight } from "@/lib/view-models/common";
import type {
  ProfileView,
  SampleView,
  SeasonStatsView,
  ValueSectionView,
} from "@/lib/view-models/player";
import { ESTIMATE_METHOD_URL } from "@/lib/view-models/build-analysis";
import {
  CONFIDENCE_LABEL,
  EvidenceDetails,
  InsightText,
} from "@/components/ui/Evidence";
import { TermTooltip } from "@/components/ui/TermTooltip";
import {
  ClubMark,
  DraftBadge,
  EstimateBadge,
  ExternalLink,
  NoData,
  PendingNote,
} from "@/components/ui/primitives";

export function PlayerPhoto({ profile }: { profile: ProfileView }) {
  const { photo } = profile;
  const name = profile.nameKo ?? profile.nameEn;
  if (!photo) {
    return (
      <figure className="m-0 flex w-[104px] shrink-0 flex-col gap-1.5 sm:w-[168px]">
        <div
          role="img"
          aria-label={`${name} 이름 머리글자 그림 (자유 라이선스 사진 없음)`}
          className="flex aspect-[4/5] w-full items-center justify-center rounded-md bg-tile2"
        >
          <span
            aria-hidden="true"
            className="font-num text-4xl font-bold text-avatar-ink sm:text-5xl"
          >
            {profile.initials}
          </span>
        </div>
        <figcaption className="text-[13px] leading-snug text-ink-muted">
          자유 라이선스 사진이 없어 이니셜로 표시합니다.
        </figcaption>
      </figure>
    );
  }
  return (
    <figure className="m-0 flex w-[104px] shrink-0 flex-col gap-1.5 sm:w-[168px]">
      {/* 위키미디어 커먼즈 표준 폭 썸네일을 브라우저가 바로 받는다 (최적화 서버 거치지 않음, lib/view-models/photo.ts). */}
      <Image
        src={photo.imageUrl}
        alt={`${name} 사진`}
        width={168}
        height={210}
        unoptimized
        priority
        className="aspect-[4/5] h-auto w-full rounded-md bg-tile2 object-cover object-[50%_20%] photo-tone"
      />
      <figcaption className="text-[13px] leading-snug text-ink-muted">
        사진: {photo.author} /{" "}
        <ExternalLink href={photo.sourcePageUrl} className="!text-ink-muted">
          Wikimedia Commons
        </ExternalLink>
        ,{" "}
        {photo.licenseUrl ? (
          <ExternalLink href={photo.licenseUrl} className="!text-ink-muted">
            {photo.license}
          </ExternalLink>
        ) : (
          photo.license
        )}
        {" · 색 보정"}
      </figcaption>
    </figure>
  );
}

/** 프로필 글: 구단·포지션·나이·국적 한 줄 → 이름 → 영문·생년월일 → 한 줄 요약(크게) → 확신도·비교군 → 근거 */
export function ProfileInfo({
  profile,
  sample,
  compareHref,
}: {
  profile: ProfileView;
  sample?: SampleView;
  compareHref?: string;
}) {
  const detail =
    profile.positionDetail && profile.positionDetail !== profile.positionLabel
      ? profile.positionDetail
      : null;
  const facts: string[] = [
    detail ? `${profile.positionLabel}(${detail})` : profile.positionLabel,
  ];
  facts.push(profile.age !== null ? `${profile.age}세` : "나이 정보 없음");
  if (profile.footLabel) facts.push(profile.footLabel); // 주발 정보가 없으면 뺀다 (사용자 요청 2026-12-05)
  const nationality = profile.nationality
    ? `${profile.nationalityBasis === "national-team" ? "국적(대표팀) " : ""}${profile.nationality}`
    : "국적 정보 없음";

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1">
      <p className="m-0 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[14px] text-ink-muted">
        {profile.club ? (
          <Link
            href={profile.club.href ?? "#"}
            className="group inline-flex min-h-11 items-center gap-2 text-ink-muted no-underline hover:text-accent sm:min-h-8"
          >
            <ClubMark club={profile.club} size={24} />
            <span className="underline decoration-1 underline-offset-2 group-hover:decoration-2">
              {profile.club.nameKo}
            </span>
          </Link>
        ) : (
          <span>소속 정보 없음</span>
        )}
        {[...facts, nationality].map((f) => (
          <span key={f}>· {f}</span>
        ))}
      </p>
      <h1 className="text-[30px] leading-[1.08] font-bold tracking-[-0.03em] sm:text-[clamp(30px,2.8vw,44px)]">
        {profile.nameKo ?? profile.nameEn}
      </h1>
      <p className="m-0 mb-3 font-num text-[15px] text-ink-muted">
        {profile.nameKo ? profile.nameEn : null}
        {profile.nameKo ? " · " : null}
        {profile.birthDateText ?? "생년월일 정보 없음"}
      </p>
      <SummaryBlock summary={profile.summary} sample={sample} />
      {compareHref ? (
        <Link
          href={compareHref}
          className="mt-1 inline-flex min-h-11 w-fit items-center text-[14px] font-bold text-accent hover:underline"
        >
          다른 선수와 비교하기 →
        </Link>
      ) : null}
    </div>
  );
}

function SummaryBlock({
  summary,
  sample,
}: {
  summary: ProfileView["summary"];
  sample?: SampleView;
}) {
  if (summary.status === "empty") {
    return (
      <p className="m-0 text-[15px]">
        <span className="sr-only">한 줄 요약: </span>
        <NoData className="font-bold">{summary.reason ?? "정보 없음"}</NoData>
      </p>
    );
  }
  if (summary.status === "pending")
    return <PendingNote>기록을 바탕으로 한 요약이 곧 붙습니다.</PendingNote>;
  const s: Insight = summary.data;
  return (
    <div className="flex flex-col">
      <p className="m-0 text-[17px] leading-snug font-medium sm:text-[18px]">
        <span className="sr-only">한 줄 요약: </span>
        {s.text}
      </p>
      <p className="m-0 mt-1 text-[13px] text-ink-muted">
        {CONFIDENCE_LABEL[s.confidence]}
        {s.lowSample ? " · 표본 부족" : ""}
        {sample?.poolText ? ` · 비교군: ${sample.poolText}` : ""}
      </p>
      <EvidenceDetails items={s.evidence} />
    </div>
  );
}

/** 가치 타일 아래 줄: 왼쪽 이름, 오른쪽 값 (시안 .vrow) */
function ValueRow({
  label,
  children,
}: {
  label: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="mt-3 flex flex-col gap-1 pt-3 shadow-[inset_0_1px_0_var(--color-tile2)]">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span className="text-[14px] text-ink-muted">{label}</span>
        {children}
      </div>
    </div>
  );
}

export function ValuePanel({
  value,
}: {
  value: ValueSectionView;
  compareHref?: string;
}) {
  const t = value.latestTransfer;
  const est = value.estimate;
  return (
    <section aria-labelledby="value-title" className="flex flex-col">
      <h2
        id="value-title"
        className="m-0 flex flex-wrap items-center gap-1.5 text-[15px] font-bold"
      >
        Touchline <TermTooltip termKey="estimated-value">추정가치</TermTooltip>{" "}
        <EstimateBadge />
        {value.estimateDraft ? <DraftBadge /> : null}
      </h2>
      {est.status === "ready" ? (
        <>
          <p className="m-0 mt-2 mb-3 font-num text-[clamp(36px,3.6vw,60px)] leading-none font-bold tracking-[-0.03em]">
            {est.data.rangeText}
          </p>
          <p className="m-0 text-[13px] text-ink-muted">
            {est.data.asOfText} 기준 · 계산 {est.data.calcVersion} ·{" "}
            {est.data.inputsSummary} · {est.data.fxNote} ·{" "}
            <Link
              href={est.data.methodUrl}
              className="text-accent underline underline-offset-2"
            >
              계산 방법
            </Link>
          </p>
          <EvidenceDetails items={est.data.factors} summary="계산 근거 보기" />
        </>
      ) : est.status === "empty" ? (
        <p className="m-0 mt-3 text-[14px] text-ink-muted">
          <b className="text-ink">정보 없음</b> ·{" "}
          {est.reason ?? "추정하지 않았습니다."}{" "}
          <Link
            href={ESTIMATE_METHOD_URL}
            className="text-accent underline underline-offset-2"
          >
            계산 방법
          </Link>
        </p>
      ) : (
        <p className="m-0 mt-3 text-[14px] text-ink-muted">
          <b className="text-ink">분석 준비 중</b> · 공식 승인 전에는
          &lsquo;시안&rsquo;으로 표시됩니다.
        </p>
      )}

      <ValueRow label="최근 이적료">
        {t ? (
          <span className="text-right">
            <span className="font-num text-[20px] font-bold">
              {t.feeText ?? "비공개"}
            </span>{" "}
            <span className="text-[13px] text-ink-muted">
              {t.dateText} {t.typeLabel}
            </span>
          </span>
        ) : (
          <NoData className="font-bold">정보 없음</NoData>
        )}
      </ValueRow>
      {t ? (
        <p className="m-0 mt-1 text-[13px] text-ink-muted">
          {[t.fromClub, t.toClub].filter(Boolean).join(" → ")}
          {t.fromClub || t.toClub ? " · " : ""}
          {t.originalText ? `발표 금액 ${t.originalText} · ` : ""}
          {t.fxNote ? `${t.fxNote} · ` : ""}
          <ExternalLink href={t.source.url}>출처: {t.source.name}</ExternalLink>
        </p>
      ) : (
        <p className="m-0 mt-1 text-[13px] text-ink-muted">
          출처가 확인된 이적 기록만 표시합니다.
        </p>
      )}

      <ValueRow label="언론 보도 시장가치">
        {value.press ? (
          <span className="text-right">
            <span className="font-num text-[20px] font-bold">
              {value.press.amountText}
            </span>{" "}
            <span className="text-[13px] text-ink-muted">
              {value.press.asOfText} 보도
            </span>
          </span>
        ) : (
          <NoData className="font-bold">정보 없음</NoData>
        )}
      </ValueRow>
      {value.press ? (
        <p className="m-0 mt-1 text-[13px] text-ink-muted">
          보도 금액 {value.press.originalText} ·{" "}
          {value.press.fxNote ? `${value.press.fxNote} · ` : ""}
          <ExternalLink href={value.press.source.url}>
            출처: {value.press.source.name}
          </ExternalLink>
        </p>
      ) : null}
    </section>
  );
}

/** 시즌 기록 타일: FPL 누적 기록 그대로 + 결정력·기회 창출 보조 해석 (시안 B 오른쪽 위) */
export function SeasonPanel({
  stats,
  extraInsights = [],
}: {
  stats: SeasonStatsView | null;
  extraInsights?: Insight[];
}) {
  return (
    <section aria-labelledby="season-title" className="flex flex-col">
      <h2
        id="season-title"
        className="m-0 mb-4 flex flex-wrap items-baseline gap-x-2 text-[15px] font-bold"
      >
        {stats ? `${stats.season} 시즌` : "이번 시즌"}
        <span className="text-[14px] font-normal text-ink-muted">
          {stats ? `리그 · ${stats.appearancesText}` : "리그"}
        </span>
      </h2>
      {stats ? (
        <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[15px]">
          {stats.rows.map((r) => (
            <div key={r.label} className="contents">
              <dt className="text-ink-muted">
                {r.termKey ? (
                  <TermTooltip termKey={r.termKey}>{r.label}</TermTooltip>
                ) : (
                  r.label
                )}
              </dt>
              <dd className="m-0 text-right font-num font-semibold">
                {r.value}
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="m-0">
          <NoData className="font-bold">시즌 기록 정보 없음</NoData>
        </p>
      )}
      {extraInsights.length > 0 ? (
        <div className="mt-4 flex flex-col gap-1 text-ink-muted">
          <h3 className="m-0 text-[13px] font-bold text-ink-muted">
            결정력 · 기회 창출
          </h3>
          {extraInsights.map((i) => (
            <InsightText key={i.text} insight={i} compact />
          ))}
        </div>
      ) : null}
    </section>
  );
}
