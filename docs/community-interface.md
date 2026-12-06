# 게시판·운영자 서버 인터페이스 (Phase 9, data → frontend)

> 이 문서는 frontend 가 게시판·운영자 화면을 만들 때 기준으로 삼는 **서버 쪽 약속**이다.
> 서버 코드는 `lib/community/*` (data 담당). 화면·서버 액션 파일(`app/**/actions.ts`)은 frontend 가 만들고, 그 안에서 아래 함수만 부른다.
> 화면 시안·규칙: `docs/design/variants/board-admin.md`, `board/*.html`, `admin/a-*.html`, `admin/login.html`(2단계 칸은 빼고 비밀번호만 — 2026-12-05 사용자 결정).

## 0. 큰 원칙

1. **DB 는 서버에서만.** 클라이언트 컴포넌트는 `lib/community/*` 를 import 하지 않는다. 예외: 순수 함수 파일 `lib/community/rules.ts`(글자 수·규칙 미리 알림), `lib/community/render.ts`(본문 안전 그리기), `lib/community/labels.ts`(화면 문구)는 클라이언트에서도 써도 된다(DB·node 전용 모듈 없음).
2. **모든 함수는 첫 인자로 `db`(= `prisma`)를 받는다.** 서버 액션에서는 `import { prisma } from "@/lib/db/client"` 를 넘긴다. 테스트는 임시 DB 를 넘긴다.
3. **결과는 항상 `Result<T>`.** 던지지 않는다(프로그래밍 오류 제외).
   ```ts
   type Result<T> = { ok: true; data: T } | { ok: false; code: CommunityErrorCode; message: string; fieldErrors?: Record<string, string> };
   ```
   `message` 는 그대로 화면에 보여 줄 수 있는 한국어 문장이다. `code` 로 분기한다.
4. **본문은 HTML 로 그리지 않는다.** `dangerouslySetInnerHTML` 금지. 본문은 `toTextSegments(body)` 결과(글자·링크 조각)를 React 텍스트·`<a>` 로만 그린다(5장).
5. **시각은 서버가 정한다.** 함수마다 `now?: Date` 를 받을 수 있지만 서버 액션에서는 넘기지 않는다(기본 `new Date()`). 테스트 전용.
6. **"오늘"은 한국 시간(KST) 기준.**
7. 회원에게는 **닉네임만** 보인다. 메일 주소는 어떤 화면 함수도 돌려주지 않는다(운영자 화면 포함 — 운영자에게도 가린 값 `e•••@example.com`).

## 1. 모델 (prisma/schema.prisma)

| 모델 | 뜻 | 핵심 칸 |
|---|---|---|
| `User` | 회원 | `email`(소문자, 유일, 화면에 안 나감), `passwordHash`(argon2id), `nickname`(유일, 2~12자), `ageConfirmedAt`(만 14세 이상 확인 시각), `termsAgreedAt`·`privacyAgreedAt`·`termsVersion`, `status`(`active`·`suspended`; `withdrawn` 은 쓰지 않음 — 탈퇴는 행을 지운다), `suspendedUntil`, `nicknameChangedAt`(보충: 마지막 닉네임 변경), `createdAt` |
| `UserAccount` | 소셜 로그인 연결 **자리** (카카오·네이버·구글) | `provider`, `providerAccountId`, `userId`. 지금은 비어 있다(7장) |
| `UserSession` | 회원 세션 | `tokenHash`(SHA-256, 원문 토큰은 쿠키에만), `userId`, `expiresAt`, `lastSeenAt` |
| `Post` | 글 | `kind`(`board` = A 태그 토론판, `note` = C 분석 노트), `category`(board 만: `discussion` 토론·`question` 질문·`column` 칼럼, note 는 null), `title`, `body`, `status`(`public` 공개·`hidden` 가림·`deleted` 지움), `hiddenReason`, `label`(`opinion` 의견·`analysis` 분석 — 근거 카드가 1개 이상이면 분석), `isNotice`(공지 고정), `authorId`(운영자 글·탈퇴 회원 글은 null), `byAdmin`(보충: 운영자 공지 글이면 true — 탈퇴로 비워진 글과 구분), `acceptedCommentId`(질문 답변 채택) |
| `PostTag` | 선수·구단 태그 (글당 최대 5개, 빅6 1군·빅6 구단만) | `postId`, `playerId` 또는 `clubId` (둘 중 하나) |
| `Comment` | 댓글·답글 (답글은 한 단계만) | `postId`, `parentId`(답글이면 댓글 id), `authorId`, `body`, `status`, `hiddenReason` |
| `EvidenceCard` | 근거 카드 = **터치라인 DB 수치 스냅숏** | `postId` 또는 `commentId`, `playerId`, `metricKey`, `label`, `value`, `display`, `percentile`, `poolMean`·`poolMeanDisplay`, `poolDescription`, `poolSize`, `minutes`, `lowSample`, `ratingWithheld`, `season`, `asOf`(기준일). **사용자는 `playerId`·`metricKey` 만 고르고 숫자는 서버가 채운다** |
| `EvidenceJudgment` | 근거 판정 (C) | `postId`, `userId`, `verdict`(`sufficient` 충분·`insufficient` 부족). 글당 1인 1판정(바꿀 수 있음) |
| `Like` | 공감 | `targetType`(`post`·`comment`·`rating`), `targetId`, `userId`. 대상당 1인 1번 |
| `MatchRating` | 경기 후 평점 (B) | `matchId`·`playerId`·`userId` **유일**(탈퇴하면 `userId` null, 평점은 남음), `score`(1~10), `comment`(한 줄 평 60자, 선택), `commentStatus`(`public`·`hidden`), `commentHiddenReason` |
| `Report` | 신고 | `targetType`(`post`·`comment`·`rating`), `targetId`, `reporterId`(신고자가 탈퇴하면 null, 신고는 남음), `reason`(6가지, 2장), `detail`(기타일 때 200자), `status`(`open`·`resolved`). 같은 사람이 같은 대상에 1번 |
| `AuditLog` | 처리 기록 (누가·언제·왜) | `actorType`(`admin`·`system`·`member`), `actorName`, `action`, `targetType`, `targetId`, `reason`, `createdAt`. 자동 가림·운영자 처리·운영자 로그인/로그아웃/잠금 모두 |
| `AuthAttempt` | 로그인 시도 (잠금 계산용) | `scope`(`admin`·`member`), `keyHash`(HMAC, 메일 원문 없음), `ipHash`, `success`, `createdAt` |
| `AdminSession` | 운영자 세션 | `tokenHash`, `createdAt`, `lastSeenAt`, `expiresAt` |
| `ContactMessage` (기존, Phase 7) | 문의 | **상태 2개 → 4개로 넓힘**: `received` 새 문의 · `reviewing` 확인 중 · `replied` 답장함 · `done` 종결(답장 메일 지움). 칸 추가: `adminNote`(운영자끼리 메모, 1,000자) |

