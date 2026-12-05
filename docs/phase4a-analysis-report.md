# Phase 4a analysis 완료 보고

작성: analysis 에이전트 (2026-12-05) · 브랜치 `phase-4a/analysis` (main `477f7d9` 기준, main 병합 안 함)

## 1. 한 것

### 1-1. 사용자 결정 A1·A2 반영

- **A1 (이번 시즌 0분 → 추정 안 함)**: 규칙은 Phase 3b 에 이미 들어가 있었다. 이번에 확정·보강했다.
  - `estimateValue`: 출전 0분이면(NaN·음수 포함 `!(minutes > 0)`) 지난 시즌 기록이 있어도 `available: false`.
  - 사유 상수 두 개 (`lib/analysis/valuation.ts`):
    - `NO_MINUTES_REASON` = "이번 시즌 출전 기록이 없어 추정하지 않는다."
    - `NO_MINUTES_WITH_PAST_REASON` = 위 문장 + " 지난 시즌 기록만으로는 추정하지 않는다." — 지난 시즌 출전 기록이 있는 선수. 화면에서 지난 시즌 기록이 보이는데 추정가치가 없는 이유를 바로 알 수 있게 한다.
  - 1분 이상 ~ 평가 기준(13라운드 205분) 미만은 지금처럼 지난 시즌(900분 이상)으로 보충한다.
- **A2 (섞는 비율 유지)**: `VALUATION_PAST` 값 그대로. 공식이 바뀌지 않아 버전 `v0.1`·상태 `draft`("시안") 그대로.

### 1-2. 경계 테스트 (`valuation.test.ts` "이번 시즌 출전 0분 경계")

| 경우 | 결과 |
|---|---|
| 0분 + 지난 시즌 주전 | 추정 안 함, `NO_MINUTES_WITH_PAST_REASON`, "추정치"·"시안" 라벨 유지 |
| 0분 + 지난 시즌 없음 / 빈 배열 / 지난 시즌 0분 | 추정 안 함, `NO_MINUTES_REASON` |
| NaN·음수 출전 | 추정 안 함 |
| 1분 + 지난 시즌 주전 | 지난 시즌만으로 추정 (`currentScore: null`, 비중 100%, 출전 계수 ≈ ×0.5), 범위 순서 정상 |
| 1분 + 지난 시즌 없음 | 추정 안 함, 사유에 "평가 기준(205분)" |
| 평가 기준 직전 204분 | 지난 시즌 있으면 지난 시즌만, 없으면 추정 안 함 |
| 평가 기준 직후 205분 | 이번 시즌 점수 사용, 지난 시즌 비중 상한 80% / 지난 시즌 없으면 비중 0 + "지난 시즌 기록" 누락 표시 |
| 지난 시즌 899분 / 900분 (평가 보류 선수) | 899분은 없는 것과 같아 추정 안 함, 900분은 추정 |

### 1-3. 문서

- `docs/valuation.md` (공개): 4장 1번을 "0분이면 지난 시즌 주전이어도 지난 시즌 기록만으로는 추정하지 않는다, 화면에는 '정보 없음' + 이유, 1분이라도 뛰면 2번 규칙"으로 고쳤다. 버전 기록에 "공식 변화 없음, 0분 규칙·섞는 비율 확정" 줄 추가. 파일 경로·코드 이름 없음.
- `docs/valuation-dev.md`: 3장에 0분 처리·사유 상수·경계 테스트 위치, 6장 개발 기록에 Phase 4a 줄.

### 1-4. lib/analysis 밖은 손대지 않음

`pastSeasons` 화면 연결은 frontend 몫이라 건드리지 않았다. 입력 모양은 `valuation-dev.md` 4장과 같다 (`PlayerSeasonHistory` 필드 이름·null 그대로 → `PastSeasonLine`). 모양이 달라질 일은 없었다.

## 2. 114명 DB 점검 (읽기 전용, DB 쓰기 없음)

기준: 2026/27 시즌 13라운드, 기준일 2026-12-05, 이 브랜치 `prisma/dev.db` (선수 114명, 지난 시즌 기록 462행). 스크립트는 저장소 밖(임시 폴더)에서 돌렸고 커밋하지 않았다.

