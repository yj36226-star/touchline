import { randomUUID } from "node:crypto";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { config } from "dotenv";
import { expect, test, type Page } from "@playwright/test";

// 문의 양식 (/contact) 스모크: 보내기 성공 · 필수 누락 · 함정 칸 · 꼬리/출처 페이지 링크.
// 저장 확인은 개발 DB 를 직접 읽는다. 테스트가 만든 문의는 끝나면 지운다 (내용 앞 표시 "[E2E]").
config({ path: ".env.local", quiet: true });
const dbFile = path.resolve(
  (process.env.DATABASE_URL ?? "file:./prisma/dev.db").replace(/^file:/, ""),
);

function rowsWith(marker: string) {
  const db = new DatabaseSync(dbFile);
  try {
    return db
      .prepare(
        `SELECT kind, subject, body, replyEmail, ipHash, status FROM ContactMessage WHERE body LIKE ?`,
      )
      .all(`%${marker}%`) as {
      kind: string;
      subject: string | null;
      body: string;
      replyEmail: string | null;
      ipHash: string;
      status: string;
    }[];
  } finally {
    db.close();
  }
}

// 테스트가 여러 일꾼에서 동시에 돌므로 자기가 만든 표시만 지운다
function cleanup(marker: string) {
  const db = new DatabaseSync(dbFile);
  try {
    db.prepare(`DELETE FROM ContactMessage WHERE body LIKE ?`).run(
      `%${marker}%`,
    );
  } finally {
    db.close();
  }
}

// 같은 출처 제한(10분 3건)에 테스트끼리 걸리지 않게 테스트마다 다른 IP 로 보낸다
async function openContact(page: Page, query = "") {
  const ip = `198.51.100.${Math.floor(Math.random() * 250) + 1}`;
  await page.setExtraHTTPHeaders({ "x-forwarded-for": ip });
  await page.goto(`/contact${query}`);
  // 화면 준비(시작 시각 찍힘)까지 기다린다. 개발 서버 첫 컴파일은 몇 초 걸린다
  await expect(page.locator('form[data-ready="true"]')).toHaveCount(1, {
    timeout: 30_000,
  });
  return ip;
}

// 화면을 연 뒤 3초 안의 제출은 자동 프로그램으로 거른다. 시작 시각은 브라우저에서 화면이 준비될 때 찍힌다
const waitHumanly = (page: Page) => page.waitForTimeout(3_200);

test("문의: 종류를 키보드로 고르고 보내면 접수 완료, DB 에 저장(IP 는 해시만)", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const ip = await openContact(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "무엇을 알려 주실 건가요?",
  );

  const kinds = page
    .getByRole("group", { name: "문의 종류" })
    .getByRole("radio");
  await expect(kinds).toHaveCount(5);
  await expect(page.getByRole("radio", { name: /오류 제보/ })).toBeChecked();
  // 키보드: 첫 칸에 초점 → 오른쪽 화살표 → 데이터 정정
  await page.getByRole("radio", { name: /오류 제보/ }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("radio", { name: /데이터 정정/ })).toBeChecked();
  await expect(page.getByLabel(/틀린 내용이 있는 화면 주소/)).toBeVisible();

  const marker = `[E2E] ${randomUUID()}`;
  await page.getByLabel(/^제목/).fill("생년월일 정정");
  await page.getByLabel(/화면 주소/).fill("/players/bukayo-saka");
  await page.getByLabel(/^내용/).fill(`${marker} 생년월일이 다릅니다.`);
  await expect(page.locator("#contact-body-count")).toContainText(`/ 2,000자`);
  await page.getByLabel(/답장 받을 메일/).fill("you@example.com");
  await expect(
    page.getByText("답장에만 쓰고, 처리가 끝나면 지웁니다."),
  ).toBeVisible();

  await waitHumanly(page);
  await page.getByRole("button", { name: "보내기" }).click();
  const done = page.getByRole("heading", { name: "문의를 접수했습니다" });
  // 개발 서버에 다른 테스트가 몰리면 저장 응답이 몇 초 걸린다
  await expect(done).toBeVisible({ timeout: 20_000 });
  await expect(done).toBeFocused();
  await expect(page.getByText("데이터 정정 문의를 받았습니다.")).toBeVisible();
  // 받은 내용을 화면에 다시 그리지 않는다
  await expect(page.getByText(marker)).toHaveCount(0);

  const rows = rowsWith(marker);
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({
    kind: "correction",
    subject: "생년월일 정정",
    replyEmail: "you@example.com",
    status: "received",
  });
  expect(rows[0].ipHash).toMatch(/^[0-9a-f]{64}$/);
  expect(rows[0].ipHash).not.toContain(ip);
  cleanup(marker);

  // 다른 문의 보내기 → 빈 양식
  await page.getByRole("button", { name: "다른 문의 보내기" }).click();
  await expect(page.getByLabel(/^내용/)).toHaveValue("");
  expect(errors).toEqual([]);
});

