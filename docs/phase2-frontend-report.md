# Phase 2 frontend 완료 보고

브랜치: `phase-2/frontend` (worktree `player-lens-worktrees/frontend`). main 병합은 하지 않았다.
작성: frontend 에이전트, 2026-12-05.

## 된 것

- **공통 레이아웃**: 상단 내비(선수·선수 비교·이슈 아카이브·가성비 랭킹·지표 사전, 현재 위치 `aria-current`), 선수 검색(`/players?q=`, JS 없이도 동작), 본문 건너뛰기 링크, 푸터 데이터 출처 전체 표기. 광고 영역 없음.
- **선수 상세 `/players/[slug]`**: CLAUDE.md 8장 10개 섹션. 시드 20명 전원을 빌드 때 정적 생성(`generateStaticParams`), 데이터는 `lib/db/queries`(읽기 전용, `'use cache'` + `cacheTag('players')`)와 `lib/view-models` 변환만 쓴다. 외부 API 호출 없음.
  1. 프로필: 커먼즈 사진 + 촬영자·라이선스·원본 링크 캡션 / 없으면 이니셜 아바타(콜 파머 1명). 구단은 색상 칩 + 이름.
  2. 가치 3단: 이적료(날짜·출처 링크, 없으면 "정보 없음") / 추정가치("추정치" 배지 항상, 승인 전 "시안" 배지, 계산 방법 링크) / 언론 보도(출처·날짜, 없으면 "정보 없음").
  3. 핵심 지표 4개: 실제 FPL 시즌 기록. 백분위 막대(`role=meter`)·해석·표본 부족 배지 컴포넌트는 완성, 분석 연결 전이라 "분석 준비 중".
  4. 커리어 타임라인: 위키데이터 소속 이력 + Transfer 사건 마커(SVG, `role=img` 라벨 + 같은 번호의 목록). 추정가치 선 자리 준비.
  5. 레이더(SVG + 스크린리더용 표), 6. 스카우팅 리포트(강점 3·약점 2·총평, "이 판단의 근거" 펼치기), 7. 가성비: 컴포넌트 완성, 분석 준비 중 상태로 렌더링.
  8. 이슈 아카이브(상태 배지·날짜·요약·출처), 9. 최근 5경기 표(가로 스크롤, 승/무/패, 출전·골·도움·xG), 10. 푸터 출처.
- **"근거 보기"**: `<details>` 로 키보드·스크린리더 동작. **용어 툴팁**: hover·focus 로 뜨고 누르면 `/glossary#키` 이동.
- **홈 `/`**: 검색, 이번 주 주목할 선수·가성비 TOP 10(분석 준비 중), 오늘 경기(DB `Match` 만, 한국 날짜 기준, 없으면 "오늘 경기 정보 없음" + 네이버 스포츠 링크), 선수 둘러보기.
- **기타 페이지**: `/players`(검색·구단별 목록), `/issues`(DB 이슈 전체, 지금 0건 → "등록된 이슈 없음"), `/glossary`(`content/glossary/` 렌더링 틀, 비어 있으면 준비 중 + 용어 이름표), `/compare`·`/value`(준비 중 틀), 404.
- **PWA**: `manifest.webmanifest` + 192·512 아이콘(빌드 때 생성), `themeColor`.
- **view model**: `lib/view-models/` 에 화면 데이터 모양(`PlayerDetailView`, 분석 자리 `Analysis<T>`)과 변환 함수. analysis 결과는 `buildPlayerDetail()` 한 곳에만 붙이면 된다.
- **가상 데이터**: `lib/view-models/__fixtures__/` 테스트 픽스처에만. 실제 라우트는 DB 실제 값만 쓰고, 해석·백분위·추정치는 만들지 않았다.

### 확인 결과

| 명령 | 결과 |
|---|---|
| `npm run lint` | 통과 (경고 0) |
| `npm run typecheck` | 통과 |
| `npm test` | 7개 파일 40개 통과 (view model·포맷·검색·지표 사전 해석·컴포넌트 렌더) |
| `npm run build` | 통과. 선수 20명 정적 생성 |
| `npm run test:e2e` | 18개 통과 (데스크톱 + 모바일 390px). 선수 전원 상세 스모크, 사진 캡션·이니셜, 404, 검색, 키보드 툴팁, 메뉴, 네이버 링크 |
| Lighthouse 접근성 (프로덕션 빌드, 기본 모바일 측정) | `/`, `/players/martin-odegaard`, `/players/cole-palmer`, `/players?q=palmer`, `/glossary`, `/issues`, `/compare`, `/value` 모두 100 |

## 남은 것

- analysis 결과 연결: 한 줄 요약, 백분위, 해석, 표본 부족 판단, 레이더, 스카우팅 리포트, 가성비, 추정가치·가치 선, 경기별 코멘트 (`buildPlayerDetail` 에 입력 추가).
- 지표 사전 내용(`content/glossary/`, analysis 작성) 들어오면 형식 확인.
- 홈 "이번 주 주목할 선수"·"가성비 TOP 10", `/value` 랭킹, `/compare` 비교 화면 본체 (분석 결과 필요).
- 커리어 사건 중 데뷔·부상·감독 교체 (데이터 원천 필요, 질문 11).
- 서비스 워커(오프라인)는 넣지 않았다. manifest 만으로 설치 가능 조건 일부만 충족한다. 필요하면 다음 단계에서.

## 메인에게 질문

자세한 내용은 `docs/phase2-frontend-questions.md`.

1. 추정가치 "계산 방법" 공개 페이지를 만들지 (`docs/valuation.md` 렌더링) — 지금은 지표 사전 앵커로 연결.
2. 없는 선수 주소가 200 + 찾을 수 없음 화면(noindex)인 것을 그대로 둘지, 진짜 404 로 바꿀지.
3. 시안과 다른 부분(로고 이름, 생년월일·국적 줄, 핵심 지표를 실제 기록으로, 홈 "선수 둘러보기" 추가) 괜찮은지.
4. 선수 사진 `next/image` 최적화를 위해 `next.config.ts` 원격 이미지 허용을 추가할지.
5. analysis 와 맞출 것: 지표 사전 형식·앵커 키, 분석 결과 입력 모양, 표본 부족 기준 상수, 추정가치 승인 플래그.
6. data 에 요청: 경기별 홈/원정(`was_home`) 저장, 커리어 사건 저장 방법. qa 에 요청: 마르티네스 소속, 네이버 링크 확인.
