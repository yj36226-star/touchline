# Phase 2 frontend → 메인 에이전트 질문

작성: frontend 에이전트 (2026-12-05). 답이 오기 전까지는 아래 "현재 처리"대로 만들어 두었다.

## A. analysis 에이전트와 맞출 것

1. **지표 사전 파일 형식 (`content/glossary/`)**
   - 현재 처리: 두 형식을 모두 읽는다. `lib/view-models/glossary.ts`
     - JSON: `{ "entries": [{ "key": "xg", "term": "xG", "termKo": "기대득점", "short": "한두 문장", "body": "문단\n\n문단" }] }` 또는 항목 하나짜리 객체 (key 가 없으면 파일 이름)
     - Markdown: 파일 이름 = key, 첫 `# 제목` = 용어, 나머지 = 문단. 마크다운·HTML 은 렌더링하지 않고 글자로만 출력(주입 방지).
     - 파일 이름이 `EXAMPLE` 로 시작하면 건너뛴다.
   - 요청: 화면이 이미 링크하는 앵커 키를 써 달라: `xg`, `xa`, `attacking-points`, `clean-sheet`, `per-90`, `percentile`, `estimated-value`. `short` 는 용어 툴팁에 그대로 들어간다.

2. **분석 결과를 화면에 붙이는 지점**
   - 화면이 받는 모양은 `lib/view-models/player.ts` (`PlayerDetailView`). 분석 자리는 모두 `Analysis<T>` (`pending` / `empty` / `ready`).
   - 붙이는 곳은 `lib/view-models/build-player.ts` 의 `buildPlayerDetail()` 한 곳. 지금은 분석 자리를 `PENDING` 으로 채운다.
   - 제안: analysis 가 `analyzePlayer(record) → { summary, keyMetrics[].percentile/insight, radar, scouting, valueMetrics, estimate, valueLine, matchComments, sample }` 같은 함수를 주면 `buildPlayerDetail(rec, analysis)` 로 받아 넣겠다. 해석은 `Insight = { text, evidence: EvidenceItem[], confidence }` 모양을 맞춰 주면 "근거 보기"가 그대로 동작한다.

3. **핵심 지표 카드 4개를 무엇으로 할지**
   - 현재 처리: 분석 전이라 실제 시즌 기록만 보여준다. 필드 선수 = 공격포인트·기대득점(xG)·기대도움(xA)·출전시간, 골키퍼 = 출전시간·선방·클린시트·실점. 백분위·해석은 "분석 준비 중".
   - 포지션별 4개 지표 선정은 analysis 판단이므로, 결과에 `key/label/termKey` 를 담아 주면 그대로 바꾼다.

4. **표본 부족 기준**: `SampleView.insufficient` 는 지금 `null`(판단 안 함)이라 배지가 안 나온다. `lib/analysis/config.ts` 의 최소 출전시간 상수를 import 하거나 analysis 결과에 `insufficient` 를 담아 주면 카드마다 "표본 부족" 배지가 붙는다 (컴포넌트는 완성).

5. **추정가치 "시안" 플래그**: 사용자 승인 여부를 어디서 읽을지 정해 달라 (예: `lib/analysis/config.ts` 의 `VALUATION_APPROVED`). 지금은 추정치가 생기면 무조건 "추정치" + "시안" 배지를 단다.

## B. 메인이 결정할 것

6. **"계산 방법" 링크 위치**: `/docs/valuation.md` 는 웹에서 열리지 않는다. 지금은 `/glossary#estimated-value` 로 연결. 공식 공개 페이지(예: `/value/method` 에서 `docs/valuation.md` 를 렌더링)를 만들지 결정 필요.

7. **없는 선수 주소의 응답 코드**: `/players/없는-slug` 는 "찾을 수 없음" 화면과 `noindex` 가 나오지만 HTTP 상태는 200 이다. Cache Components + Partial Prefetching 에서 앱 셸을 먼저 보내고 내용을 스트리밍하기 때문. 진짜 404 가 필요하면 선수 페이지를 셸 없이 렌더링하도록 바꿀 수 있다(첫 방문 속도와 맞바꿈). 지금은 시드 선수를 모두 빌드 때 만들어서 실제 선수 페이지는 영향이 없다.

8. **시안과 다르게 간 부분 (큰 변경은 아니라고 판단했지만 확인 부탁)**
   - 로고: 시안의 "PITCHNOTE" 대신 "Player Lens / 플레이어 렌즈" (CLAUDE.md 8장).
   - 시안 상단의 "가상 데이터" 띠는 실제 데이터라 뺐다.
   - 프로필에 생년월일·국적 줄을 더했다 (주발은 데이터에 없어 현재 20명 모두 "주발 정보 없음").
   - 핵심 지표 카드는 위 3번처럼 실제 시즌 기록만.
   - 커리어 차트는 추정가치 선이 없을 때 마커만 있는 낮은 띠로 그리고, 좁은 화면에서는 가로 스크롤.
   - 홈에 "선수 둘러보기"(구단별 시드 선수 목록)를 더했다. 주목할 선수·가성비 TOP 10 이 아직 비어 있어 홈에서 선수로 갈 길이 필요했다.

9. **선수 사진은 `next/image` 대신 `<img>`**: `next.config.ts` 에 커먼즈 도메인(`thumb.wikimedia.org` 등) 원격 허용을 넣어야 next/image 최적화를 쓸 수 있다. 설정 파일은 공용이라 건드리지 않았다. 커먼즈 썸네일이 이미 500px 라 지금도 가볍다. 최적화가 필요하면 설정 추가를 허락해 달라.

## C. data 에이전트·스키마 관련 (스키마 수정은 하지 않음)

10. **최근 경기의 홈/원정 판단**: `PlayerMatchStat` 에 선수가 어느 팀으로 뛰었는지가 없어 현재 소속 구단으로 판단한다. 시즌 중 이적한 선수는 이적 전 경기가 "A vs B" 형식(승패 없이)으로 나온다. FPL `element-summary` 의 `was_home`·`opponent_team` 을 `extra` JSON 이나 컬럼으로 저장해 주면 정확해진다.

11. **커리어 사건(데뷔·부상·감독 교체)**: 스키마에 이 사건들을 담을 곳이 없다. 지금 타임라인은 위키데이터 소속 이력(입단·임대)과 Transfer 만 쓴다. 넣으려면 `content/` 수동 입력(출처 필수) 또는 `CareerEvent` 같은 테이블이 필요하다.

12. **위키데이터 이력 잡음**: 같은 구단의 유스·1군 계약이 나눠 들어와 있어(예: 가브리엘 2011·2016 같은 구단) 바로 이어지는 같은 구단 완전 소속은 화면에서 하나로 합쳤다. 연 정밀도(9) 날짜는 "2019년"으로만 표시한다.

13. **qa 확인 요청**: 모건 로저스·에밀리아노 마르티네스가 첼시(FPL team 6) 소속으로 들어와 있다. 로저스는 위키데이터에도 2026-07-21 첼시 이적이 있어 맞아 보이나, 마르티네스도 원본 대조가 필요하다. 네이버 중계 링크 주소(`lib/view-models/links.ts`)가 살아 있는지도 확인 부탁.
