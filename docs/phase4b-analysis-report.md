# Phase 4b analysis 보고서: 금액을 원으로

브랜치 `phase-4b/analysis` (main c81ca9a 기준). 사용자 결정(2026-12-05): 화면 금액은 €·£ 대신 원, "€1M당" 단위도 쓰지 않는다.

## 1. 한 일

1. **환율 (config.ts)**: ECB 기준환율 고정값. 기준일 2026-12-04, `KRW_PER_EUR = 1425.57`, `GBP_PER_EUR = 0.83413`, `FX_TO_EUR.GBP = 1 / 0.83413` (이전 1.17). 출처 이름·주소·기준일·환산 표기 상수를 내보낸다. 자동 갱신은 하지 않는다.
2. **원 표기 모듈 (새 파일 money.ts)**: 계산은 EUR 그대로, 화면 문자열만 원.
   - 반올림 규칙(테스트 고정): 100억 원 미만 → 1억 원 단위, 100억 원 이상 → 10억 원 단위, 0.5억 원 미만 → "1억 원 미만", 1조 원 이상 → "1조 2,350억 원".
   - 단일 금액 "약 1,140억 원"(환산·추정이라 "약"), 범위 "860억~1,430억 원", 반올림 후 같으면 "약 860억 원".
3. **추정가치 (valuation.ts)**: `display` 를 원 범위로 바꾸고 `lowKrw`·`midKrw`·`highKrw`·`midDisplay`·`fxNote` 를 추가. 원 금액은 €0.5M 반올림을 거치지 않은 값에서 바로 반올림한다(이중 반올림 방지). 포지션 기본값 factor("약 640억 원"), 이적료 반영 라벨, 근거의 최근 이적료도 원 + 환산 표기. EUR `low/mid/high` 는 정렬·DB·배율용으로 남는다.
4. **가성비 (valueMetrics.ts)**: "100억 원당 공격포인트"(`pointsPer10BillionKrw`). 이적료 `fee.display` = "약 710억 원", `fee.krw`, `fee.fxNote`. 해석 문장: "이번 시즌 공격포인트 10개, 이적료 100억 원당 1.40개다." 근거(evidence) context에 환산 표기를 넣었다.
   - 단위 선택 이유(decisions.md): 빅4 이적료가 수백억~2천억 원이라 값이 0.x~10 사이로 읽기 좋다.
5. **문서**: 공개 문서 valuation.md에 금액 단위·반올림 절, 포지션 기본값(약 210억·430억·570억·640억 원), 이적료 환산, 예시 범위, 한계 9번(고정 환율), 버전 기록을 추가했다. 경로·코드 이름은 넣지 않았다. valuation-dev.md에는 상수 대응, 3-1장 원화 표기, 시드 표의 원 열(근사)을 적었다. analysis-interface.md·decisions.md도 고쳤다.
6. **지표 사전 (terms.json)**: "100억 원당 공격포인트"로 이름·설명·예시(700억 원, 10개 → 1.43)를 바꿨다. 공격포인트 설명도 고쳤다. slug `value-per-million` 은 링크 보존을 위해 그대로 뒀다.

## 2. 확인

- `npm run lint` 통과, `npm run typecheck` 통과, `npm test` 38파일 577개 통과.
- 새 테스트: `money.test.ts` (환율 상수, 반올림 경계 99.4/99.5/104.9/105억, 조 단위, 범위, NaN). `valueMetrics.test.ts` (100억 원당 값, GBP 환산 "약 850억 원", 모르는 통화). `valuation.test.ts` (원 범위 형식, factor·evidence에 €·£ 없음, EUR 범위와 10억 원 이내 일치, FWD 기본값 "약 640억 원").
- **frontend 파일 1곳 수정**: `lib/view-models/build-player.test.ts` 정규식만 바꿨다. 추정가치 `rangeText` 기대값 `€..M – €..M` → `..억~..억 원`. 분석 결과가 바뀌어 실패하던 테스트다. 화면 코드는 건드리지 않았다.

## 3. frontend 가 이어서 할 일 (화면이 쓸 이름)

`lib/analysis` 진입점에서 모두 import 가능.

| 용도 | 이름 |
|---|---|
| 환산 표기 문구 | `FX_NOTE` = "환산 · ECB 기준환율 2026-12-04" (`FX_SOURCE_NAME`, `FX_SOURCE_SHORT`, `FX_SOURCE_URL`, `FX_AS_OF`, `KRW_PER_EUR`) |
| 가성비 지표 이름 | `VALUE_METRIC_LABEL` = "100억 원당 공격포인트" (`VALUE_KRW_UNIT_LABEL` = "100억 원", `VALUE_KRW_UNIT` = 1e10) |
| 가성비 값 | `ValueMetrics.pointsPer10BillionKrw` / `pointsPer10BillionKrwDisplay` |
| 가성비 랭킹 | `rankByPointsPer10BillionKrw(rows, 10)` (rows 에 `pointsPer10BillionKrw`) |
| 이적료 | `FeeInfo.display` ("약 710억 원"), `FeeInfo.fxNote`, `FeeInfo.krw` |
| 추정가치 범위 | `ValuationEstimate.display` ("540억~1,000억 원"), `midDisplay`, `lowKrw`/`midKrw`/`highKrw`, `fxNote` |
| 금액 포맷 함수 | `formatKrw(krw, { approx })`, `formatKrwRange(lowKrw, highKrw)`, `formatEurAsKrw(eur)`, `toKrw(amount, currency)`, `eurToKrw(eur)`, `roundKrwEok(krw)` |

화면에 남은 €·£ (frontend 담당, 건드리지 않음):

- `app/value/page.tsx`: "€1M당 공격포인트" 제목·설명
- `components/player/sections.tsx`: "€1M당 공격포인트" 카드, 타임라인 범례 "추정가치(€M, 추정치)"
- `components/value/ValueRankTable.tsx`: 표 머리 "€1M당 공격포인트"
- `lib/view-models/format.ts`: `CURRENCY_SYMBOL` (이적료·언론 보도 시장가치 표기). 언론 보도 시장가치(press Valuation)도 원 표기로 바꾸려면 `toKrw` + `formatKrw` 를 쓰면 된다.
- `lib/view-models/build-analysis.ts`·`rankings.ts`: `pointsPerMillion*` → `pointsPer10BillionKrw*`, `rankByPointsPerMillion` → `rankByPointsPer10BillionKrw`.
- 커리어 타임라인 추정가치 선이 DB `Valuation.amount`(EUR)를 쓴다면 `eurToKrw` 로 바꿔 축 단위를 원으로.

**옮기는 동안 주의**: `pointsPerMillion`·`pointsPerMillionDisplay`·`rankByPointsPerMillion`·`ValueRankRow` 는 `@deprecated` 로 남겨 두어 타입 오류 없이 화면이 돌아간다. 하지만 가성비 해석 문장은 이미 "100억 원당"이다. 그래서 frontend가 옮기기 전까지 카드 숫자(€1M당)와 문장 숫자(100억 원당)가 다르게 보인다. frontend가 옮긴 뒤 analysis가 옛 필드를 지운다.

## 4. 메인 확인 필요 (결정 아님, 참고)

- 추정가치 공식·상수는 그대로라 버전 v0.1을 유지했다. GBP 환율이 1.17에서 1.1989로 바뀌면 파운드 이적료 앵커가 약 2.5% 커진다. 지금은 등록된 이적료가 없어 결과 변화가 없다.
