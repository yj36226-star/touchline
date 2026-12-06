// 문의 읽기 (Phase 7). 운영자 화면은 아직 만들지 않는다(로그인·보안 범위가 커진다). 터미널에서만 읽는다.
//   npm run contact:list                 처리 전 문의 최근 20건 (전체 내용)
//   npm run contact:list -- --all        처리 완료까지 포함
//   npm run contact:list -- --limit 50   건수 바꾸기
//   npm run contact:done -- <id>         처리 완료 표시 + 답장 메일 지우기
// 받은 글은 남이 쓴 것이다: 터미널 제어 문자는 기호(�)로 바꿔 찍는다.
import "./lib/loadEnv";
import { prisma } from "../lib/db/client";
import { contactKindLabel, safeForTerminal } from "../lib/contact/rules";
import { listContacts, markContactDone } from "../lib/contact/store";
import { CONTACT_STATUS_LABELS } from "../lib/community/labels";

const kst = (d: Date) =>
  new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", dateStyle: "short", timeStyle: "short" }).format(d);

async function list(args: string[]) {
  const includeDone = args.includes("--all");
  const i = args.indexOf("--limit");
  const limit = i >= 0 ? Math.min(Math.max(Number(args[i + 1]) || 20, 1), 500) : 20;
  const rows = await listContacts(prisma, { limit, includeDone });
  if (rows.length === 0) {
    console.log(includeDone ? "문의가 없습니다." : "처리할 문의가 없습니다. (처리 완료까지 보려면 -- --all)");
    return;
  }
  console.log(`${includeDone ? "최근 문의" : "처리 전 문의"} ${rows.length}건 (최근 순)\n`);
  for (const r of rows) {
    const state = r.status === "done" ? `처리 완료 ${r.handledAt ? kst(r.handledAt) : ""}` : CONTACT_STATUS_LABELS[r.status];
    console.log(`#${r.id}  [${contactKindLabel(r.kind)}]  ${kst(r.createdAt)}  · ${state}`);
    if (r.subject) console.log(`  제목: ${safeForTerminal(r.subject)}`);
    if (r.pageUrl) console.log(`  화면: ${safeForTerminal(r.pageUrl)}`);
    console.log(`  답장 메일: ${r.replyEmail ? safeForTerminal(r.replyEmail) : "없음"}`);
    console.log(
      safeForTerminal(r.body)
        .split("\n")
        .map((l) => `  │ ${l}`)
        .join("\n"),
    );
    console.log("");
  }
  console.log("처리가 끝나면: npm run contact:done -- <번호>  (답장 메일을 지웁니다)");
}

async function done(args: string[]) {
  const id = Number(args[0]);
  if (!Number.isInteger(id) || id <= 0) {
    console.error("사용법: npm run contact:done -- <번호>   (번호는 contact:list 의 #숫자)");
    process.exitCode = 1;
    return;
  }
  const row = await prisma.contactMessage.findUnique({ where: { id }, select: { id: true } });
  if (!row) {
    console.error(`#${id} 문의가 없습니다.`);
    process.exitCode = 1;
    return;
  }
  const r = await markContactDone(prisma, id, new Date());
  console.log(`#${r.id} 처리 완료로 표시했습니다. 답장 메일 주소를 지웠습니다.`);
}

async function main() {
  const [cmd, ...args] = process.argv.slice(2);
  try {
    if (cmd === "list") await list(args);
    else if (cmd === "done") await done(args);
    else {
      console.error("사용법: npm run contact:list  |  npm run contact:done -- <번호>");
      process.exitCode = 1;
    }
  } finally {
    await prisma.$disconnect();
  }
}

void main();