**보충(엠블럼·사진 내림 표시)**: `Club.crestTakenDownAt`·`crestTakedownReason`·`crestTakedownBy`, `Photo.takenDownAt`·`takedownReason`·`takedownBy`. 값이 있으면 화면에서 엠블럼 → 색상 칩, 사진 → 이니셜 아바타 (3-9절).

운영자 계정 표는 따로 없다. 운영자는 1명이고 비밀번호 해시는 환경 변수(`ADMIN_PASSWORD_HASH`), 이름은 `ADMIN_NAME`(기본 "운영자"). 처리 기록의 `actorName` 에 이 이름이 남는다.

## 2. 화면 문구·상수 (`lib/community/labels.ts`, `lib/community/config.ts`)

- `REPORT_REASONS`: `rumor` 루머·확인 안 된 이적설 / `abuse` 선수·사람 비하 / `privacy` 사생활 침해 / `spam` 광고·배팅·도배 / `personal_info` 개인정보 노출(접수 즉시 임시 가림) / `other` 기타(직접 적기). 각각 `{ value, label, desc }` — 시안 문구 그대로.
- `BOARD_CATEGORIES`: `discussion` 토론 · `question` 질문 · `column` 칼럼. 이적설 분류는 없다.
- `POST_LABELS`: `opinion` 의견 · `analysis` 분석.
- `HIDDEN_REASON_LABELS`: `transfer_rumor_unverified` "공식 발표 링크 없는 이적설 — 운영자 확인 중" · `reports_threshold` "신고가 쌓여 가려짐 — 운영자 확인 중" · `personal_info_report` "개인정보 노출 신고로 임시 가림" · `admin` "운영자가 가림"(+ 처리 사유).
- `CONTACT_STATUS_LABELS`: 새 문의 · 확인 중 · 답장함 · 종결.
- 길이 (`COMMUNITY_LIMITS`): 제목 2~80자, 게시판 본문 5,000자, 분석 노트 본문 10,000자, 댓글 1,000자, 한 줄 평 60자, 태그 5개, 근거 카드 글당 10개·댓글당 3개, 닉네임 2~12자, 비밀번호 10~128자, 신고 기타 사유 200자, 운영자 처리 사유 2~300자.

## 3. 함수 목록

표기: `fn(db, 입력) → Result<출력>`. `viewer` 는 `getCurrentMember()` 결과(로그인 안 했으면 `null`).

### 3-1. 회원 (`lib/community/auth.ts`, 쿠키는 `lib/community/session.ts`)

