# Phase 4c frontend 보고서 — 2단계: 금액 한화 표시

작성: frontend 에이전트, 2026-12-05. 브랜치 `phase-4c/frontend` (main 51c6c69 기준).

사용자 결정(2026-12-05): 화면의 금액은 모두 원. €·£·"€1M당" 단위를 쓰지 않는다. 환산은 ECB 기준환율 고정값(2026-12-04).
환산·반올림은 analysis 의 `toKrw`·`formatKrw`·`FX_NOTE`·`VALUE_METRIC_LABEL` 등만 쓰고, 화면 쪽에 환율 식을 새로 만들지 않았다.

## 1. 바꾼 화면

| 위치 | 전 | 후 |
|---|---|---|
| 선수 상세 · 최근 이적료 | `€12M` | 큰 글씨 `약 170억 원`, 출처 줄 `발표 금액 1,200만 유로 · 환산 · ECB 기준환율 2026-12-04 · 출처: …` |
| 선수 상세 · 추정가치 | `€16M – €33M` | analysis 의 원 범위 `230억~470억 원` 그대로, 보조 줄에 환산 표기 |
| 선수 상세 · 언론 보도 시장가치 | `€20M` | `약 290억 원`, 출처 줄 `보도 금액 2,000만 유로 · 환산 · …` |
| 선수 상세 · 커리어 흐름 | 범례 `추정가치(€M, 추정치)`, 사건 `이적료 €12M`, y축 백만 유로 | 범례 `추정가치(억 원, 추정치 · 환산 · ECB 기준환율 2026-12-04)`, 사건 `이적료 약 170억 원`, y축 억 원(천 단위 쉼표) |
| 선수 상세 · 가성비 지표 | `€1M당 공격포인트` 카드 | `100억 원당 공격포인트`(값 `pointsPer10BillionKrw`), 보조 `공격포인트 N개 ÷ 이적료 약 …억 원 (환산 · …)` |
| /value | 제목·표 머리·설명 `€1M당 공격포인트`, 기준 문장 `(€M)` | `100억 원당 공격포인트 순위`, 기준 문장에 `÷ 100억 원`·환산 표기, 이적료 칸 출처 줄에 환산 표기, 추정가치 표 설명에 `금액은 원 (환산 · …)` |
| 홈 가성비 상위 10명 | 같은 표·기준 문장 | 위와 같음 (공용 표 `ValueRankTable`, 공용 기준 문장) |
| 근거 보기 | 분석 근거 그대로 | analysis 가 이미 원 + 환산 표기로 만든다. 화면은 옮기기만 함 |
| 푸터 데이터 출처 | — | `금액 원화 환산: 유럽중앙은행(ECB) 기준환율 2026-12-04 고정값 (1유로 = 1,425.57원)` + ECB 링크 |

지시 3번(구단이 원래 통화로 발표한 금액): 본문·표 값은 원만 쓰고, 원문 금액은 출처 줄에 작게 남겼다. 단 `£50M` 처럼 기호·영어 단위로 쓰지 않고 `5,000만 파운드`처럼 우리말 단위로 적었다. 전 페이지 검사(€·£·M 금지)와 "영어 쓰지 마" 요청을 함께 지키기 위해서다.

환율을 모르는 통화(지금 FX 표에는 EUR·GBP 만 있음)는 환산하지 않고 `원화 환산 정보 없음` + 원문 금액을 보인다. 추정가치 선에서는 그 점을 뺀다.

## 2. "클린시트" → "무실점 경기"

구단 페이지 선수단 표(골키퍼 열 머리), 구단 지표 타일 이름, "최다 무실점 경기 (골키퍼)" 카드, 용어 툴팁 이름표. 지표 사전(terms.json)은 이미 "무실점 경기"였다. 구단 지표 타일 보조 문구는 이름과 겹쳐 `N경기 중`으로 줄였다.
사이트 한 줄 소개("스카우팅 리포트")는 지시대로 그대로 뒀다.

## 3. 코드

- `lib/view-models/format.ts`: `formatMoney`·`formatMoneyRange`(€ 기호) 삭제 → `formatMoneyKrw(amount, currency)` (`toKrw` + `formatKrw`, 원문은 `formatOriginalAmount`).
- `lib/view-models/player.ts`: `TransferFeeView`·`PressValuationView`·`EstimatedValueView` 에 `fxNote`(+ `originalText`), `ValuePointView.valueM` → `valueEok`, `ValueMetricsView.pointsPerMillion` → `pointsPer10BillionKrw`.
- `lib/view-models/rankings.ts`: `rankByPointsPerMillion` → `rankByPointsPer10BillionKrw`, 행 필드 `pointsPer10BillionKrw*`, 이적료에 `fxNote`.
- 화면: `ProfileHeader`, `sections`, `CareerTimelineChart`, `ValueRankTable`, `/value`, `SiteChrome`(푸터), `ClubSections`, `TermTooltip`, `club.ts`.
- 화면은 이제 analysis 의 `@deprecated` 필드(`pointsPerMillion`·`pointsPerMillionDisplay`·`rankByPointsPerMillion`·`ValueRankRow`)를 하나도 쓰지 않는다 → analysis 가 지워도 된다.

## 4. 확인

| 명령 | 결과 |
|---|---|
| `npm run lint` | 통과 |
| `npm run typecheck` | 통과 |
| `npm test` | 38개 파일, 579개 테스트 통과 (원 표기 단위 테스트 추가·수정) |
| `npm run build` | 통과 |
| `npm run test:e2e` | 39개 통과, 3개 건너뜀(새 금액 검사의 모바일 쪽, 글자 검사라 데스크톱만) |

새 e2e `e2e/money.spec.ts`: 고정 페이지 8개 + 빅4 구단 페이지 + 선수 상세 전체(빌드 기준 114명)의 글자·숨은 툴팁·aria-label·title·문서 제목에서 `€`·`£`·숫자 뒤 `M`/`K` 단위를 찾는다. 금액 옆 환산 표기와 푸터 ECB 링크도 본다.
검사가 실제로 잡는지: 같은 검사를 3000번 포트의 main 서버(옛 화면)에 읽기만 해서 돌려 보니 홈·/value 의 `€1M당`, `€16M – €33M` 등을 찾아 실패했다.

e2e 실행 방식: 3000번 포트에 main 폴더 개발 서버가 떠 있어 그 서버는 건드리지 않고, 임시 설정으로 이 폴더 빌드를 3107번 포트(`next start`)에 띄워 전체를 돌렸다. 임시 설정 파일은 지웠다.

## 5. 메인이 결정할 것

없음. 참고: 원문 금액을 `£50M` 대신 `5,000만 파운드`로 적은 것이 지시 3번 예시와 다르다(이유는 1장).
