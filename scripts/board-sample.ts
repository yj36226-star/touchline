// 게시판 예시 글 넣기·지우기 (2026-12-06 사용자 요청: 화면을 채워 볼 예시 글).
//   npm run board:sample          예시 회원 12명 + 글·댓글·공감·근거 판정을 넣는다 (이미 있으면 지우고 다시)
//   npm run board:sample -- remove   예시로 넣은 것을 모두 지운다
//
// - 예시 회원은 메일이 sample-…@example.invalid 인 회원이다. 이것으로 골라 지운다.
// - 실제 사람이 쓴 글이 아니다. 공개 배포 전에 반드시 remove 로 지운다 (docs/decisions.md 2026-12-06).
// - 글은 실제 사건(부상·이적·징계 등)을 지어내지 않는다. 경기 보는 느낌·전술 의견·질문만 쓰고,
//   숫자가 필요한 곳은 근거 카드(서버가 터치라인 DB 에서 채움)로 붙인다.
// - 모든 글은 실제 서비스와 같은 함수(createPost·addComment·toggleLike·judgeEvidence)로 넣어 규칙 엔진을 그대로 거친다.
import "./lib/loadEnv";
import { prisma } from "../lib/db/client";
import {
  createPost,
  addComment,
  toggleLike,
  judgeEvidence,
} from "../lib/community/posts";
import { listEvidenceOptions } from "../lib/community/evidence";
import type { Viewer } from "../lib/community/auth";

const SAMPLE_DOMAIN = "@example.invalid";

const PEOPLE = [
  "북런던토박이",
  "안필드의밤",
  "블루스탬퍼드",
  "올드트래퍼드92",
  "하얀백합",
  "시티즌블루",
  "전술노트",
  "xG덕후",
  "새벽축구러",
  "주말직관러",
  "축알못입문",
  "골키퍼장갑",
] as const;
type Person = (typeof PEOPLE)[number];

const C = { ARS: 1, CHE: 6, LIV: 14, MCI: 15, MUN: 16, TOT: 19 } as const;
const P = {
  saka: 28,
  odegaard: 3,
  rice: 4,
  saliba: 38,
  raya: 2,
  gyokeres: 34,
  palmer: 7,
  caicedo: 45,
  enzo: 125,
  reece: 52,
  wirtz: 14,
  vvd: 12,
  macallister: 69,
  haaland: 118,
  foden: 131,
  bruno: 17,
  amad: 98,
  mainoo: 93,
  vdv: 147,
  solanke: 153,
  maddison: 159,
} as const;

type Tag =
  { type: "player"; playerId: number } | { type: "club"; clubId: number };
const pl = (playerId: number): Tag => ({ type: "player", playerId });
const cl = (clubId: number): Tag => ({ type: "club", clubId });

interface SamplePost {
  by: Person;
  kind: "board" | "note";
  category?: "discussion" | "question" | "column";
  title: string;
  body: string;
  tags: Tag[];
  /** 근거 카드를 붙일 선수 (지표는 그 선수의 첫 두 지표) */
  evidenceOf?: number[];
  hoursAgo: number;
  comments?: {
    by: Person;
    body: string;
    replies?: { by: Person; body: string }[];
  }[];
  likes?: Person[];
  judges?: { by: Person; verdict: "sufficient" | "insufficient" }[];
}

