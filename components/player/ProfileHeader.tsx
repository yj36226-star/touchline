// 1. 프로필 헤더 + 2. 가치 영역 3단 (시안처럼 한 카드 안에 좌·중·우)
import Image from "next/image";
import Link from "next/link";
import type { ProfileView, ValueSectionView } from "@/lib/view-models/player";
import { ESTIMATE_METHOD_URL } from "@/lib/view-models/build-analysis";
import { EvidenceDetails, InsightText } from "@/components/ui/Evidence";
import { TermTooltip } from "@/components/ui/TermTooltip";
import { Badge, ClubChip, DraftBadge, EstimateBadge, ExternalLink, NoData, PendingNote } from "@/components/ui/primitives";

export function PlayerPhoto({ profile }: { profile: ProfileView }) {
  const { photo } = profile;
  const name = profile.nameKo ?? profile.nameEn;
  if (!photo) {
    return (
      <figure className="m-0 flex w-[160px] shrink-0 flex-col gap-2 sm:w-[200px]">
        <div
          role="img"
          aria-label={`${name} 이름 머리글자 그림 (자유 라이선스 사진 없음)`}
          className="flex aspect-[5/6] w-full items-center justify-center rounded-xl border border-line bg-[#E8EBE4]"
        >
          <span aria-hidden="true" className="font-num text-5xl font-bold text-[#5B6472]">
            {profile.initials}
          </span>
        </div>
        <figcaption className="text-[12px] leading-normal text-ink-muted">자유 라이선스 사진이 없어 이니셜로 표시합니다.</figcaption>
      </figure>
    );
  }
  return (
    <figure className="m-0 flex w-[160px] shrink-0 flex-col gap-2 sm:w-[200px]">
      {/* 위키미디어 커먼즈 표준 폭 썸네일을 브라우저가 바로 받는다 (최적화 서버 거치지 않음, lib/view-models/photo.ts). */}
      <Image
        src={photo.imageUrl}
        alt={`${name} 사진`}
        width={200}
        height={240}
        unoptimized
        priority
        className="aspect-[5/6] h-auto w-full rounded-xl border border-line bg-[#E8EBE4] object-cover object-top"
      />
      <figcaption className="text-[12px] leading-normal text-ink-muted">
        사진: {photo.author} /{" "}
        <ExternalLink href={photo.sourcePageUrl}>Wikimedia Commons</ExternalLink>,{" "}
        {photo.licenseUrl ? <ExternalLink href={photo.licenseUrl}>{photo.license}</ExternalLink> : photo.license}
      </figcaption>
    </figure>
  );
}

export function ProfileInfo({ profile }: { profile: ProfileView }) {
  const facts: string[] = [];
  const detail = profile.positionDetail && profile.positionDetail !== profile.positionLabel ? profile.positionDetail : null;
  facts.push(detail ? `${profile.positionLabel} · ${detail}` : profile.positionLabel);
  facts.push(profile.age !== null ? `${profile.age}세` : "나이 정보 없음");
  if (profile.footLabel) facts.push(profile.footLabel); // 주발 정보가 없으면 칩을 아예 뺀다 (사용자 요청 2026-12-05)

  return (
    <div className="flex min-w-0 flex-1 basis-[320px] flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        {profile.club ? (
          <span className="pr-1">
            <ClubChip club={profile.club} size="lg" />
          </span>
        ) : (
          <Badge>소속 정보 없음</Badge>
        )}
        {facts.map((f) => (
          <Badge key={f}>{f}</Badge>
        ))}
      </div>
      <div>
        <h1 className="text-[34px] font-black leading-tight sm:text-[44px]">{profile.nameKo ?? profile.nameEn}</h1>
        {profile.nameKo ? <p className="mt-1 text-[15px] text-ink-muted">{profile.nameEn}</p> : null}
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[14px]">
        <dt className="text-ink-muted">생년월일</dt>
        <dd className="m-0">{profile.birthDateText ?? <NoData />}</dd>
        <dt className="text-ink-muted">{profile.nationalityBasis === "national-team" ? "국적(대표팀)" : "국적"}</dt>
        <dd className="m-0">{profile.nationality ?? <NoData />}</dd>
      </dl>
      <div className="max-w-[640px]">
        <p className="mb-1 text-[13px] font-bold text-ink-muted">한 줄 요약</p>
        {profile.summary.status === "ready" ? (
          <InsightText insight={profile.summary.data} />
        ) : profile.summary.status === "empty" ? (
          <NoData>{profile.summary.reason ?? "정보 없음"}</NoData>
        ) : (
          <PendingNote>기록을 바탕으로 한 요약이 곧 붙습니다.</PendingNote>
        )}
      </div>
    </div>
  );
}