| 함수 | 입력 | 출력 | 비고 |
|---|---|---|---|
| `signUp(db, input, ctx)` | `{ email, password, nickname, ageOver14: true, agreeTerms: true, agreePrivacy: true }`, `ctx = { ipHash }` | `{ userId, sessionToken, expiresAt }` | 만 14세 확인·약관·개인정보 동의 셋 다 `true` 여야 함. 동의 시각·약관 버전(`TERMS_VERSION`) 기록. 성공하면 바로 로그인 |
| `signIn(db, { email, password }, ctx)` | | `{ userId, sessionToken, expiresAt }` | 같은 메일 15분에 5번 틀리면 15분 잠금(`LOCKED`). 메일이 없을 때도 같은 오류 문장(`INVALID_CREDENTIALS`) |
| `signOut(db, sessionToken)` | | `void` | 세션 행 삭제 |
| `getMemberBySessionToken(db, token)` | | `Viewer \| null` | 만료면 null. 7일 남으면 자동 연장(최대 30일) |
| `Viewer` | | `{ id, nickname, status, suspendedUntil, canWrite }` | `canWrite = active && (정지 아님)` |
| `getMyAccount(db, viewer, now?)` (보충) | | `{ nickname, joinedAt, nicknameChangedAt, nextNicknameChangeAt, status, suspendedUntil }` | `/me` 용. `nextNicknameChangeAt` 이 null 이면 지금 바꿀 수 있음. 메일은 주지 않는다 |
| `changeNickname(db, viewer, { nickname }, { now? })` (보충) | | `{ nickname, nextNicknameChangeAt }` | 가입 때와 같은 닉네임 규칙(`VALIDATION`), **30일에 1번**(`NICKNAME_COOLDOWN`, 가입 뒤 첫 변경은 바로), 중복(`DUPLICATE_NICKNAME`), 지금과 같은 이름(`VALIDATION`), 정지 중(`SUSPENDED`). 바꾼 시각 기록 + 처리 기록(이전·새 닉네임은 남기지 않음) |
| `withdraw(db, viewer, { password }, ctx)` (보충) | `ctx = { ipHash }` | `{ withdrawn: true }` | **비밀번호 다시 확인**(틀리면 `INVALID_CREDENTIALS`, 로그인과 같은 15분 5회 잠금 `LOCKED`). 성공하면 회원 행을 지운다: 메일·비밀번호 해시·닉네임·동의 기록·세션·공감·근거 판정·로그인 시도 기록 즉시 삭제. 쓴 글·댓글·평점·신고는 남고 글쓴이는 "탈퇴 회원"(`author: { withdrawn: true }`, 평점 한 줄 평은 `nickname: null`). 같은 메일·닉네임으로 다시 가입 가능. 정지 중이어도 탈퇴 가능. **서버 액션은 성공 뒤 `clearMemberSessionCookie()`** |

서버 액션에서 쿠키 다루기 (`lib/community/session.ts`, `next/headers` 사용, 서버 전용):
- `getCurrentMember(): Promise<Viewer | null>` — 쿠키 `tl_session` 읽어 확인.
- `setMemberSessionCookie(token, expiresAt)` / `clearMemberSessionCookie()` — `httpOnly`, `secure`(배포), `sameSite: "lax"`, `path: "/"`.
- `getRequestIpHash()` — 문의와 같은 HMAC IP 해시(`lib/contact/store.ts` 재사용).

### 3-2. 글·댓글 (A·C) (`lib/community/posts.ts`)

| 함수 | 입력 | 출력 |
|---|---|---|
| `createPost(db, viewer, input)` | `{ kind: "board" \| "note", category?, title, body, tags: TagRef[], evidence?: EvidencePick[], officialLinks?: string[], agreeRules: true }` | `{ postId, status, hiddenReason, warnings: ModerationWarning[], maskedPersonalInfo: boolean }` |
| `updatePost(db, viewer, postId, input)` | 같은 모양(글쓴이만). 규칙 엔진 다시 적용 | 같은 출력 |
| `previewModeration(input)` (순수, `rules.ts`) | `{ title, body, officialLinks? }` | `{ blocked, warnings, masked }` — 글쓰기 화면이 "올리기 전에 확인" 칸을 미리 그릴 때 |
| `listPosts(db, query)` | `{ kind?, category?, label?: "analysis" \| "opinion", mine?: boolean, clubId?, playerId?, sort: "latest" \| "comments" \| "likes" \| "evidence", page, pageSize ≤ 50, viewerId? }` | `{ items: PostListItem[], total, notices: PostListItem[] }`. 보충: `label` = 분석 노트 "분석만 보기". `mine: true` = 내가 쓴 글(`viewerId` 필요, 없으면 빈 목록; 내 가려진 글도 제목이 보임; 공지 안 붙음; `kind` 를 빼면 두 형식 모두) |
| `getPost(db, postId, viewer)` | | `PostView` (지운 글은 `NOT_FOUND`, 가린 글은 제목·본문 대신 `hidden: { reasonLabel }`; 글쓴이 본인에게는 사유와 원문) |
| `listPlayerFanPosts(db, playerId, limit=5)` | | `PostListItem[]` — 선수 페이지 아래 "팬 토론" 칸(공개 글만) |
| `listTagOptions(db)` | | `{ clubs: {id, nameKo, shortName}[], players: {id, nameKo, nameEn, slug, clubId}[] }` — 빅6 구단·1군만 |
| `addComment(db, viewer, { postId, parentId?, body, evidence? })` | | `{ commentId, status, hiddenReason, warnings, maskedPersonalInfo }` |
| `updateComment(db, viewer, commentId, { body })` | 글쓴이만 | 같은 출력 |
| `listComments(db, postId, { sort: "latest" \| "likes", viewerId? })` | | `CommentView[]` (답글은 `replies` 안) |
| `toggleLike(db, viewer, { targetType, targetId })` | | `{ liked, count }` |
| `acceptAnswer(db, viewer, { postId, commentId })` | 질문 글쓴이만 | `void` |
| `judgeEvidence(db, viewer, { postId, verdict })` | note 만, 자기 글 제외 | `{ sufficient, insufficient, ratio }` |

