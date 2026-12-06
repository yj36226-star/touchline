// 운영자 로그인 (/admin/login). 회원 로그인과 따로 있는 문. 비밀번호만(2단계 없음, 사용자 결정).
import type { Metadata } from "next";
import { AdminLoginForm } from "@/components/admin/AdminLoginForm";

export const metadata: Metadata = { title: "운영자 로그인" };

export default function AdminLoginPage() {
  return (
    <div className="grid min-h-[70vh] place-items-center px-2 py-6">
      <section className="card w-full max-w-[440px] !p-8" aria-labelledby="al-h">
        <p className="m-0 flex items-center gap-2">
          <span className="font-logo text-[27px] leading-none font-black tracking-[0.06em] uppercase">Touchline</span>
          <span className="cm-lab ops">운영</span>
        </p>
        <h1 id="al-h" className="mt-6 mb-1 text-[24px] font-bold">
          운영자 로그인
        </h1>
        <p className="mt-0 mb-5 text-[14px] text-ink-muted">회원 로그인과 따로 있는 문입니다. 이 주소는 메뉴·검색에 나오지 않습니다.</p>
        <AdminLoginForm />
        <ul className="cm-rules mt-5">
          <li>
            <span className="o">·</span>
            <span>5번 연달아 틀리면 15분 잠금 (잠긴 동안은 맞는 비밀번호도 거절)</span>
          </li>
          <li>
            <span className="o">·</span>
            <span>30분 동안 아무것도 안 하면 자동 로그아웃</span>
          </li>
          <li>
            <span className="o">·</span>
            <span>로그인·실패·잠금·처리 기록은 모두 남습니다</span>
          </li>
        </ul>
      </section>
    </div>
  );
}
