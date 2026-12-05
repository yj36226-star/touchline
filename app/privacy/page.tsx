// 개인정보처리방침 초안 (2026-12-05 결정: 게시판 회원을 받으므로 공개 전 운영자 확인을 받는다, docs/decisions.md).
// 책임자 이름·연락처는 자리 표시만 둔다. 실명·개인 메일 금지. 검색 노출 막기(noindex)는 하지 않는다.
import type { Metadata } from "next";
import Link from "next/link";
import { Fill, Items, LegalDoc, LegalTable, type LegalSection } from "@/components/legal/LegalDoc";

export const metadata: Metadata = {
  title: "개인정보처리방침 (초안)",
  description: "Touchline이 모으는 개인정보 항목, 쓰는 목적, 보관 기간, 이용자 권리를 쉬운 말로 적었습니다. 공개 전 초안입니다.",
};

const contactLink = (
  <Link href="/contact?kind=other" className="text-accent underline underline-offset-2">
    문의 양식
  </Link>
);

const SECTIONS: LegalSection[] = [
  {
    id: "items",
    title: "모으는 개인정보",
    body: (
      <>
        <p className="m-0">꼭 필요한 것만 모읍니다. 이름·전화번호·주소·생년월일은 받지 않습니다.</p>
        <LegalTable
          head={["언제", "모으는 항목", "필수 여부"]}
          rows={[
            ["회원 가입", "메일 주소, 닉네임, 비밀번호(원문이 아니라 되돌릴 수 없게 바꾼 해시만 저장), 가입일", "필수"],
            ["사이트 이용", "접속 기록(로그인 시각, 접속 IP 등 보안 확인용 기록)", "자동 생성"],
            ["문의 양식", "문의 내용(종류·제목·내용·화면 주소), IP 해시(원래 IP 대신 되돌릴 수 없게 바꾼 값)", "필수"],
            ["문의 양식", "답장 받을 메일", "선택"],
          ]}
        />
        <p className="m-0 text-[14px] text-ink-muted">
          회원이 아니어도 선수·구단 화면과 게시판 읽기는 그대로 쓸 수 있습니다. 공개되는 것은 닉네임뿐이고 메일 주소는 다른 사람에게 보이지 않습니다.
        </p>
      </>
    ),
  },
  {
    id: "purpose",
    title: "쓰는 목적",
    body: (
      <Items
        items={[
          "회원 확인과 로그인 유지",
          "게시판 글·댓글·평점의 글쓴이 표시(닉네임)",
          "도배·스팸·규칙 위반을 막고 신고를 처리",
          "보안 사고(남의 계정 도용 등)를 확인",
          "문의에 답장하고 오류·데이터를 고침",
          "광고·마케팅 메일에는 쓰지 않습니다.",
        ]}
      />
    ),
  },
  {
    id: "retention",
    title: "보관 기간과 삭제",
    body: (
      <LegalTable
        head={["항목", "언제 지우나"]}
        rows={[
          ["회원 정보(메일·닉네임·비밀번호 해시·가입일)", "탈퇴하면 바로 삭제"],
          [
            "탈퇴한 회원이 쓴 글·댓글",
            <>
              <Fill>남겨 두고 글쓴이를 &quot;탈퇴한 회원&quot;으로 바꿀지, 함께 지울지 — 운영자 확인 필요</Fill>
            </>,
          ],
          ["직접 지운 글·댓글", "화면에서는 바로 사라지고, 신고 처리와 분쟁 확인을 위해 30일 뒤 완전 삭제"],
          [
            "접속 기록",
            <>
              <Fill>보관 기간 — 운영자 확인 필요(법정 최소 3개월)</Fill> 뒤 삭제
            </>,
          ],
          ["문의 답장 메일", "문의 처리가 끝나면 바로 삭제"],
          [
            "문의 내용·IP 해시",
            <>
              <Fill>보관 기간 — 운영자 확인 필요</Fill> 뒤 삭제
            </>,
          ],
        ]}
      />
    ),
  },
  {
    id: "children",
    title: "만 14세 미만",
    body: <p className="m-0">만 14세 미만은 회원으로 가입할 수 없습니다. 가입 때 만 14세 이상인지 확인하며, 만 14세 미만인 것이 확인되면 그 계정과 정보를 바로 지웁니다.</p>,
  },
  {
    id: "third-party",
    title: "다른 곳에 주는지",
    body: (
      <>
        <p className="m-0">
          모은 개인정보를 다른 회사나 사람에게 <b>주지도 팔지도 않습니다.</b> 법에 따라 수사기관 등이 정식으로 요청한 경우만 예외입니다.
        </p>
        <p className="m-0">
          사이트를 돌리는 서버·데이터베이스는 외부 업체를 씁니다: <Fill>서버·DB 업체 이름과 위치 — 배포 때 운영자 확인 필요</Fill>. 이 업체는 정보를 맡아 보관만 하고 다른
          용도로 쓰지 않습니다.
        </p>
      </>
    ),
  },
  {
    id: "cookies",
    title: "쿠키",
    body: (
      <>
        <p className="m-0">로그인 상태를 유지하는 쿠키 하나만 씁니다. 방문 추적·광고용 쿠키는 쓰지 않습니다.</p>
        <p className="m-0">
          나중에 일반 광고를 넣게 되면 광고 쿠키가 생길 수 있습니다. 그때는 이 방침을 고치고 사이트에서 <b>먼저 따로 알립니다.</b>
        </p>
        <p className="m-0 text-[14px] text-ink-muted">브라우저 설정에서 쿠키를 막을 수 있습니다. 다만 막으면 로그인이 유지되지 않습니다.</p>
      </>
    ),
  },
  {
    id: "rights",
    title: "이용자의 권리",
    body: (
      <>
        <p className="m-0">언제든 내 개인정보를 보거나(열람), 고치거나(정정), 지워 달라고(삭제) 요청할 수 있습니다. 처리를 멈춰 달라는 요청도 할 수 있습니다.</p>
        <Items
          items={[
            "닉네임 변경과 탈퇴는 로그인한 뒤 내 정보 화면에서 직접 할 수 있습니다.",
            <>그 밖의 요청은 {contactLink}에서 &quot;기타&quot;를 골라 보내 주세요. 본인 확인 뒤 지체 없이 처리하고 결과를 알려 드립니다.</>,
          ]}
        />
      </>
    ),
  },
  {
    id: "security",
    title: "안전하게 지키는 방법",
    body: (
      <Items
        items={[
          "비밀번호와 IP 는 원문을 저장하지 않고 되돌릴 수 없는 해시로만 저장합니다.",
          "사이트와 주고받는 내용은 암호화 연결(HTTPS)로만 오갑니다.",
          "운영자 화면은 로그인 틀린 횟수 제한·자동 로그아웃을 두고, 운영자가 한 처리를 기록합니다.",
          "개인정보를 볼 수 있는 사람을 운영자로만 제한합니다.",
        ]}
      />
    ),
  },
  {
    id: "officer",
    title: "개인정보 보호 책임자",
    body: (
      <>
        <LegalTable
          head={["구분", "내용"]}
          rows={[
            ["책임자", <Fill key="n">운영자 이름 — 사용자 확인 필요</Fill>],
            ["연락 방법", <>{contactLink} (메일 주소는 공개하지 않습니다)</>],
          ]}
        />
        <p className="m-0 text-[14px] text-ink-muted">
          처리 결과가 만족스럽지 않으면 개인정보침해 신고센터(국번 없이 118), 개인정보 분쟁조정위원회(1833-6972)에 도움을 요청할 수 있습니다.
        </p>
      </>
    ),
  },
  {
    id: "changes",
    title: "방침이 바뀔 때",
    body: <p className="m-0">이 방침을 고치면 시행 7일 전에 사이트에 알립니다. 이용자에게 불리하게 바뀌면 30일 전에 알립니다.</p>,
  },
];

export default function PrivacyPage() {
  return (
    <LegalDoc
      title="개인정보처리방침"
      lead="Touchline이 어떤 개인정보를 왜 모으고, 얼마나 보관하고, 어떻게 지우는지 쉬운 말로 적었습니다."
      sections={SECTIONS}
      other={{ href: "/terms", label: "이용약관" }}
    />
  );
}