const POSTS: SamplePost[] = [
  {
    by: "북런던토박이",
    kind: "board",
    category: "discussion",
    title:
      "사카 오른쪽에서 안으로 접는 움직임, 요즘 더 날카로워진 것 같지 않나요",
    body: "직관 가서 보니까 터치라인에 붙어 있다가 풀백이 따라 나오면 바로 안쪽으로 파고드는 타이밍이 확실히 좋아졌어요.\n외데고르가 하프스페이스로 내려오면서 공간 만들어 주는 것도 크고요.\n다들 어떻게 보셨는지 궁금합니다.",
    tags: [pl(P.saka), pl(P.odegaard), cl(C.ARS)],
    hoursAgo: 5,
    comments: [
      {
        by: "전술노트",
        body: "외데고르가 내려올 때 라이스가 한 칸 올라가는 것까지 세트로 봐야 할 것 같아요. 그 순간 오른쪽 삼각형이 만들어집니다.",
        replies: [
          {
            by: "북런던토박이",
            body: "맞아요 그 장면 경기장에서 보면 진짜 예쁩니다",
          },
        ],
      },
      {
        by: "축알못입문",
        body: "하프스페이스가 정확히 어디를 말하는 건가요? 입문자라 궁금해요",
      },
      {
        by: "xG덕후",
        body: "선수 페이지 90분당 기대 도움 백분위 보면 느낌이 숫자로도 보입니다 ㅎㅎ",
      },
    ],
    likes: ["전술노트", "주말직관러", "xG덕후", "하얀백합"],
  },
  {
    by: "안필드의밤",
    kind: "board",
    category: "discussion",
    title: "비르츠는 아직 적응 중이라고 봐야 할까요, 아니면 역할 문제일까요",
    body: "볼 잡았을 때 클래스는 분명히 보이는데, 박스 근처에서 마무리까지 가는 장면이 생각보다 적어요.\n개인적으로는 너무 넓게 움직이게 하는 역할 문제 같습니다.\n맥 알리스터랑 위치가 겹치는 것도 좀 보이고요.",
    tags: [pl(P.wirtz), pl(P.macallister), cl(C.LIV)],
    hoursAgo: 11,
    comments: [
      {
        by: "새벽축구러",
        body: "새벽에 보면 전반엔 좋은데 후반 가면 사라지는 느낌이 있어요",
      },
      {
        by: "전술노트",
        body: "역할 문제 쪽에 한 표. 10번 자리에 고정해 두면 훨씬 위험할 것 같아요.",
      },
    ],
    likes: ["새벽축구러", "전술노트"],
  },
  {
    by: "블루스탬퍼드",
    kind: "board",
    category: "discussion",
    title: "파머 없을 때 공격 전개가 너무 단조로워지는 문제",
    body: "파머가 공을 잡으면 다들 그쪽만 쳐다보는 느낌이에요.\n엔소가 좀 더 앞에서 받아 주면 분산이 될 텐데 말이죠.\n다른 첼시 팬분들 생각은 어떠세요?",
    tags: [pl(P.palmer), pl(P.enzo), cl(C.CHE)],
    hoursAgo: 20,
    comments: [
      {
        by: "하얀백합",
        body: "토트넘 팬인데 남 얘기 같지가 않네요 ㅋㅋ 에이스 의존도 문제는 다 비슷한 듯",
      },
      { by: "블루스탬퍼드", body: "ㅋㅋ 그러게요 동병상련" },
      { by: "주말직관러", body: "카이세도가 전진 패스를 더 해 주면 좋겠어요" },
    ],
    likes: ["하얀백합", "주말직관러", "골키퍼장갑"],
  },
  {
    by: "올드트래퍼드92",
    kind: "board",
    category: "column",
    title: "[칼럼] 브루노에게 맡겨진 짐이 너무 많다",
    body: "주장, 세트피스 키커, 압박의 시작점, 그리고 마지막 패스까지.\n한 선수에게 너무 많은 역할이 몰려 있으면 그 선수가 흔들리는 날 팀 전체가 같이 흔들립니다.\n메이누가 중원에서 공을 운반하는 역할을 조금 더 가져가 주면 브루노가 박스 근처에서 힘을 아낄 수 있다고 봅니다.\n결국 숙제는 두 번째 창의성의 원천을 찾는 것이에요.",
    tags: [pl(P.bruno), pl(P.mainoo), cl(C.MUN)],
    hoursAgo: 30,
    comments: [
      { by: "전술노트", body: "두 번째 창의성의 원천, 딱 맞는 표현이네요." },
      {
        by: "새벽축구러",
        body: "아마드가 오른쪽에서 그 역할 일부를 할 수 있지 않을까요?",
        replies: [
          {
            by: "올드트래퍼드92",
            body: "저도 그 생각 했어요. 다만 아마드는 받는 위치가 너무 넓어서 중앙까지 오기 어렵더라고요",
          },
        ],
      },
    ],
    likes: ["전술노트", "새벽축구러", "주말직관러", "블루스탬퍼드", "xG덕후"],
  },
  {
    by: "시티즌블루",
    kind: "board",
    category: "discussion",
    title: "홀란한테 공이 가는 길이 줄어든 것 같아요",
    body: "홀란 자체는 여전히 무서운데 박스 안에서 공을 받는 횟수가 예전만 못한 느낌.\n포든이 더 안쪽에서 뛰면 좋겠다는 생각이 듭니다.",
    tags: [pl(P.haaland), pl(P.foden), cl(C.MCI)],
    hoursAgo: 36,
    comments: [
      {
        by: "xG덕후",
        body: "느낌 말고 숫자로 보고 싶으면 분석 노트에 근거 카드 붙여서 같이 봐요 ㅎㅎ",
      },
      { by: "시티즌블루", body: "좋아요 주말에 한번 정리해 볼게요" },
    ],
    likes: ["xG덕후"],
  },
  {
    by: "하얀백합",
    kind: "board",
    category: "discussion",
    title: "판 더 펜 뒷공간 커버 범위는 진짜 리그 최고 수준",
    body: "라인을 높게 올려도 판 더 펜이 있으면 불안하지가 않아요.\n솔란케가 앞에서 첫 압박 잘 걸어 주면 수비 전체가 편해지는 게 보이고요.",
    tags: [pl(P.vdv), pl(P.solanke), cl(C.TOT)],
    hoursAgo: 44,
    comments: [
      { by: "북런던토박이", body: "라이벌이지만 인정… 발 진짜 빠름" },
      {
        by: "골키퍼장갑",
        body: "골키퍼 입장에서 저런 센터백 있으면 너무 고마울 듯",
      },
    ],
    likes: ["북런던토박이", "골키퍼장갑", "시티즌블루"],
  },
  {
    by: "축알못입문",
    kind: "board",
    category: "question",
    title: "xG가 정확히 뭔가요? 높으면 무조건 좋은 건가요?",
    body: "축구 본 지 얼마 안 돼서요. 선수 페이지에 xG가 자꾸 나오는데 대충은 알겠는데 정확히는 모르겠어요.\n높으면 좋은 건지, 골이랑 차이가 크면 뭘 뜻하는 건지 궁금합니다.",
    tags: [],
    hoursAgo: 50,
    comments: [
      {
        by: "xG덕후",
        body: "슈팅 하나하나가 골이 될 확률을 더한 값이에요. 높다는 건 좋은 위치에서 많이 슛했다는 뜻이고, 실제 골이 xG보다 많으면 마무리가 좋았거나 운이 좋았던 거예요. 상단 지표사전에 쉽게 나와 있어요!",
      },
      {
        by: "전술노트",
        body: "덧붙이면 짧은 기간 차이는 운일 때가 많아서 한두 경기로 판단하면 안 됩니다.",
      },
      { by: "축알못입문", body: "와 감사합니다 지표사전 가서 읽어 볼게요" },
    ],
    likes: ["새벽축구러", "축알못입문"],
  },
  {
    by: "골키퍼장갑",
    kind: "board",
    category: "discussion",
    title: "라야 발밑, 빌드업에서 사실상 필드 플레이어",
    body: "아스널이 뒤에서부터 차분하게 풀어 나올 수 있는 데 라야 발밑 비중이 꽤 크다고 봐요.\n압박 받을 때도 침착하게 반대편으로 넘기는 게 인상적입니다.",
    tags: [pl(P.raya), pl(P.saliba), cl(C.ARS)],
    hoursAgo: 58,
    comments: [
      { by: "북런던토박이", body: "살리바랑 주고받는 거 보면 마음이 편해요" },
    ],
    likes: ["북런던토박이", "전술노트"],
  },
  {
    by: "주말직관러",
    kind: "board",
    category: "discussion",
    title: "직관 가면 TV랑 완전히 다르게 보이는 것",
    body: "TV로 볼 땐 공만 따라가는데 경기장에서 보면 공 없는 선수들 움직임이 다 보여요.\n특히 수비 라인 간격 맞추는 거, 풀백 올라갈 때 미드필더 한 명이 내려와서 메우는 거.\n다들 직관 가서 처음 놀랐던 거 뭐 있으세요?",
    tags: [],
    hoursAgo: 66,
    comments: [
      { by: "하얀백합", body: "골키퍼가 생각보다 엄청 말을 많이 해요 ㅋㅋ" },
      {
        by: "골키퍼장갑",
        body: "맞아요 골키퍼는 계속 소리 질러서 라인 맞춥니다",
      },
      { by: "안필드의밤", body: "응원가 들으면서 보면 그냥 소름" },
    ],
    likes: ["하얀백합", "골키퍼장갑", "안필드의밤", "북런던토박이"],
  },
  {
    by: "새벽축구러",
    kind: "board",
    category: "question",
    title: "선수비교에서 포지션 다르면 왜 비교가 안 되나요?",
    body: "공격수랑 미드필더 비교해 보고 싶었는데 포지션이 달라서 안 된다고 나오네요. 이유가 있나요?",
    tags: [],
    hoursAgo: 72,
    comments: [
      {
        by: "전술노트",
        body: "포지션마다 보는 지표가 달라서 그런 것 같아요. 미드필더한테 슈팅 수로 공격수랑 비교하면 불공평하니까요.",
      },
      { by: "새벽축구러", body: "아 그렇네요 이해했습니다" },
    ],
    likes: ["축알못입문"],
  },
  {
    by: "블루스탬퍼드",
    kind: "board",
    category: "discussion",
    title: "리스 제임스 오른쪽 크로스는 여전히 리그에서 손꼽힌다고 봅니다",
    body: "몸 상태만 받쳐 주면 오른쪽에서 올라오는 크로스 질이 정말 다르죠.\n파머랑 같은 쪽에 서면 상대 왼쪽 수비가 둘 중 누굴 막아야 할지 헷갈려 하는 게 보여요.",
    tags: [pl(P.reece), pl(P.palmer), cl(C.CHE)],
    hoursAgo: 80,
    comments: [{ by: "시티즌블루", body: "킥 하나는 진짜 인정" }],
    likes: ["시티즌블루", "주말직관러"],
  },
  {
    by: "안필드의밤",
    kind: "board",
    category: "discussion",
    title: "판 데이크가 뒤에 있으면 라인 전체가 차분해짐",
    body: "직접 수비하는 장면보다 말로 정리해 주는 게 더 커 보여요.\n젊은 수비수들이 판 데이크 옆에서 배우는 게 많을 듯.",
    tags: [pl(P.vvd), cl(C.LIV)],
    hoursAgo: 90,
    comments: [
      {
        by: "골키퍼장갑",
        body: "리더 있는 수비진이랑 없는 수비진은 경기 막판에 차이가 확 나죠",
      },
    ],
    likes: ["골키퍼장갑", "하얀백합"],
  },
  {
    by: "올드트래퍼드92",
    kind: "board",
    category: "question",
    title: "메이누 같은 유형은 어떤 지표로 봐야 잘 보이나요?",
    body: "골이나 도움으로는 안 보이는 선수 같아서요. 공 운반이나 전진 패스 같은 건 어디서 볼 수 있나요?",
    tags: [pl(P.mainoo), cl(C.MUN)],
    hoursAgo: 100,
    comments: [
      {
        by: "xG덕후",
        body: "선수 페이지 레이더에 미드필더용 지표가 나와요. 전진 관련 지표는 아직 데이터가 제한적이라 해석은 조심해야 하고요.",
      },
      { by: "올드트래퍼드92", body: "감사합니다 레이더 보러 가 볼게요" },
    ],
  },
  {
    by: "하얀백합",
    kind: "board",
    category: "column",
    title: "[칼럼] 매디슨 같은 10번이 지금 축구에서 살아남는 법",
    body: "예전 10번은 공격 때만 빛나면 됐지만 지금은 압박의 첫 줄에 서야 합니다.\n매디슨이 잘 되는 날은 공 없을 때 먼저 뛰는 날이었어요.\n창의성은 그대로 두고 활동량을 더하는 것, 그게 현대 10번의 숙제라고 생각합니다.",
    tags: [pl(P.maddison), cl(C.TOT)],
    hoursAgo: 110,
    comments: [
      { by: "전술노트", body: "공 없을 때 먼저 뛰는 날, 공감합니다." },
      {
        by: "블루스탬퍼드",
        body: "글 잘 읽었어요. 다른 구단 10번들도 이렇게 정리해 주시면 좋겠네요",
      },
    ],
    likes: ["전술노트", "블루스탬퍼드", "북런던토박이"],
  },
  {
    by: "시티즌블루",
    kind: "board",
    category: "discussion",
    title: "포든은 중앙이 맞다 vs 왼쪽이 맞다",
    body: "저는 중앙파입니다. 좁은 공간에서 돌아서는 능력이 왼쪽에 있으면 반쯤 묻히는 느낌이에요.\n여러분은 어느 쪽인가요?",
    tags: [pl(P.foden), cl(C.MCI)],
    hoursAgo: 120,
    comments: [
      {
        by: "새벽축구러",
        body: "왼쪽에서 안으로 들어오는 포든도 좋아요. 결국 자유롭게 두는 게 답 같음",
      },
      { by: "축알못입문", body: "중앙이요! 공 잡고 도는 거 너무 멋있어요" },
      { by: "시티즌블루", body: "1:1이네요 ㅋㅋ" },
    ],
    likes: ["새벽축구러", "축알못입문"],
  },
  {
    by: "북런던토박이",
    kind: "board",
    category: "discussion",
    title: "요케레스 등지는 플레이가 생각보다 팀에 잘 맞는 듯",
    body: "뒤로 공 받아 놓고 2선한테 내주는 플레이가 생각보다 매끄러워요.\n사카·외데고르가 앞으로 뛰어들 시간을 벌어 주는 느낌.",
    tags: [pl(P.gyokeres), pl(P.saka), cl(C.ARS)],
    hoursAgo: 130,
    comments: [
      { by: "골키퍼장갑", body: "몸싸움에서 잘 안 밀리는 게 커 보여요" },
    ],
    likes: ["골키퍼장갑"],
  },
  {
    by: "새벽축구러",
    kind: "board",
    category: "discussion",
    title: "새벽 경기 보는 분들 다들 다음 날 어떻게 버티세요",
    body: "주말 새벽 경기 보고 나면 일요일이 그냥 사라집니다 ㅋㅋ\n꿀팁 있으면 공유 부탁드려요.",
    tags: [],
    hoursAgo: 140,
    comments: [
      {
        by: "주말직관러",
        body: "전반 끝나고 잠깐 눈 붙이기… 근데 그러다 후반 놓침",
      },
      { by: "안필드의밤", body: "커피 두 잔이요" },
      { by: "축알못입문", body: "저는 하이라이트로 타협합니다 ㅠ" },
    ],
    likes: ["주말직관러", "안필드의밤", "축알못입문", "올드트래퍼드92"],
  },
  // ── 분석 노트 (근거 카드: 숫자는 서버가 터치라인 DB 에서 채운다) ──
  {
    by: "xG덕후",
    kind: "note",
    title: "사카는 만들어 내는 선수인가, 마무리하는 선수인가",
    body: "근거 카드 두 장을 같이 보면 사카의 성격이 보입니다.\n기대 도움 쪽 백분위가 같은 포지션에서 어디쯤인지, 그리고 득점 관련 지표가 어디쯤인지 비교해 보세요.\n제 결론은 '둘 다 하지만 만드는 쪽이 조금 더 강하다'입니다. 다만 출전시간이 쌓일수록 바뀔 수 있어요.",
    tags: [pl(P.saka), cl(C.ARS)],
    evidenceOf: [P.saka],
    hoursAgo: 9,
    comments: [
      {
        by: "북런던토박이",
        body: "카드로 보니까 말로 할 때보다 훨씬 설득력 있네요",
      },
    ],
    likes: ["북런던토박이", "전술노트", "축알못입문"],
    judges: [
      { by: "전술노트", verdict: "sufficient" },
      { by: "북런던토박이", verdict: "sufficient" },
      { by: "시티즌블루", verdict: "insufficient" },
    ],
  },
  {
    by: "전술노트",
    kind: "note",
    title: "홀란의 숫자, 체감과 실제는 얼마나 다를까",
    body: "'요즘 홀란이 조용하다'는 말이 많아서 근거 카드로 확인해 봤습니다.\n같은 포지션 비교군 안에서의 위치를 보면 체감만큼 떨어진 건 아니라는 게 제 해석입니다.\n공을 받는 횟수 문제는 팀 구조 쪽에서 봐야 할 것 같아요.",
    tags: [pl(P.haaland), cl(C.MCI)],
    evidenceOf: [P.haaland],
    hoursAgo: 26,
    comments: [
      {
        by: "시티즌블루",
        body: "제가 느낀 거랑 다르네요. 체감이 틀릴 수도 있다는 거 인정합니다",
      },
      {
        by: "xG덕후",
        body: "비교군 크기도 같이 보시면 좋아요. 카드 아래에 나와 있습니다",
      },
    ],
    likes: ["시티즌블루", "xG덕후"],
    judges: [
      { by: "xG덕후", verdict: "sufficient" },
      { by: "시티즌블루", verdict: "sufficient" },
    ],
  },
  {
    by: "블루스탬퍼드",
    kind: "note",
    title: "카이세도와 엔소, 중원 두 명의 역할 나누기",
    body: "두 선수 근거 카드를 나란히 붙였습니다.\n한 명은 지키고 한 명은 앞으로 가는 구조인데, 카드로 보면 그 역할 차이가 숫자에도 꽤 드러납니다.\n둘 다 같은 일을 하려 할 때 첼시가 흔들렸다는 게 제 의견입니다.",
    tags: [pl(P.caicedo), pl(P.enzo), cl(C.CHE)],
    evidenceOf: [P.caicedo, P.enzo],
    hoursAgo: 48,
    comments: [
      {
        by: "올드트래퍼드92",
        body: "의견 부분은 공감하는데 근거가 조금 더 있으면 좋겠어요",
      },
    ],
    likes: ["주말직관러"],
    judges: [
      { by: "올드트래퍼드92", verdict: "insufficient" },
      { by: "전술노트", verdict: "sufficient" },
    ],
  },
  {
    by: "안필드의밤",
    kind: "note",
    title: "맥 알리스터가 리버풀 중원의 기준점인 이유",
    body: "화려하진 않지만 맥 알리스터가 있는 날과 없는 날 중원 안정감이 다릅니다.\n근거 카드로 같은 포지션에서의 위치를 붙여 봤어요.",
    tags: [pl(P.macallister), cl(C.LIV)],
    evidenceOf: [P.macallister],
    hoursAgo: 85,
    comments: [],
    likes: ["새벽축구러", "골키퍼장갑"],
    judges: [{ by: "새벽축구러", verdict: "sufficient" }],
  },
  {
    by: "올드트래퍼드92",
    kind: "note",
    title: "아마드 오른쪽 활용법: 숫자로 본 강점",
    body: "아마드는 볼 운반이 강점이라고 다들 말하는데, 터치라인 근거 카드로 같은 포지션 안에서 어디쯤인지 확인해 봤습니다.\n표본이 적으면 카드에 표본 부족이 붙으니 그 점도 같이 봐 주세요.",
    tags: [pl(P.amad), cl(C.MUN)],
    evidenceOf: [P.amad],
    hoursAgo: 125,
    comments: [
      { by: "xG덕후", body: "표본 부족 표시까지 같이 보는 거 좋네요" },
    ],
    likes: ["xG덕후"],
  },
];