`TagRef = { type: "player", playerId } | { type: "club", clubId }`.
`PostListItem = { id, kind, category, label, title, isNotice, status, hiddenReasonLabel?, author: { nickname } | { admin: true }, createdAt, commentCount, likeCount, tags: TagView[], evidenceCount, judgment? }`.
`PostView = PostListItem & { body?, bodySegments?: TextSegment[], evidence: EvidenceCardView[], officialLinks: string[], acceptedCommentId, viewer: { liked, judged?, isAuthor } , hidden?: { reasonLabel } }`.

**지우기는 운영자만.** 글쓴이는 고치기만 한다(자기 글 지우기는 나중 결정 — 보고서 참고).

### 3-3. 근거 카드 (C, A 글쓰기의 선택 기능) (`lib/community/evidence.ts`)

| 함수 | 입력 | 출력 |
|---|---|---|
| `listEvidenceOptions(db, playerId)` | | `EvidenceOption[]` — 그 선수의 지표별 지금 수치(`metricKey, label, display, percentile, lowSample`) |
| `buildEvidenceSnapshot(db, { playerId, metricKey })` | | `EvidenceSnapshot` (저장 전 미리 보기) |
| `getCurrentEvidence(db, cardId)` | | 지금 수치(“지금 수치 보기”) |

- `EvidencePick = { playerId: number; metricKey: MetricKey }` — **이 두 칸 말고는 받지 않는다**(zod `strict`). 숫자 칸을 보내면 `VALIDATION` 오류.
- 저장 때 서버가 FPL 시즌 합계(FplSeasonStat) + 분석 모듈 `computePercentiles` 로 다시 계산해 그 순간 수치로 고정한다.
- 표본 부족(`lowSample`)·평가 보류(`ratingWithheld`) 선수는 카드에 그대로 표시값이 붙는다. 화면은 "표본 부족" 배지를 단다.
- 근거 카드가 1개 이상이면 글 `label = "analysis"`, 0개면 `"opinion"`.
- 공식 출처 링크(`officialLinks`, 최대 3개)는 구단·리그·대회 공식 도메인만 받는다(`OFFICIAL_DOMAINS`).

### 3-4. 경기 후 평점 (B) (`lib/community/ratings.ts`)

| 함수 | 입력 | 출력 |
|---|---|---|
| `ratingWindow(match, now)` (순수) | `{ date(킥오프), finished }` | `{ state: "before" \| "open" \| "closed", endsAt, opensAt, closesAt }` |
| `listRatingMatches(db, { gameweek?, now })` | | 라운드별 빅6 경기 `{ matchId, gameweek, home, away, score, window }[]` |
| `getMatchRatingBoard(db, matchId, { viewerId?, now })` | | `{ match, window, sides: [{ club, players: RatingPlayerRow[] }], myRatings }` |
| `submitRatings(db, viewer, { matchId, ratings: { playerId, score, comment? }[] })` | 한 번에 여러 선수 | `{ saved: number, hiddenComments: number }` |
| `listRatingComments(db, { matchId, playerId, sort: "likes" \| "latest", page, viewerId? })` | | `{ items: RatingCommentView[], total }` |