test("문의: 내용을 비우면 보내지 않고 내용 칸에 오류를 알린다", async ({
  page,
}) => {
  await openContact(page);
  await page.getByLabel(/^제목/).fill("[E2E] 내용 없음");
  await waitHumanly(page);
  await page.getByRole("button", { name: "보내기" }).click();
  await expect(
    page.getByRole("region", { name: "문의 양식" }).getByRole("alert"),
  ).toHaveText("입력한 내용을 확인해 주세요.");
  const body = page.getByLabel(/^내용/);
  await expect(body).toHaveAttribute("aria-invalid", "true");
  await expect(body).toBeFocused();
  await expect(page.getByText("내용을 적어 주세요.")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "문의를 접수했습니다" }),
  ).toHaveCount(0);

  // 잘못된 메일도 알려 준다
  await body.fill("[E2E] 메일 형식 확인");
  await page.getByLabel(/답장 받을 메일/).fill("not-mail");
  await page.getByRole("button", { name: "보내기" }).click();
  await expect(page.getByText(/메일 주소 형식을 확인해 주세요/)).toBeVisible();
  await expect(page.getByLabel(/답장 받을 메일/)).toBeFocused();
  expect(rowsWith("[E2E] 메일 형식 확인")).toHaveLength(0);
});

test("문의: 함정 칸이 채워지면 접수된 것처럼 보이지만 저장하지 않는다", async ({
  page,
}) => {
  await openContact(page);
  const marker = `[E2E] ${randomUUID()}`;
  await page.getByLabel(/^내용/).fill(`${marker} 광고 링크`);
  // 사람에게는 안 보이는 칸 (자동 프로그램 흉내)
  await page
    .locator('input[name="website"]')
    .evaluate((el: HTMLInputElement) => {
      el.value = "http://spam.example";
    });
  await waitHumanly(page);
  await page.getByRole("button", { name: "보내기" }).click();
  await expect(
    page.getByRole("heading", { name: "문의를 접수했습니다" }),
  ).toBeVisible({ timeout: 20_000 });
  expect(rowsWith(marker)).toHaveLength(0);
  cleanup(marker);
});

test("문의: 꼬리의 문의하기, 출처 페이지의 삭제 요청 링크, 모바일 넘침·터치 크기", async ({
  page,
}) => {
  await page.goto("/sources");
  const footerCta = page
    .getByRole("contentinfo")
    .getByRole("link", { name: /문의하기/ });
  await expect(footerCta).toHaveAttribute("href", "/contact");
  const box = await footerCta.boundingBox();
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);

  await page.getByRole("link", { name: "문의 양식(삭제 요청)" }).click();
  await expect(page).toHaveURL(/\/contact\?kind=takedown/);
  await expect(page.getByRole("radio", { name: /삭제 요청/ })).toBeChecked();
  await expect(
    page.getByLabel(/내릴 엠블럼·사진이 있는 화면 주소/),
  ).toBeVisible();

  // 제휴·기타는 화면 주소 칸이 없다
  await page.getByRole("radio", { name: /제휴/ }).click();
  await expect(page.getByLabel(/화면 주소/)).toHaveCount(0);

  const send = await page.getByRole("button", { name: "보내기" }).boundingBox();
  expect(send?.height ?? 0).toBeGreaterThanOrEqual(44);
  for (const label of await page.locator("fieldset li label").all()) {
    const b = await label.boundingBox();
    expect(b?.height ?? 0).toBeGreaterThanOrEqual(44);
  }
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);

  // 모르는 종류 값은 무시
  const res = await page.goto("/contact?kind=%3Cscript%3E");
  expect(res?.status()).toBe(200);
  await expect(page.getByRole("radio", { name: /오류 제보/ })).toBeChecked();
});
