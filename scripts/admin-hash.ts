// 운영자 비밀번호 해시 만들기 (Phase 9). 운영자 로그인은 비밀번호만 쓴다 (2026-12-05 사용자 결정).
//   npm run admin:hash
// 비밀번호를 두 번 입력받아(화면에 안 보임) argon2id 해시를 만들고, .env.local 에 붙일 한 줄을 찍는다.
// 해시는 base64 로 감싼다: Next.js 가 .env 값의 "$" 를 변수로 풀어 버리기 때문 (lib/community/adminAuth.ts 가 풀어 읽는다).
// 비밀번호 원문은 어디에도 저장·기록하지 않는다. 명령줄 인자로 받지 않는 것도 셸 기록에 남지 않게 하려는 것.
import { hash } from "@node-rs/argon2";
import { COMMUNITY_LIMITS } from "../lib/community/config";

function readHidden(prompt: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const stdin = process.stdin;
    if (!stdin.isTTY) {
      reject(new Error("터미널에서 직접 실행해 주세요 (비밀번호를 파이프로 넘기지 않습니다)."));
      return;
    }
    process.stdout.write(prompt);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    let value = "";
    const onData = (ch: string) => {
      for (const c of ch) {
        if (c === "\r" || c === "\n") {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off("data", onData);
          process.stdout.write("\n");
          resolve(value);
          return;
        }
        if (c === "\u0003") {
          process.stdout.write("\n");
          process.exit(130);
        }
        if (c === "\u007f" || c === "\b") value = value.slice(0, -1);
        else value += c;
      }
    };
    stdin.on("data", onData);
  });
}

async function main() {
  const min = Math.max(12, COMMUNITY_LIMITS.passwordMin);
  const pw = await readHidden(`운영자 비밀번호 (${min}자 이상): `);
  if (Array.from(pw).length < min) throw new Error(`${min}자 이상으로 정해 주세요. 2단계 인증이 없으므로 길고 다른 곳에 쓰지 않는 비밀번호가 필요합니다.`);
  const again = await readHidden("한 번 더: ");
  if (pw !== again) throw new Error("두 비밀번호가 다릅니다.");
  const h = await hash(pw);
  console.log("\n아래 한 줄을 .env.local 에 붙여 넣으세요 (커밋 금지):\n");
  console.log(`ADMIN_PASSWORD_HASH=${Buffer.from(h, "utf8").toString("base64")}`);
  console.log("\n배포 서버(Vercel)에도 같은 값을 환경 변수로 넣어야 운영자 로그인이 켜집니다.");
}

main().catch((e: Error) => {
  console.error(e.message);
  process.exit(1);
});