- **열림·닫힘:** 경기 종료 시각 = 킥오프 + `MATCH_LENGTH_MIN`(120분, 추가시간 포함 넉넉히). 종료 30분 뒤 열리고 종료 72시간 뒤 닫힌다. `finished = false` 면 항상 닫힘(경기 중엔 안 받음).
- **1인 1표:** (경기, 선수, 회원) 유일. 닫히기 전까지 다시 내면 고쳐진다(새 표가 아님).
- **10분 미만 출전 선수 제외:** 그 경기 `PlayerMatchStat.minutes ≥ 10` 인 선수만. 기록이 아직 없으면(경기 후 2~4시간 갱신 전) 선수 목록이 비고 `board.statsPending = true` — 화면은 "기록 확정 전" 안내.
- `RatingPlayerRow = { playerId, nameKo, position, minutes, xgi(이 경기 xG+xA, 없으면 null), fanAverage(소수 1자리, 0명이면 null), count, distribution: number[10], topComment?: RatingCommentView }`.
- 한 줄 평에 규칙 위반이 있으면 **평점은 남고 한 줄 평만 가린다.**
- 팬 평점은 분석 수치와 섞지 않는다(선수 분석 함수는 이 표를 읽지 않는다).

### 3-5. 신고 (`lib/community/reports.ts`)

| 함수 | 입력 | 출력 |
|---|---|---|
| `submitReport(db, viewer, { targetType, targetId, reason, detail? })` | | `{ reportId, autoHidden: boolean }` |

- 같은 사람이 같은 대상 2번 → `ALREADY_REPORTED`. 자기 글 신고 → `FORBIDDEN`. 하루 20건 넘으면 `RATE_LIMITED`.
- **열린 신고 3건(서로 다른 사람)이면 자동 가림**, **개인정보 노출 신고는 1건이면 즉시 가림.** 자동 가림은 `AuditLog`(`actorType: "system"`)에 남는다.
- 신고한 사람은 글쓴이·다른 회원에게 보이지 않는다(어떤 화면 함수도 신고자 닉네임을 돌려주지 않는다).

### 3-6. 운영자 로그인 (`lib/community/adminAuth.ts`, 쿠키는 `session.ts`)

| 함수 | 입력 | 출력 |
|---|---|---|
| `adminSignIn(db, { password }, ctx)` | `ctx = { ipHash }` | `{ sessionToken, expiresAt }` |
| `getAdminBySessionToken(db, token, now?)` | | `AdminViewer \| null` (`{ name, sessionId, loggedInAt }`) — 30분 아무 일 없으면 만료·기록 |
| `adminSignOut(db, token)` | | `void` |
| `getCurrentAdmin()` (`session.ts`) | | `AdminViewer \| null` — 운영자 화면 서버 컴포넌트·액션 맨 앞에서 부르고 null 이면 로그인 화면으로 |

- **비밀번호만**(2단계 없음, 사용자 결정). 해시는 `ADMIN_PASSWORD_HASH` 환경 변수(만들기: `npm run admin:hash`). 없으면 운영자 로그인 자체가 꺼진다(`ADMIN_DISABLED`).
- **5번 연달아 틀리면 15분 잠금**(`LOCKED`, 운영자 전체 기준 — 주소를 바꿔 가며 맞히는 것을 막으려고 IP 별이 아니라 계정 기준). 잠긴 동안에는 맞는 비밀번호도 거절.
- **30분 쉬면 로그아웃**(마지막 활동 기준), 로그인 최대 12시간.
- 로그인 성공·실패·잠금·로그아웃·시간 초과 모두 `AuditLog`.
- 쿠키 `tl_admin`: `httpOnly`, `secure`, `sameSite: "strict"`, `path: "/"`. 운영자 화면은 `noindex`(frontend).

### 3-7. 운영자 처리 (`lib/community/admin.ts`) — 모두 첫 인자 다음에 `admin: AdminViewer` 필요, 없으면 `ADMIN_REQUIRED`

| 함수 | 입력 | 출력 |
|---|---|---|
| `listOpenReports(db, admin, { page })` | | 대상별로 묶은 `{ target: { type, id, excerpt, board, status }, reasons: {reason, count}[], total, firstReportedAt, author: { nickname, joinedAt, priorHidden, priorWarnings } }[]` (오래된 순) |
| `resolveReports(db, admin, { targetType, targetId, decision, reason })` | `decision`: `keep` 그대로 두기(가림 풀기) · `keep_hidden` 가림 유지 · `delete` 지우기 · `delete_suspend` 지우고 7일 글쓰기 정지 | `void`. **`reason` 필수** |
| `setPostsStatus(db, admin, { postIds, status: "public" \| "hidden", reason })` | 여러 개 골라 가리기·되살리기 | `{ changed }` |
| `setNotice(db, admin, { postId, pinned, reason })` | 공지 고정·풀기 | `void` |
| `createNoticePost(db, admin, { kind, title, body })` | 운영자 공지 글 | `{ postId }` |
| `listAdminPosts(db, admin, { q?, status?, kind?, page })` | 게시글 관리 | `{ items: AdminPostRow[], total }` |
| `listAuditLog(db, admin, { page, targetType?, targetId? })` | 처리 기록 | `AuditLogRow[]` |
| `listContacts(db, admin, { status?, kind?, page })` | 문의 함 | `{ items: AdminContactRow[], counts: Record<ContactStatus, number>, total }` — 목록에는 메일 유무(`hasReplyEmail`)만, 상세(`getContact`)에는 `maskedEmail` 만 |
| `getContact(db, admin, id)` | | `AdminContactView` (열람 기록 남김) |
| `updateContact(db, admin, { id, status?, adminNote? })` | `done` 으로 바꾸면 답장 메일 지움 | `void` |

