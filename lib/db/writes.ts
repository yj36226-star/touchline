// 출처가 필요한 레코드의 저장 함수. 반드시 이 함수들을 거쳐 저장한다 (zod → DB CHECK 두 겹).
import type { PrismaClient } from "./generated/client";
import {
  careerEventInputSchema,
  contractInputSchema,
  issueInputSchema,
  photoInputSchema,
  transferInputSchema,
  valuationInputSchema,
  type CareerEventInput,
  type ContractInput,
  type IssueInput,
  type PhotoInput,
  type TransferInput,
  type ValuationInput,
} from "./validation";

type Db = Pick<PrismaClient, "transfer" | "valuation" | "issue" | "photo">;
type Db1c = Pick<PrismaClient, "player" | "careerEvent">;

export async function createTransfer(db: Db, input: TransferInput | Record<string, unknown>) {
  const data = transferInputSchema.parse(input);
  return db.transfer.create({ data });
}

export async function createValuation(db: Db, input: ValuationInput | Record<string, unknown>) {
  const v = valuationInputSchema.parse(input);
  if (v.type === "press") {
    return db.valuation.create({
      data: {
        playerId: v.playerId,
        type: "press",
        amount: v.amount,
        currency: v.currency,
        asOf: v.asOf,
        sourceUrl: v.sourceUrl,
        sourceName: v.sourceName,
      },
    });
  }
  return db.valuation.create({
    data: {
      playerId: v.playerId,
      type: "estimate",
      amount: v.amount,
      amountLow: v.amountLow,
      amountHigh: v.amountHigh,
      currency: v.currency,
      asOf: v.asOf,
      calcVersion: v.calcVersion,
    },
  });
}

export async function createIssue(db: Db, input: IssueInput | Record<string, unknown>) {
  const data = issueInputSchema.parse(input);
  return db.issue.create({ data });
}

/** 선수당 사진 1장. 이미 있으면 바꾼다. 운영자가 내린 사진(takenDownAt)은 바꾸지 않는다 (되돌리기는 운영자만). */
export async function upsertPhoto(db: Db, input: PhotoInput) {
  const data = photoInputSchema.parse(input);
  const existing = await db.photo.findUnique({ where: { playerId: data.playerId } });
  if (existing?.takenDownAt) return existing;
  return db.photo.upsert({ where: { playerId: data.playerId }, create: data, update: data });
}

/** 계약 만료일을 Player 에 반영한다 (출처 필수: zod → Player_contract_check). */
export async function setPlayerContract(db: Db1c, input: ContractInput | Record<string, unknown>) {
  const { playerId, ...data } = contractInputSchema.parse(input);
  return db.player.update({ where: { id: playerId }, data });
}

/** 커리어 사건 저장 (출처 필수: zod → CareerEvent CHECK). */
export async function createCareerEvent(db: Db1c, input: CareerEventInput | Record<string, unknown>) {
  const data = careerEventInputSchema.parse(input);
  return db.careerEvent.create({ data });
}
