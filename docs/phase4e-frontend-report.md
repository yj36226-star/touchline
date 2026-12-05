# Phase 4e frontend 보고: 가성비 순위 삭제 + 상단 메뉴 순서

브랜치 `phase-4e/frontend` (main 기준). 사용자 결정 2026-12-05 "가성비 순위 필요없어 삭제해줘"(docs/decisions.md 맨 아래)와 메인 추가 지시(상단 메뉴 순서)를 반영했다.

## 없앤 것

| 항목 | 위치 |
|---|---|
| 가성비 순위 페이지 `/value` (100억 원당 공격포인트 순위, 순위에서 빠진 선수, 선수별 추정가치 표) | `app/value/page.tsx` 삭제 |
| 순위 표 컴포넌트 (홈·/value 공용) | `components/value/ValueRankTable.tsx` 삭제 |
| 상단 메뉴 "가성비 순위" | `components/layout/NavLinks.tsx` |
| 홈 "가성비 순위 상위 10명" 칸과 "순위 페이지" 링크 | `app/page.tsx`, `components/home/AnalysisHighlights.tsx` (`ValueTop10` 삭제) |
| 순위 전용 변환 함수: `VALUE_RANK_CRITERIA`, `rankValue`, `excludedFromValueRank`, `estimateRows`, 순위 행의 `value`·`estimate` 필드(`ValueRowView`, `EstimateRowView`) | `lib/view-models/rankings.ts` |
| 위 함수 단위 테스트 2묶음 ("가성비 순위", "선수별 추정가치 표") | `lib/view-models/rankings.test.ts` |
| e2e: 가성비 순위 페이지 추정치 라벨 검사, 홈 `value-top` 검사, 메뉴 페이지 목록의 `/value` | `e2e/player.spec.ts` |
| e2e: 금액 검사 대상의 `/value` | `e2e/money.spec.ts` (ECB 환산 표기 검사는 `/value/method` 로 옮김. 그 페이지 본문에 같은 문구가 있다) |
| `/value/method` 맨 위 "가성비 순위 › 계산 방법" 이동 링크 | `app/value/method/page.tsx` |

`/value` 로 들어오면 "페이지를 찾을 수 없습니다"(404)가 나온다. 사이트 안에 `href="/value"` 링크는 하나도 남지 않았다 (코드 검색 + e2e 로 확인).

## 남긴 것

- 선수 상세의 "가성비 지표" 칸 (`components/player/sections.tsx` 7번, `lib/view-models/player.ts`). 손대지 않았다.
- 추정가치 계산 방법 페이지 `/value/method` (주소 유지). 선수 상세 추정가치의 "계산 방법" 링크(`ESTIMATE_METHOD_URL`)도 그대로다.
- 지표 사전의 "가성비 지표" 풀이(`content/glossary/terms.json`): 선수 상세 칸을 설명하므로 그대로 뒀다.
- `lib/view-models/markdown.test.ts` 의 `safeHref("/value")` 는 링크 안전 검사 함수의 일반 테스트라 그대로 뒀다(화면 링크 아님).

## 홈 순서

검색 → 구단별 선수 둘러보기 → 이번 주 주목할 선수 → 오늘 경기 (design Q7 권장안과 같다). "이번 주 주목할 선수"는 옆 칸이 없어져서 2열 격자를 풀고 한 줄 전체 폭 카드로 바꿨다. e2e 에 순서 검사를 추가했다.

## 상단 메뉴 순서 (메인 추가 지시)

구단 → 선수 → 이슈 모음 → 지표 사전 → **선수 비교**. 데스크톱·모바일 가로 스크롤 메뉴는 같은 목록(`NAV_ITEMS`)을 쓰므로 둘 다 이 순서다. e2e 에 순서 검사를 추가했다.

- **사용자 답 대기**: 사용자가 말한 순서에 "선수 비교"가 없었다. 지우지 않고 일단 맨 뒤에 뒀다. 메뉴에서 뺄지, 다른 자리에 둘지 사용자에게 물어봐 달라.

## lib/analysis 의 순위 전용 코드 (지시대로 지우지 않음, analysis 담당 판단)

`lib/analysis/valueMetrics.ts` 의 아래 코드는 이제 화면 어디에서도 쓰지 않는다. 자기 테스트(`valueMetrics.test.ts`)에서만 쓴다.

- `ValueRankRowKrw`, `rankByPointsPer10BillionKrw` (184~198행 근처)
- `ValueRankRow`, `rankByPointsPerMillion` (200행~, 유로 기준 옛 순위 함수)

선수 상세가 쓰는 `computeValueMetrics`·`latestSigning`·`toEur` 등은 계속 쓴다. `lib/analysis/config.ts` 의 `VALUE_METRIC_LABEL`·`FX_NOTE` 도 선수 상세가 쓴다.

## 확인 결과

| 검사 | 결과 |
|---|---|
| `npm run lint` | 오류·경고 0 |
| `npm run typecheck` | 통과 |
| `npm test` | 38개 파일, 577개 통과 |
| `npm run build` | 통과. 경로 목록에 `/value` 없음, `/value/method` 있음 |
| `npm run test:e2e` | 41개 통과, 3개 건너뜀(금액 글자 검사는 원래 데스크톱 전용이라 모바일에서 건너뜀) |

e2e 실행 방식: 3000번 포트에 main 폴더 개발 서버가 떠 있어 건드리지 않았다. 임시 설정으로 이 폴더 빌드를 3107번 포트(`next start`)에 띄워 전체를 돌렸고, 임시 설정 파일은 지웠다.