### 3-9. 엠블럼·선수 사진 먼저 내리기 (보충, `lib/community/takedown.ts`) — 운영자 세션 필수

배포 뒤에는 서버가 저장소 파일을 못 바꾸므로 **DB 에 내림 표시**만 한다. 수집 스크립트(주간 사진 갱신·`photos:improve`·`crests:*`)는 이 표시를 지우거나 덮어쓰지 않는다. 되돌리기는 운영자만, 모두 처리 기록(`crest_takedown`·`crest_restore`·`photo_takedown`·`photo_restore`)을 남긴다.

| 함수 | 입력 | 출력 |
|---|---|---|
| `takeDownCrest(db, admin, { clubSlug, reason })` | `clubSlug` = 빅6 주소(`arsenal`) 또는 약칭(`ARS`·`NEW`, 빅6 밖 구단도) | `{ shortName, alreadyTakenDown }`. 사유 필수(`VALIDATION`), 없는 구단 `NOT_FOUND` |
| `restoreCrest(db, admin, { clubSlug, reason })` | | `{ shortName }`. 내리지 않은 엠블럼이면 `VALIDATION` |
| `takeDownPhoto(db, admin, { playerSlug, reason })` | 선수 주소(slug) | `{ slug, fileName, alreadyTakenDown }`. 사진 없는 선수·없는 선수 `NOT_FOUND` |
| `restorePhoto(db, admin, { playerSlug, reason })` | | `{ slug }` |
| `listTakedowns(db, admin)` | | `{ crests: { clubId, shortName, nameKo, takenDownAt, reason, by }[], photos: { playerId, slug, name, fileName, takenDownAt, reason, by }[] }` — 되돌리기 목록 |

화면 반영:
- **사진: 화면이 할 일 없음.** `lib/db/queries/players.ts`(`listPlayers`·`getPlayerDetailRecord`)·`clubs.ts`(`getClubPageRecord`)가 내린 사진을 `photo: null` 로 돌려준다 → 지금 화면이 그대로 이니셜 아바타를 그린다.
- **엠블럼: 화면이 할 일 하나.** 엠블럼은 컴포넌트(`ClubMark`·`ClubHeader`)가 저장소 기록을 바로 읽는 `crestPath(약칭)` 을 부르므로 조회 함수로는 바꿀 수 없다. `crestPath(약칭, 내린약칭목록)` 두 번째 인자를 받게 해 두었으니, 컴포넌트가 `await listTakenDownCrestShortNames()`(`lib/db/queries/clubs.ts`, 캐시 태그 `clubs`·`crests`) 결과를 넘기면 색상 칩이 나온다(`ClubMark` 를 async 서버 컴포넌트로 바꾸거나 위에서 넘김). 그 전까지 DB 내림은 엠블럼 화면에 안 보이므로 터미널 `npm run crests:takedown` 을 같이 쓴다.
- 서버 액션은 성공 뒤 `revalidateTag("players")`(사진)·`revalidateTag("clubs")`(엠블럼)를 부른다. 화면 조회가 `'use cache'`(hours)라서 부르지 않으면 몇 시간 늦게 바뀐다.
- 파일 자체(`public/crests/ARS.svg`, 커먼즈 사진 주소)는 그대로 남는다. 엠블럼 파일까지 지우려면 다음 배포 전에 터미널 `npm run crests:takedown -- ARS "사유"` 후 커밋.

터미널: `npm run photos:takedown -- <선수 slug> "사유"` · `-- --restore <slug> "사유"` · `-- --list` (처리자 이름 "터미널(ADMIN_NAME)").

### 3-8. 운영자 대시보드 (`lib/community/dashboard.ts`)

`getAdminDashboard(db, admin, now?) → AdminDashboard`

