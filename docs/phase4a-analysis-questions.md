# Phase 4a analysis → 메인 에이전트 질문

작성: analysis 에이전트 (2026-12-05). 답이 오기 전까지는 "현재 처리"대로 둔다.

## A. 입력 모양

1. **`pastSeasons` 입력 모양 변경 없음.** `PlayerSeasonHistory` 행을 필드 이름 그대로 넘기면 된다 (`valuation-dev.md` 4장). 미집계 지표는 null 그대로, `pastLeague` 는 넘기지 않는다. 질문 아님, 확인용.

## B. 계약기간 (frontend·data, 필요하면 사용자)

2. **계약기간 연결**: data 가 `Player.contractUntil` 을 만들었지만 화면 쪽 `analyzeRecord` 는 아직 `contractEnd: null` 을 넘긴다. 지금 DB 에 계약 0건이라 결과 차이는 없다. `pastSeasons` 연결 때 함께 넘기면 된다 (`contractEnd: player.contractUntil?.toISOString() ?? null`).
3. **연도만 발표된 계약 (`contractUntilPrecision = 9`, 예 "2028")**: data 는 `"2028"` 을 **2028-01-01** + 정밀도 9 로 저장한다 (`scripts/lib/importContent.ts`). 그대로 넘기면 남은 기간이 실제(보통 시즌 끝 6월 30일)보다 약 반년 짧게 계산돼 계약 계수가 한 단계 낮아질 수 있다 (예: 기준일 2027-03-01, "2030" 계약 → 6월 30일이면 잔여 3.3년 ×1.00, 1월 1일이면 2.8년 ×0.90).
   - 현재 처리: 분석은 받은 날짜를 그대로 쓴다.
   - 제안: 연도만 있으면 분석에서 **그해 6월 30일(시즌 끝)** 로 계산하고, 계수 라벨에 "연도만 발표"라고 적는다. 날짜를 새로 지어내는 셈이라 사용자 확인이 필요하면 공식 승인 때 함께 묻는다. 대안은 연도만 있으면 계약 정보 없음과 같이 처리(보정 없음 + 범위 확대).
   - 이걸 하려면 입력에 정밀도가 필요하다: `contractEnd` 옆에 `contractEndPrecision?: 9 | 11` 을 추가하는 모양 (선택 필드라 기존 호출은 그대로 동작).
