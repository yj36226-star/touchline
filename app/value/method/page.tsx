// 추정가치 계산 방법 공개 페이지. docs/valuation.md(analysis 담당)를 그대로 보여 준다 (CLAUDE.md 9장: 공식 공개).
// 마크다운은 HTML 로 바꾸지 않고 블록 해석 → React 글자로만 그린다 (HTML 주입 차단).
import type { Metadata } from "next";
import Link from "next/link";
import { VALUATION_STATUS } from "@/lib/analysis";
import { getValuationDoc } from "@/lib/db/queries/valuation-doc";
import { Markdown } from "@/components/ui/Markdown";
import { DraftBadge, EstimateBadge, NoData } from "@/components/ui/primitives";

export const metadata: Metadata = {
  title: "추정가치 계산 방법",
  description: "플레이어 렌즈 추정가치(추정치)의 입력, 공식, 계수, 한계를 공개합니다.",
};

export default async function ValuationMethodPage() {
  const blocks = await getValuationDoc();
  // 문서 첫 h1 은 페이지 제목과 겹치므로 빼고, 나머지 제목은 한 단계씩 내려 h2 부터 쓴다.
  const body = blocks ? blocks.filter((b, i) => !(i === 0 && b.type === "heading" && b.level === 1)) : null;
  return (
    <>
      <div className="flex flex-col gap-2">
        <p className="m-0 text-[14px]">
          <Link href="/value" className="text-accent underline underline-offset-2">
            가성비 순위
          </Link>{" "}
          › 계산 방법
        </p>
        <h1 className="flex flex-wrap items-center gap-2 text-[32px] font-black">
          추정가치 계산 방법 <EstimateBadge />
          {VALUATION_STATUS === "draft" ? <DraftBadge /> : null}
        </h1>
        <p className="m-0 text-[15px] text-ink-muted">
          플레이어 렌즈 추정가치는 실제 이적료나 시장 시세가 아닙니다. 아래 공식에 공개 데이터를 넣어 계산한 범위입니다.
        </p>
      </div>
      <article className="card">
        {body ? <Markdown blocks={body} shift={0} /> : <NoData>계산 방법 문서를 찾을 수 없습니다.</NoData>}
      </article>
    </>
  );
}