```ts
{
  contacts: { newCount, reviewingCount, oldestNewAt: Date | null, latest: AdminContactRow[] /* 새 문의 최대 5 */ },
  reports: { openTargets, autoHidden, latest: OpenReportRow[] /* 최대 5 */ },
  today: { posts, comments, ratings, yesterday: { posts, comments, ratings } },   // KST
  dataUpdates: { source, lastCallAt, lastStatus, ok, failures24h, lastFailure?: { endpoint, status, at } }[], // SourceLog
  dataFailures24h: number,
  apiBudget: { limit: 100, stopAt: 90, days: { day: "YYYY-MM-DD", count }[] /* 7일, UTC 날짜(예산과 같은 기준) */ },
  issues: { total, ongoing, closed },   // DB Issue (content/issues 에서 시드)
}
```
- 데이터 갱신 실패 = SourceLog `status` 0(네트워크 오류) 또는 400 이상, 최근 24시간.
- "지금 다시 실행" 버튼은 이번 단계에서 만들지 않는다(서버에서 수집 스크립트를 돌리는 일이라 배포 구조를 정한 뒤 — 보고서 참고).

## 4. 오류 코드 (`CommunityErrorCode`)

| 코드 | 뜻 | 화면 처리 |
|---|---|---|
| `UNAUTHENTICATED` | 로그인 필요 | 로그인 화면으로 |
| `FORBIDDEN` | 권한 없음(남의 글 고치기, 자기 글 신고·판정 등) | 문장 표시 |
| `SUSPENDED` | 글쓰기 정지 중 (`message` 에 풀리는 날짜) | 문장 표시 |
| `VALIDATION` | 입력 오류 (`fieldErrors` 칸별) | 칸 옆에 표시 |
| `CONSENT_REQUIRED` | 만 14세·약관·개인정보 동의 빠짐 | 해당 체크 칸 |
| `DUPLICATE_EMAIL` / `DUPLICATE_NICKNAME` | 이미 쓰는 메일·닉네임 | 칸 옆 |
| `NICKNAME_COOLDOWN` (보충) | 닉네임을 바꾼 지 30일이 안 됨 (문장에 다시 바꿀 수 있는 시각) | 칸 옆 |
| `INVALID_CREDENTIALS` | 메일 또는 비밀번호 틀림 | 문장 |
| `LOCKED` | 잠김 (`message` 에 남은 분) | 문장 |
| `ADMIN_DISABLED` | 운영자 비밀번호 설정 없음 | 문장 |
| `ADMIN_REQUIRED` | 운영자 세션 없음·만료 | 운영자 로그인으로 |
| `RATE_LIMITED` | 너무 자주 (글·댓글·신고) | 문장 |
| `SIMILAR_CONTENT` | 10분 안에 비슷한 글 3개를 이미 올림 | 문장 |
| `BETTING_LINK` | 배팅 사이트 주소 | 문장 (저장 안 됨) |
| `TAG_LIMIT` / `TAG_INVALID` | 태그 5개 초과 / 빅6 아닌 대상 | 칸 옆 |
| `EVIDENCE_INVALID` | 근거 카드 선수·지표가 DB 에 없음, 개수 초과 | 칸 옆 |
| `RATING_CLOSED` | 평점 시간이 아님 (`message` 에 열리는/닫힌 시각) | 문장 |
| `PLAYER_NOT_ELIGIBLE` | 10분 미만 출전·그 경기에 없는 선수 | 칸 옆 |
| `ALREADY_REPORTED` | 이미 신고함 | 문장 |
| `NOT_FOUND` | 없거나 지운 대상 | 404 화면 |

## 5. 규칙 엔진 (`lib/community/moderation.ts`, 순수 함수) — 글·댓글·한 줄 평에 공통

`moderateText({ title?, body, officialLinks? }, kind: "post" | "comment" | "rating") → ModerationResult`

```ts
{
  blocked: null | { code: "BETTING_LINK"; message },   // 저장하지 않음
  text: { title?, body },                              // 개인정보 가린 결과 (저장은 이 값)
  maskedPersonalInfo: boolean,
  warnings: { kind: "transfer_rumor" | "personal_info_masked"; message; words?: string[] }[],
  hold: null | "transfer_rumor_unverified",            // 올리되 운영자 확인 전까지 가림
}
```

1. **이적설 낱말**(`임박`·`합의`·`메디컬`·`here we go` 등, `TRANSFER_RUMOR_WORDS`)이 있으면 경고. 공식 도메인 링크(`OFFICIAL_DOMAINS`)가 본문이나 `officialLinks` 에 없으면 **올리되 가림**(`hidden` + `transfer_rumor_unverified`) — 운영자가 풀어 준다. 한 줄 평은 이적설이면 한 줄 평만 가림.
2. **배팅 사이트 주소**: 주소(도메인)에 배팅 낱말(`bet`·`casino`·`toto`·`토토`·`카지노` 등)이 있거나, 도박 낱말과 주소가 함께 있으면 **저장 거절**(`BETTING_LINK`).
3. **전화번호·메일 모양**은 저장 전에 `●●●` 로 바꾼다(휴대폰·일반 전화·+82·메일). 바뀌면 `maskedPersonalInfo: true` + 경고.
4. **10분에 비슷한 글 3개 제한**: 같은 회원이 10분 안에 올린 글(댓글은 댓글끼리) 중 비슷한 것(공백·기호 뺀 두 글자 묶음 겹침 0.8 이상)이 이미 3개면 `SIMILAR_CONTENT`. 이 검사는 DB 가 필요해서 `posts.ts` 가 한다.
5. **신고 자동 가림**: 3장 3-5.
6. 자동 검사는 **가림까지만**. 지우기(`deleted`)는 운영자 함수만 한다.

