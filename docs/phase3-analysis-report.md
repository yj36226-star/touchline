# Phase 3 analysis 완료 보고

작성: analysis 에이전트 · 2026-12-05 · 브랜치 `phase-3/analysis` (main 병합 안 함)

## 된 것

- **분석 모듈** `lib/analysis/` (DB·API 의존 없는 순수 함수, 진입점 `index.ts`의 `analyzePlayer`)
  - `config.ts`: 최소 출전시간(치른 라운드 × 90 × 35%, 하한 270분 → 13R 현재 410분), 비교군 최소 10명, 백분위 구간, 포지션별 카드·레이더·폼 지표, 추정가치 상수, `VALUATION_STATUS = "draft"`
  - `types.ts` / `metrics.ts`: 입력 타입(FplSeasonStat·PlayerMatchStat 모양), 지표 14개 정의(90분당 환산 + 선방률), 표기·조사 도우미
  - `percentiles.ts`: 같은 포지션 + 최소 출전 비교군(본인 제외), 중간 순위 백분위, 비교군 평균선
  - `insights.ts`: 규칙 기반 해석 `{ 문장, 근거[], 확신도 }` — 카드 해석, 결정력(득점 − xG), 창출(도움 − xA), 헤더 한 줄 요약. 표본 부족이면 확신도 low + 단정 표현 제거
  - `radar.ts`: 포지션 맞춤 레이더(선수 vs 비교군 평균, 접근성 라벨, 강점·약점 요약)
  - `scoutingReport.ts`: 강점 ≤3 / 약점 ≤2(기준 미달이면 억지로 안 채움) / 총평 / "이 판단의 근거"
  - `form.ts`: 최근 5경기 vs 시즌, 사건 전후 비교, 경기별 한 줄 코멘트(사실 요약만)
  - `valueMetrics.ts`: €1M당 공격포인트, 이적료 대비 추정가치(추정치 라벨), 가성비 랭킹
  - `valuation.ts`: 추정가치 v0 — 범위 + "추정치" + "시안", 계수·누락 입력 공개
  - `adapters.ts`: Prisma 행 → 분석 입력, 추정치 → `Valuation` 저장 입력(`calcVersion: "v0-draft"`)
  - `glossary.ts`: 지표 사전 zod 스키마
- **지표 사전 콘텐츠** `content/glossary/terms.json`: 22개 용어(xG, xA, xGI, 90분당, 백분위, 비교군, 표본 부족, 확신도, 수비 기여, 선방률, 전진 패스(데이터 미제공 표시), 추정가치 등). 모든 지표의 `glossarySlug`가 사전에 있는지 테스트로 감시
- **문서**: `docs/valuation.md`(공식 초안 + 시드 20명 계산 예시 + 한계), `docs/analysis-criteria.md`(기준값과 이유), `docs/analysis-interface.md`(frontend 연결용 export·모양), `docs/phase3-analysis-questions.md`
- **테스트**: Vitest 11파일 153개 통과 (분석 10파일: 경계값·표본 부족·데이터 누락·비교군 부족 포함, 픽스처만 사용). `npm run lint` · `npm run typecheck` · `npm test` 모두 통과
- **실데이터 눈 확인**: `prisma/dev.db` 시드 20명을 읽기 전용으로 돌려 문장·조사·수치를 점검(선방 수 → 선방률 교체, 헤더와 리포트 일관성 등 수정). seed·외부 API 호출 없음
- 새 의존성 없음

## 남은 것

- 추정가치 공식 **사용자 승인** (Q1). 승인 전까지 시안 상태 유지
- 계약 만료일·사건(감독 교체·부상) 데이터 — data 작업 필요 (Q2, Q3)
- 환율 기준 결정 (Q4)
- 커리어 타임라인용 시점별 추정가치(갱신 때마다 estimate 누적) — data 스크립트에서 `estimateToValuationInput` 사용 (Q7)
- 화면 연결은 frontend 담당: `/app/glossary` 페이지, 선수 상세 섹션, 리그 전체 데이터 로딩 방식(Q6)

## 메인에게 질문

`docs/phase3-analysis-questions.md` 참고. 요약:

1. **[사용자] 추정가치 v0 공식 승인** — 구조·기본값·나이 표, 이번 시즌 성과만 쓰는 점, 승인 전 화면 노출 여부
2. [data] 계약 만료일 입력 방식
3. [data] 감독 교체·부상 사건 데이터 출처
4. [사용자/메인] 파운드 → 유로 환율: 고정 근사치 유지 vs 공개 데이터로 정기 갱신
5. [확인] 최소 출전시간을 시즌 비례(현재 410분)로 둔 것
6. [frontend/data] 리그 전체 FplSeasonStat 로딩·사전 계산 방식
7. [참고] 추정가치 그래프는 이번 시즌부터 누적하는 방식 제안
8. [참고] 전진 패스는 데이터 미제공 표시