function email(i: number) {
  return `sample-${String(i + 1).padStart(2, "0")}${SAMPLE_DOMAIN}`;
}

async function removeAll() {
  const users = await prisma.user.findMany({
    where: { email: { endsWith: SAMPLE_DOMAIN } },
    select: { id: true },
  });
  const ids = users.map((u) => u.id);
  if (!ids.length) {
    console.log("· 지울 예시가 없습니다");
    return;
  }
  const posts = (
    await prisma.post.findMany({
      where: { authorId: { in: ids } },
      select: { id: true },
    })
  ).map((p) => p.id);
  const comments = (
    await prisma.comment.findMany({
      where: { OR: [{ authorId: { in: ids } }, { postId: { in: posts } }] },
      select: { id: true },
    })
  ).map((c) => c.id);
  await prisma.$transaction([
    prisma.like.deleteMany({
      where: {
        OR: [
          { userId: { in: ids } },
          { targetType: "post", targetId: { in: posts } },
          { targetType: "comment", targetId: { in: comments } },
        ],
      },
    }),
    prisma.evidenceJudgment.deleteMany({
      where: { OR: [{ userId: { in: ids } }, { postId: { in: posts } }] },
    }),
    prisma.report.deleteMany({
      where: {
        OR: [
          { reporterId: { in: ids } },
          { targetType: "post", targetId: { in: posts } },
          { targetType: "comment", targetId: { in: comments } },
        ],
      },
    }),
    prisma.matchRating.deleteMany({ where: { userId: { in: ids } } }),
    prisma.evidenceCard.deleteMany({
      where: {
        OR: [{ postId: { in: posts } }, { commentId: { in: comments } }],
      },
    }),
    prisma.comment.updateMany({
      where: { id: { in: comments } },
      data: { parentId: null },
    }),
    prisma.post.updateMany({
      where: { id: { in: posts } },
      data: { acceptedCommentId: null },
    }),
    prisma.comment.deleteMany({ where: { id: { in: comments } } }),
    prisma.postTag.deleteMany({ where: { postId: { in: posts } } }),
    prisma.post.deleteMany({ where: { id: { in: posts } } }),
    prisma.userSession.deleteMany({ where: { userId: { in: ids } } }),
    prisma.user.deleteMany({ where: { id: { in: ids } } }),
  ]);
  console.log(
    `· 예시 회원 ${ids.length}명, 글 ${posts.length}개, 댓글 ${comments.length}개를 지웠습니다`,
  );
}