### 본문 안전하게 그리기 (`lib/community/render.ts`, 순수)

- `toTextSegments(text) → ({ type: "text"; text } | { type: "link"; href; text } | { type: "break" })[]`
  - `http://`·`https://` 주소만 링크로 만든다. `javascript:`·`data:` 등은 글자 그대로.
  - 화면은 링크를 `<a href={href} rel="nofollow ugc noopener noreferrer" target="_blank">` 로 그린다(`LINK_REL` 상수).
- `maskEmail("you@example.com") → "y•••@example.com"` (운영자 화면용).

## 6. 권한 규칙 (한눈에)

| 행동 | 손님 | 회원(정지 아님) | 정지 회원 | 글쓴이 | 운영자 |
|---|---|---|---|---|---|
| 목록·글·댓글·평점 보기 | ○ | ○ | ○ | ○ | ○(가린 것·지운 것까지) |
| 글·댓글 쓰기, 평점, 공감, 근거 판정 | × | ○ | × | | (운영자는 공지 글만) |
| 신고 | × | ○(자기 것 제외) | ○ | × | |
| 자기 글·댓글 고치기 | | | × | ○(가려진 글도 고칠 수 있고 다시 검사) | |
| 닉네임 바꾸기(30일 1번) · 탈퇴(비밀번호 확인) | × | ○ · ○ | × · ○ | | |
| 엠블럼·사진 먼저 내리기·되돌리기 | × | × | × | × | ○ (사유 필수, 기록) |
| 가리기·되살리기·지우기·정지·공지 | × | × | × | × | ○ (사유 필수, 기록) |
| 답변 채택 | | | | ○(질문 글쓴이) | |
| 운영자 화면·대시보드·문의 함 | × | × | × | × | ○ |

- 가려진 글: 목록에는 "가려진 글 · 사유"만, 본문은 글쓴이 본인과 운영자만 본다.
- 지운 글: 운영자 화면에서만 보인다(분쟁 대비 보관. 완전 삭제 기간은 아직 안 정함).

## 7. 소셜 로그인 자리

- `lib/community/social.ts` `enabledSocialProviders(): ("kakao" | "naver" | "google")[]` — 환경 변수 `KAKAO_CLIENT_ID`+`KAKAO_CLIENT_SECRET` 같은 짝이 **둘 다 있을 때만** 목록에 나온다. 지금은 빈 목록 → 화면은 소셜 버튼을 그리지 않는다.
- 실제 연결(OAuth 흐름)은 사용자가 개발자 등록을 한 뒤 만든다. DB 자리는 `UserAccount`. 방식 선택 이유는 `docs/decisions.md`.

## 8. frontend 가 만들 서버 액션 (예시 이름 → 부를 함수)

| 서버 액션 | 부를 함수 |
|---|---|
| `signUpAction` | `signUp` → `setMemberSessionCookie` |
| `signInAction` / `signOutAction` | `signIn` / `signOut` + 쿠키 |
| `createPostAction` / `updatePostAction` | `getCurrentMember` → `createPost` / `updatePost` |
| `addCommentAction` / `updateCommentAction` | `addComment` / `updateComment` |
| `toggleLikeAction`, `acceptAnswerAction`, `judgeEvidenceAction` | 같은 이름 함수 |
| `submitRatingsAction` | `submitRatings` |
| `submitReportAction` | `submitReport` |
| `adminSignInAction` / `adminSignOutAction` | `adminSignIn` / `adminSignOut` + 쿠키 |
| `resolveReportsAction`, `setPostsStatusAction`, `setNoticeAction`, `createNoticePostAction`, `updateContactAction` | `getCurrentAdmin` → 같은 이름 함수 |
| `changeNicknameAction` / `withdrawAction` (보충) | `getCurrentMember` → `changeNickname` / `withdraw`(+ `getRequestIpHash`, 성공하면 `clearMemberSessionCookie`) |
| `takeDownCrestAction` · `restoreCrestAction` · `takeDownPhotoAction` · `restorePhotoAction` (보충) | `getCurrentAdmin` → 같은 이름 함수 → `revalidateTag("clubs")` / `revalidateTag("players")` |

서버 액션은 성공 뒤 `revalidatePath` 로 해당 목록·글 화면을 새로 고친다(frontend 판단). 폼에는 문의 양식과 같은 함정 칸·3초 검사를 붙여도 된다(선택).
