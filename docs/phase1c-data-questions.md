# Phase 1c data — 메인에게 질문

> data 에이전트 → 메인. 사용자 확인이 필요한 것과 다른 에이전트에게 전할 것을 나눠 적는다.

## 사용자 확인이 필요한 것

1. **현재 감독 표기의 신뢰도**
   구단 페이지의 "현재 감독"은 위키데이터 P286(종료일 없는 진술)에서 온다. 커뮤니티 편집이라 감독 교체 직후 며칠은 틀릴 수 있다(주 1회 갱신).
   - 제안: 화면에 "위키데이터 기준 · 확인일 YYYY-MM-DD" 를 작게 붙이고, `content/events` 에 구단 공식 발표로 감독 교체(manager_change)가 들어오면 그 내용을 우선 표시한다.
   - 결정 필요: 이 방식으로 갈지, 감독도 `content/` 수동 입력만 쓸지.

2. **경기 후 갱신 호출 수**
   스쿼드 전원(약 110명)으로 늘어 경기 하나가 끝나면 두 팀 스쿼드의 element-summary 를 다시 받는다(빅4 경기 1개당 약 25~30회, 빅4 맞대결이면 약 55회, 1.5초 간격). FPL 은 공식 개방 API 가 아니라 "요청 최소화" 원칙이 있다.
   - 대안: event live(라운드당 1회)로 실제 출전한 선수만 골라 element-summary 를 부른다(호출 수가 출전 선수 수로 줄어듦).
   - 결정 필요: 지금 방식 유지 / 대안으로 바꾸기.

## 다른 에이전트에게 전할 것

- **frontend·design (구단 페이지)**
  - 구단 정보: `ClubProfile`(clubId 1:1). 창단은 `foundedPrecision` 9(연)이면 "1886년"처럼만 표시. 값마다 출처 QID(`wikidataQid`, `stadiumQid`, `headCoachQid`)가 있어 `https://www.wikidata.org/wiki/<QID>` 로 링크할 수 있다. `checkedAt` = 확인일.
  - 스쿼드: `Player.currentClubId` + `isSquadMember(Player.fplStatus)`(`lib/league/squad.ts`). 팀을 떠난 선수(u·n)는 DB 에 남아 있으니 반드시 거른다.
  - 순위표: `computeStandings(clubs, matches)`(`lib/league/standings.ts`). 입력은 Club `{id, name}` 20개 + Match 행 그대로. 완전 동률은 같은 `rank` + `tiedWith`.
  - 경기별 기록: `PlayerMatchStat.wasHome·clubId·opponentClubId`(FPL 행만).
  - 계약 만료일: `Player.contractUntil` + `contractUntilPrecision`(9 = 연도만 발표 → "2028년까지"), `contractSourceUrl/Name`. 아직 실제 입력 없음 → "정보 없음".
  - 커리어 사건: `CareerEvent`(선수 사건 playerId, 구단 사건 clubId). 감독 교체는 그 구단 선수 모두의 타임라인 마커로 쓸 수 있다. 아직 실제 입력 없음.
- **analysis**
  - 지난 시즌: `PlayerSeasonHistory`(선수·시즌별 프리미어리그 합계). xG 등은 2022/23 전 시즌이 null(0 아님) → 0 으로 다루지 말 것. 수비 기여 2024/25 값은 FPL 이 소급 제공한 값.
  - 계약기간: `Player.contractUntil`(정밀도 9 면 연도만 확실). 남은 계약기간 입력에 쓸 수 있다.
  - 출전 0분 선수가 시드에 들어왔다(백분위 비교군·표본 부족 처리 확인 필요).