async function add() {
  await removeAll();
  const now = Date.now();
  const joined = new Date(now - 30 * 24 * 3600 * 1000);
  const viewers = new Map<Person, Viewer>();
  for (const [i, nickname] of PEOPLE.entries()) {
    const u = await prisma.user.create({
      data: {
        email: email(i),
        // 로그인할 수 없는 값 (예시 회원은 로그인하지 않는다)
        passwordHash: "sample-account-no-login",
        nickname,
        ageConfirmedAt: joined,
        termsAgreedAt: joined,
        privacyAgreedAt: joined,
        termsVersion: "sample",
        status: "active",
        createdAt: joined,
      },
    });
    viewers.set(nickname, {
      id: u.id,
      nickname,
      status: "active",
      suspendedUntil: null,
      canWrite: true,
    } as Viewer);
  }
  const v = (p: Person) => viewers.get(p)!;

  let posts = 0;
  let comments = 0;
  let failed = 0;
  for (const s of POSTS) {
    const at = new Date(now - s.hoursAgo * 3600 * 1000);
    let evidence: { playerId: number; metricKey: string }[] | undefined;
    if (s.evidenceOf?.length) {
      evidence = [];
      for (const pid of s.evidenceOf) {
        const opts = (await listEvidenceOptions(prisma, pid)) as {
          metricKey: string;
        }[];
        for (const o of opts.slice(0, s.evidenceOf.length > 1 ? 1 : 2))
          evidence.push({ playerId: pid, metricKey: o.metricKey });
      }
    }
    const r = await createPost(
      prisma,
      v(s.by),
      {
        kind: s.kind,
        category: s.kind === "board" ? (s.category ?? "discussion") : null,
        title: s.title,
        body: s.body,
        tags: s.tags,
        evidence,
        agreeRules: true,
      } as Parameters<typeof createPost>[2],
      { now: at },
    );
    if (!r.ok) {
      failed++;
      console.log(`  ! 글 실패: ${s.title} — ${r.code} ${r.message}`);
      continue;
    }
    posts++;
    const postId = r.data.postId;
    await prisma.post
      .update({ where: { id: postId }, data: { createdAt: at } })
      .catch(() => undefined);
    let minute = 20;
    for (const c of s.comments ?? []) {
      const cAt = new Date(at.getTime() + minute * 60 * 1000);
      minute += 35;
      const cr = await addComment(
        prisma,
        v(c.by),
        { postId, body: c.body },
        { now: cAt },
      );
      if (!cr.ok) {
        failed++;
        console.log(`  ! 댓글 실패: ${c.body.slice(0, 20)} — ${cr.code}`);
        continue;
      }
      comments++;
      await prisma.comment
        .update({ where: { id: cr.data.commentId }, data: { createdAt: cAt } })
        .catch(() => undefined);
      for (const rep of c.replies ?? []) {
        const rAt = new Date(cAt.getTime() + 15 * 60 * 1000);
        const rr = await addComment(
          prisma,
          v(rep.by),
          { postId, parentId: cr.data.commentId, body: rep.body },
          { now: rAt },
        );
        if (rr.ok) {
          comments++;
          await prisma.comment
            .update({
              where: { id: rr.data.commentId },
              data: { createdAt: rAt },
            })
            .catch(() => undefined);
        } else failed++;
      }
    }
    for (const who of s.likes ?? [])
      if (who !== s.by)
        await toggleLike(prisma, v(who), {
          targetType: "post",
          targetId: postId,
        });
    for (const j of s.judges ?? [])
      if (j.by !== s.by)
        await judgeEvidence(prisma, v(j.by), { postId, verdict: j.verdict });
  }
  console.log(
    `· 예시 회원 ${PEOPLE.length}명, 글 ${posts}개, 댓글·답글 ${comments}개를 넣었습니다${failed ? ` (실패 ${failed})` : ""}`,
  );
  console.log(
    "· 공개 배포 전에 npm run board:sample -- remove 로 지우세요 (실제 회원 글이 아님)",
  );
}

async function main() {
  if (process.argv.includes("remove")) await removeAll();
  else await add();
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