function ValueBlock({ title, children, first = false }: { title: React.ReactNode; children: React.ReactNode; first?: boolean }) {
  return (
    <div className={`flex flex-col gap-0.5 ${first ? "" : "border-t border-[#ECEEE8] pt-3"}`}>
      <p className="m-0 flex items-center gap-1.5 text-[13px] font-bold text-ink-muted">{title}</p>
      {children}
    </div>
  );
}

export function ValuePanel({ value, compareHref }: { value: ValueSectionView; compareHref: string }) {
  const t = value.latestTransfer;
  return (
    <section
      aria-labelledby="value-title"
      className="flex flex-1 basis-[280px] flex-col justify-center gap-3.5 lg:max-w-[320px] lg:border-l lg:border-line lg:pl-8"
    >
      <h2 id="value-title" className="sr-only">
        가치
      </h2>
      <ValueBlock title="최근 이적료" first>
        {t ? (
          <>
            <p className="m-0">
              <span className="font-num text-[32px] font-bold">{t.feeText ?? "비공개"}</span>{" "}
              <span className="text-[14px] text-[#2A3444]">
                {t.dateText} {t.typeLabel}
              </span>
            </p>
            <p className="m-0 text-[12px] text-ink-muted">
              {[t.fromClub, t.toClub].filter(Boolean).join(" → ")}
              {t.fromClub || t.toClub ? " · " : ""}
              {t.originalText ? `발표 금액 ${t.originalText} · ` : ""}
              {t.fxNote ? `${t.fxNote} · ` : ""}
              <ExternalLink href={t.source.url}>출처: {t.source.name}</ExternalLink>
            </p>
          </>
        ) : (
          <p className="m-0 text-[15px]">
            <NoData />
            <span className="block text-[12px] text-ink-muted">출처가 확인된 이적 기록만 표시합니다.</span>
          </p>
        )}
      </ValueBlock>

      <ValueBlock
        title={
          <>
            플레이어 렌즈 <TermTooltip termKey="estimated-value">추정가치</TermTooltip> <EstimateBadge />
            {value.estimateDraft ? <DraftBadge /> : null}
          </>
        }
      >
        {value.estimate.status === "ready" ? (
          <>
            <p className="m-0">
              <span className="font-num text-[26px] font-bold">{value.estimate.data.rangeText}</span>{" "}
              <span className="text-[13px] text-ink-muted">{value.estimate.data.asOfText} 기준</span>
            </p>
            <p className="m-0 text-[12px] text-ink-muted">
              {value.estimate.data.inputsSummary} · {value.estimate.data.fxNote} · 계산 {value.estimate.data.calcVersion} ·{" "}
              <Link href={value.estimate.data.methodUrl} className="inline-flex min-h-6 items-center text-accent underline underline-offset-2">
                계산 방법
              </Link>
            </p>
            <EvidenceDetails items={value.estimate.data.factors} summary="계산 근거 보기" />
          </>
        ) : value.estimate.status === "empty" ? (
          <p className="m-0 text-[14px] text-ink-muted">
            <b className="text-ink">정보 없음</b> · {value.estimate.reason ?? "추정하지 않았습니다."}{" "}
            <Link href={ESTIMATE_METHOD_URL} className="text-accent underline underline-offset-2">
              계산 방법
            </Link>
          </p>
        ) : (
          <p className="m-0 text-[14px] text-ink-muted">
            <b className="text-ink">분석 준비 중</b> · 공식 승인 전에는 &lsquo;시안&rsquo;으로 표시됩니다.
          </p>
        )}
      </ValueBlock>

      <ValueBlock title="언론 보도 시장가치">
        {value.press ? (
          <>
            <p className="m-0">
              <span className="font-num text-[26px] font-bold">{value.press.amountText}</span>{" "}
              <span className="text-[13px] text-ink-muted">{value.press.asOfText} 보도</span>
            </p>
            <p className="m-0 text-[12px] text-ink-muted">
              보도 금액 {value.press.originalText} · {value.press.fxNote ? `${value.press.fxNote} · ` : ""}
              <ExternalLink href={value.press.source.url}>출처: {value.press.source.name}</ExternalLink>
            </p>
          </>
        ) : (
          <p className="m-0 text-[15px]">
            <NoData />
          </p>
        )}
      </ValueBlock>

      <Link
        href={compareHref}
        className="inline-flex h-11 items-center justify-center rounded-[10px] bg-accent text-[15px] font-bold text-white no-underline hover:bg-[#1E40AF]"
      >
        다른 선수와 비교하기
      </Link>
    </section>
  );
}
