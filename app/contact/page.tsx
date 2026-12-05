// 문의 (/contact). 시안 B "종류 먼저 고르기" (2026-12-05 사용자 결정, docs/design/variants/contact/b.html).
// 메일 주소를 공개하지 않고 사이트 안 양식으로 받는다. 저장은 서버 액션(app/contact/actions.ts), 읽기는 npm run contact:list.
// ?kind=takedown 처럼 종류를 미리 골라 열 수 있다 (데이터 출처 페이지의 삭제 요청 링크). 주소는 양식이 브라우저에서 읽는다:
// 서버에서 읽으면 Suspense 대체 양식이 먼저 보였다가 바뀌면서, 그 사이에 쓴 글이 사라질 수 있어서다.
import type { Metadata } from "next";
import { ContactArea } from "@/components/contact/ContactForm";

export const metadata: Metadata = {
  title: "문의",
  description: "오류 제보, 데이터 정정, 엠블럼·사진 삭제 요청, 제휴 문의를 받습니다.",
};

export default function ContactPage() {
  return (
    <>
      <section className="card">
        <h1 className="m-0 text-[32px] font-bold tracking-[-0.03em]">무엇을 알려 주실 건가요?</h1>
        <p className="mt-1.5 mb-0 text-[14px] text-ink-muted">종류를 고르면 그에 맞는 칸이 나옵니다. 보통 3일 안에 확인합니다.</p>
      </section>
      <ContactArea />
    </>
  );
}