두 가지로 돌렸다.
- **지금 화면과 같은 입력**: 지난 시즌·계약기간 없이.
- **연결 후 입력**: `PlayerSeasonHistory` → `pastSeasons`, `Player.contractUntil` → `contractEnd` (DB 에 계약·이적료는 아직 0건이라 실제로는 지난 시즌만 차이).

| 항목 | 지금 화면 입력 | 지난 시즌 연결 후 |
|---|---|---|
| 이번 시즌 FPL 기록 있음 | 114 / 114 | 114 / 114 |
| 추정가치 나옴 | 71 | 78 |
| 추정 안 함: 0분 | 24 | 24 (지난 시즌 있음 18 + 없음 6) |
| 추정 안 함: 1분~204분 + 반영할 지난 시즌 없음 | 19 | 12 |
| 1분~204분인데 지난 시즌만으로 추정 | 0 | 7 |
| 지난 시즌 반영된 선수 | 0 | 59 |
| 범위 폭 분포 | ±35% 53명, ±50% 18명 | ±30% 40명, ±35% 32명, ±50% 6명 |

**이상값 점검 결과: 0건.** 다음을 모든 결과에 대해 확인했다.
- 범위 뒤집힘(하한 > 가운데 > 상한) 없음, 하한 0 이하 없음, 숫자 아닌 값(NaN·Infinity) 없음
- 0분인데 추정한 선수 없음 (24명 모두 `available: false`)
- 이번 시즌 점수도 지난 시즌도 없이 추정한 선수 없음
- 지난 시즌 비중: 평가 기준 이상이면 80% 이하, 평가 보류면 100%
- 범위 폭 최대(±50%) 초과 없음
- 화면 글자(범위·계수 라벨·근거)에 "NaN"·"undefined"·"null" 없음

0분 선수 (A1 적용 대상):
- 지난 시즌 기록 있음 → "…지난 시즌 기록만으로는 추정하지 않는다." 18명: illan-meslier, jamie-gittens, shim-mheuka, giorgi-mamardashvili, freddie-woodman, vitezslav-jaros, conor-bradley, wataru-endo, james-mcconnell, hugo-ekitike, jayden-danns, karl-darlow, tom-heaton, harry-amass, manuel-ugarte, jack-fletcher, bendito-mantato, tyler-fletcher
- 지난 시즌 기록 없음 6명: teddy-sharman-lowe, aaron-anselmino, olutayo-subuloye, harvey-davies, wellity-lucky-omoruyi, giovanni-leoni

평가 보류인데 지난 시즌만으로 추정되는 7명 (연결 후, 추정치·시안): piero-hincapie 202분 €14.5M–€30M, cristhian-mosquera 168분 €14M–€29.5M, martin-zubimendi 100분 €13M–€26.5M, william-saliba 90분 €12M–€24.5M, mason-mount 196분 €20M–€42M, matthijs-de-ligt 170분 €13M–€26.5M, benjamin-sesko 76분 €32M–€66.5M.

참고 (버그 아님, 공식대로):
- 부상으로 이번 시즌을 거의 못 뛴 주전은 출전 계수(×0.5 근처)가 크게 깎는다 (예: saliba 90분 → 가운데 €18M). 공개 문서 2-4 "출전 계수는 이번 시즌 기록만"대로다. 공식 승인 때 사용자가 볼 만한 지점.
- 지난 시즌 연결로 가운데 값이 가장 크게 바뀌는 선수: 오름 viktor-gyokeres +€21.5M(€20M → €41.5M), danny-welbeck +€8.5M / 내림 alexis-mac-allister·dominik-szoboszlai −€10.5M.

## 3. 확인

| 검사 | 결과 |
|---|---|
| `npm run lint` | 통과 |
| `npm run typecheck` | 통과 |
| `npm test` | 35개 파일 · 536개 통과 |
| e2e | 실행 안 함 (화면 코드 변경 없음, 공개 문서 장 제목 구조 그대로) |

## 4. 커밋

- `4e0ec51` 분석: 이번 시즌 0분 선수 추정가치 미산출 사유 정리·경계 테스트 (사용자 결정 A1)
- (이 문서·질문 커밋)

## 5. 남은 것

- frontend: `pastSeasons` 연결 (`valuation-dev.md` 4장), 0분 사유 문구 그대로 표시.
- 질문 `docs/phase4a-analysis-questions.md` (계약 만료 연도만 발표된 경우, 계약기간 연결).
