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
  "레드데빌스맨",
  "쿱이야기",
  "런던블루스",
  "시티팬일기",
  "토트넘잔류파",
  "윙어사랑",
  "수비수예찬",
  "중원사령관",
  "세트피스장인",
  "퇴근후축구",
  "해외축구초보",
  "프리미어중독",
  "후반역전러",
  "풀백연구소",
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
  lavia: 43,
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
  isak: 68,
  ekitike: 88,
  gravenberch: 76,
  szoboszlai: 71,
  gakpo: 73,
  alisson: 11,
  doku: 127,
  semenyo: 129,
  cherki: 128,
  donnarumma: 115,
  ruben: 121,
  gvardiol: 120,
  mbeumo: 19,
  cunha: 94,
  lisandro: 95,
  yoro: 96,
  shaw: 97,
  dorgu: 99,
  sesko: 108,
  tonali: 146,
  simons: 170,
  kudus: 151,
  kulusevski: 165,
  gray: 148,
  gabriel: 1,
  timber: 30,
  zubimendi: 37,
  merino: 33,
  madueke: 25,
  eze: 32,
  rogers: 6,
  joaopedro: 49,
  neto: 9,
  colwill: 8,
  hato: 50,
  gusto: 51,
  haven: 104,
  mount: 106,
  chiesa: 82,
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
    body: "파머가 공을 잡으면 다들 그쪽만 쳐다보는 느낌이에요.\n라비아가 좀 더 앞에서 받아 주면 분산이 될 텐데 말이죠.\n다른 첼시 팬분들 생각은 어떠세요?",
    tags: [pl(P.palmer), pl(P.lavia), cl(C.CHE)],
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
    title: "카이세도와 라비아, 중원 두 명의 역할 나누기",
    body: "두 선수 근거 카드를 나란히 붙였습니다.\n한 명은 지키고 한 명은 앞으로 가는 구조인데, 카드로 보면 그 역할 차이가 숫자에도 꽤 드러납니다.\n둘 다 같은 일을 하려 할 때 첼시가 흔들렸다는 게 제 의견입니다.",
    tags: [pl(P.caicedo), pl(P.lavia), cl(C.CHE)],
    evidenceOf: [P.caicedo, P.lavia],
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
  // ── 더 많은 참여자 ──
  {
    by: "레드데빌스맨",
    kind: "board",
    category: "discussion",
    title: "음뵈모와 쿠냐, 같이 뛰면 서로 자리를 비켜 주는 게 보여요",
    body: "한 명이 안쪽으로 들어오면 다른 한 명이 바깥으로 빠져서 공간을 만들어 주는 장면이 늘었어요.\n아직 호흡이 완벽하진 않지만 방향은 맞다고 봅니다.",
    tags: [pl(P.mbeumo), pl(P.cunha), cl(C.MUN)],
    hoursAgo: 7,
    comments: [
      {
        by: "올드트래퍼드92",
        body: "저도 같은 느낌입니다. 쿠냐가 내려와서 받는 날은 확실히 경기가 풀려요.",
      },
      {
        by: "퇴근후축구",
        body: "퇴근하고 하이라이트만 봐도 둘이 자리 바꾸는 건 보이더라고요",
      },
    ],
    likes: ["올드트래퍼드92", "퇴근후축구", "새벽축구러"],
  },
  {
    by: "쿱이야기",
    kind: "board",
    category: "discussion",
    title: "이사크와 에키티케, 투톱으로 쓰면 어떨까요",
    body: "한 명은 뒷공간을 깨고 한 명은 내려와서 연결하는 조합이 되면 상대 센터백이 정말 곤란할 것 같아요.\n비르츠가 뒤에서 받쳐 주면 더 좋고요.",
    tags: [pl(P.isak), pl(P.ekitike), pl(P.wirtz), cl(C.LIV)],
    hoursAgo: 13,
    comments: [
      {
        by: "안필드의밤",
        body: "투톱은 중원이 얇아질 위험이 있어서 저는 원톱 로테이션이 더 현실적이라고 봐요.",
      },
      {
        by: "전술노트",
        body: "압박 강도만 유지된다면 해볼 만한 실험이라고 생각합니다.",
      },
    ],
    likes: ["안필드의밤", "전술노트"],
  },
  {
    by: "런던블루스",
    kind: "board",
    category: "discussion",
    title: "주앙 페드루가 내려와서 연결해 주는 장면이 좋아요",
    body: "박스 안에서 마무리만 하는 유형이 아니라 아래로 내려와 연결까지 해 주니까 파머가 더 자유로워지는 것 같아요.",
    tags: [pl(P.joaopedro), pl(P.palmer), cl(C.CHE)],
    hoursAgo: 17,
    comments: [
      {
        by: "블루스탬퍼드",
        body: "공감해요. 등지고 받는 게 생각보다 안정적이에요.",
      },
    ],
    likes: ["블루스탬퍼드", "하얀백합"],
  },
  {
    by: "시티팬일기",
    kind: "board",
    category: "discussion",
    title: "도쿠 1대1 돌파 보면 아직도 신기합니다",
    body: "수비수가 알고도 못 막는 유형이라 오른쪽, 왼쪽 어디에 세워도 상대가 신경을 쓸 수밖에 없어요.\n마지막 패스·슈팅 정확도만 더 올라오면 완성형일 듯.",
    tags: [pl(P.doku), cl(C.MCI)],
    hoursAgo: 21,
    comments: [
      {
        by: "시티즌블루",
        body: "마무리가 아쉬운 날이 있는 건 맞는데 찬스를 만들어 내는 숫자는 정말 좋죠.",
      },
      { by: "윙어사랑", body: "윙어는 이런 맛이죠 ㅎㅎ" },
    ],
    likes: ["시티즌블루", "윙어사랑", "xG덕후"],
  },
  {
    by: "토트넘잔류파",
    kind: "board",
    category: "discussion",
    title: "시몬스가 왼쪽에서 중앙으로 파고드는 순간이 기다려집니다",
    body: "작은 체구인데도 공 잡고 방향 바꾸는 속도가 남달라요.\n매디슨이랑 같이 뛰면 창의성이 겹치지 않을지가 관심사입니다.",
    tags: [pl(P.simons), pl(P.maddison), cl(C.TOT)],
    hoursAgo: 25,
    comments: [
      {
        by: "하얀백합",
        body: "겹친다기보다 역할 분담이 되면 서로 더 편해질 것 같아요.",
      },
      { by: "토트넘잔류파", body: "그렇게 되면 정말 좋겠네요" },
    ],
    likes: ["하얀백합"],
  },
  {
    by: "윙어사랑",
    kind: "board",
    category: "question",
    title: "윙어가 안으로 접는 것과 끝까지 가는 것, 어떤 게 더 위협적일까요?",
    body: "요즘은 안으로 접어서 슈팅하는 윙어가 많은데, 끝선까지 파고들어 크로스 올리는 윙어도 매력 있잖아요.\n수치로 보면 어느 쪽이 더 유리한지 궁금합니다.",
    tags: [],
    hoursAgo: 29,
    comments: [
      {
        by: "xG덕후",
        body: "일반적으로 안쪽에서 시도하는 슛이 확률은 높은데, 크로스는 팀 구성에 따라 값이 달라져요. 정답은 없고 상대 수비 구조에 따라 섞는 게 좋습니다.",
      },
      {
        by: "전술노트",
        body: "두 가지를 모두 할 수 있다는 것 자체가 수비수에게 부담이죠.",
      },
    ],
    likes: ["xG덕후"],
  },
  {
    by: "수비수예찬",
    kind: "board",
    category: "discussion",
    title: "살리바와 가브리엘 조합, 이 정도면 리그 최고 아닌가요",
    body: "한 명이 공을 걷어내면 다른 한 명이 커버 들어가는 타이밍이 정말 자연스러워요.\n세트피스에서도 안정적이고요.",
    tags: [pl(P.saliba), pl(P.gabriel), cl(C.ARS)],
    hoursAgo: 33,
    comments: [
      {
        by: "북런던토박이",
        body: "한 명이 흔들려도 다른 한 명이 메워 주는 느낌이라 좋아요.",
      },
      { by: "골키퍼장갑", body: "골키퍼 입장에선 가장 든든한 조합입니다." },
      { by: "하얀백합", body: "인정합니다… 부럽네요." },
    ],
    likes: ["북런던토박이", "골키퍼장갑", "하얀백합", "전술노트"],
  },
  {
    by: "중원사령관",
    kind: "board",
    category: "column",
    title: "[칼럼] 라이스가 중원에서 하는 일은 숫자에 다 안 보인다",
    body: "공을 따내는 것, 전진 패스, 압박의 시작.\n그런데 진짜 중요한 건 라이스가 있는 쪽 공간이 유난히 깨끗하다는 점입니다.\n빈 공간을 미리 메워서 상대가 아예 거기로 공을 안 보내게 만드는 것, 이건 기록지에 남지 않는 기여예요.\n그래서 이런 선수는 숫자와 눈으로 보는 것을 함께 가져가야 합니다.",
    tags: [pl(P.rice), cl(C.ARS)],
    hoursAgo: 37,
    comments: [
      {
        by: "전술노트",
        body: "기록지에 남지 않는 기여라는 표현이 정확합니다.",
      },
      {
        by: "xG덕후",
        body: "그래서 근거 카드 옆에 반드시 해석 한 줄을 붙이는 게 중요하다고 생각해요.",
      },
    ],
    likes: ["전술노트", "xG덕후", "북런던토박이", "수비수예찬"],
  },
  {
    by: "세트피스장인",
    kind: "board",
    category: "discussion",
    title: "코너킥 때 문전 혼전 만드는 팀이 늘어난 것 같아요",
    body: "골키퍼를 일부러 막아서 방해하는 장면도 많고요.\n심판 판정 기준이 앞으로 어떻게 될지 궁금합니다. 다들 어떻게 보세요?",
    tags: [],
    hoursAgo: 41,
    comments: [
      {
        by: "골키퍼장갑",
        body: "골키퍼 입장에선 정말 힘든 부분입니다. 보호 기준이 더 명확하면 좋겠어요.",
      },
      { by: "주말직관러", body: "직관하면 그 혼전이 훨씬 심해 보여요" },
    ],
    likes: ["골키퍼장갑"],
  },
  {
    by: "퇴근후축구",
    kind: "board",
    category: "question",
    title: "직장인 팬은 어떻게 경기 챙겨 보세요?",
    body: "평일 밤 경기는 시간이 애매하고 주말 새벽은 힘들고…\n하이라이트 말고 놓치지 않는 방법이 있을까요?",
    tags: [],
    hoursAgo: 45,
    comments: [
      {
        by: "새벽축구러",
        body: "저는 주요 경기만 정해서 보고 나머지는 이 사이트 선수 기록으로 따라가요.",
      },
      { by: "해외축구초보", body: "저도 그렇게 해 보려고요 ㅎㅎ" },
    ],
    likes: ["새벽축구러", "해외축구초보"],
  },
  {
    by: "해외축구초보",
    kind: "board",
    category: "question",
    title: "백분위가 높다는 게 무슨 뜻이에요?",
    body: "선수 페이지에 백분위 막대가 나오는데, 90이면 90점이라는 건가요?",
    tags: [],
    hoursAgo: 49,
    comments: [
      {
        by: "xG덕후",
        body: "점수가 아니라 순위 개념이에요. 같은 포지션 선수 100명 중 내가 몇 번째 위쪽에 있는지, 90이면 상위 10% 정도라는 뜻입니다.",
      },
      { by: "해외축구초보", body: "아하 이제 이해했어요 감사합니다!" },
    ],
    likes: ["해외축구초보", "축알못입문"],
  },
  {
    by: "프리미어중독",
    kind: "board",
    category: "discussion",
    title: "이번 시즌 중위권 팀들 수준이 확 올라온 것 같은데",
    body: "상위권 팀이 쉽게 이기던 팀들이 이제는 한 골 승부로 가는 경기가 많아진 느낌이에요.\n여러분 체감은 어떤가요?",
    tags: [],
    hoursAgo: 53,
    comments: [
      {
        by: "전술노트",
        body: "점수 차가 줄어든 건 맞는데, 정확히 보려면 일정 난이도까지 같이 봐야 합니다.",
      },
      {
        by: "후반역전러",
        body: "막판 한 골로 뒤집히는 경기가 많아서 더 재밌어졌어요",
      },
    ],
    likes: ["후반역전러", "퇴근후축구"],
  },
  {
    by: "후반역전러",
    kind: "board",
    category: "discussion",
    title: "후반 교체 카드가 경기 흐름을 바꾸는 순간이 제일 짜릿해요",
    body: "교체로 들어온 선수가 몇 분 만에 분위기를 뒤집을 때, 감독 판단이 맞았다는 게 눈에 보이잖아요.\n그래서 교체로 들어와 잘한 선수 평점도 꼭 주고 싶어요.",
    tags: [],
    hoursAgo: 57,
    comments: [
      {
        by: "주말직관러",
        body: "경기 후 평점 메뉴에서 교체로 뛴 선수도 평점 줄 수 있어요!",
      },
      { by: "후반역전러", body: "오 그래요? 바로 써 볼게요" },
    ],
    likes: ["주말직관러"],
  },
  {
    by: "풀백연구소",
    kind: "board",
    category: "column",
    title: "[칼럼] 요즘 풀백은 사실상 미드필더다",
    body: "공을 잡았을 때 측면으로 벌려 주는 대신 안쪽으로 들어와서 중원 숫자를 늘려 주는 풀백이 많아졌습니다.\n그러면 윙어는 바깥에서 1대1을 할 수 있고, 수비 전환 때는 중앙 숫자가 이미 준비되어 있어요.\n팀 전술에서 풀백이 어디에 서느냐가 경기 전체의 모양을 정한다고 봐도 과언이 아닙니다.",
    tags: [pl(P.timber), pl(P.reece)],
    hoursAgo: 61,
    comments: [
      {
        by: "전술노트",
        body: "이런 변화는 수비 라인이 흔들리는 문제와 같이 봐야 해요.",
      },
      {
        by: "수비수예찬",
        body: "풀백 역할 이야기 더 많이 나왔으면 좋겠습니다.",
      },
    ],
    likes: ["전술노트", "수비수예찬", "블루스탬퍼드", "북런던토박이"],
  },
  {
    by: "런던블루스",
    kind: "board",
    category: "discussion",
    title: "카이세도가 하는 일은 눈에 안 띄는데 없으면 바로 티 나요",
    body: "공을 걷어내고 빈 공간 메우는 게 계속 이어지니까 팀이 앞으로 나갈 수 있는 거예요.\n오늘도 묵묵하게 일한 선수라고 칭찬해 주고 싶습니다.",
    tags: [pl(P.caicedo), cl(C.CHE)],
    hoursAgo: 65,
    comments: [
      { by: "블루스탬퍼드", body: "이런 선수를 알아봐 주는 글 감사합니다" },
      { by: "중원사령관", body: "없으면 티 난다는 말이 딱이에요." },
    ],
    likes: ["블루스탬퍼드", "중원사령관"],
  },
  {
    by: "시티팬일기",
    kind: "board",
    category: "discussion",
    title: "세메뇨 같은 직선적인 윙어가 맨시티에 어떤 변화를 주는지",
    body: "예전엔 공을 돌리면서 기다리는 쪽이었다면 이제는 빠르게 직선으로 치고 들어가는 옵션이 생겼어요.\n상대가 라인을 내리기 시작하면 홀란한테도 공간이 생길 거라 기대합니다.",
    tags: [pl(P.semenyo), pl(P.haaland), cl(C.MCI)],
    hoursAgo: 69,
    comments: [
      {
        by: "시티즌블루",
        body: "속도 있는 선수가 하나 있으면 상대가 마음대로 올라오지 못하니까 확실히 달라지죠.",
      },
    ],
    likes: ["시티즌블루", "윙어사랑"],
  },
  {
    by: "쿱이야기",
    kind: "board",
    category: "discussion",
    title: "알리송이 뒤에 있다는 안정감, 직접 느껴 보세요",
    body: "슈퍼 세이브도 좋지만 예상 가능한 곳에서 안 흔들린다는 게 정말 큰 장점이에요.\n수비수들이 편하게 라인을 올릴 수 있는 이유이기도 하고요.",
    tags: [pl(P.alisson), cl(C.LIV)],
    hoursAgo: 73,
    comments: [
      {
        by: "골키퍼장갑",
        body: "발밑도 좋아서 빌드업 시작점도 되죠. 골키퍼가 팀 전술의 일부가 된 시대입니다.",
      },
    ],
    likes: ["골키퍼장갑", "안필드의밤"],
  },
  {
    by: "토트넘잔류파",
    kind: "board",
    category: "discussion",
    title: "토날리가 중원에 있으면 경기 템포가 달라져요",
    body: "공을 받으면 한 번에 전진 패스를 연결해 주는 선수가 있다는 게 얼마나 큰지 새삼 느낍니다.\n쿠두스랑 같이 뛸 때 압박 가담도 좋고요.",
    tags: [pl(P.tonali), pl(P.kudus), cl(C.TOT)],
    hoursAgo: 77,
    comments: [
      {
        by: "하얀백합",
        body: "템포 조절하는 선수가 하나 있으면 경기가 훨씬 안정적이에요.",
      },
      {
        by: "중원사령관",
        body: "중원에서 템포를 정하는 선수는 정말 귀합니다.",
      },
    ],
    likes: ["하얀백합", "중원사령관"],
  },
  {
    by: "레드데빌스맨",
    kind: "board",
    category: "question",
    title: "맨유 수비는 라인을 높게 올리는 게 맞을까요, 내리는 게 맞을까요?",
    body: "리산드로나 요로 같은 선수들 스타일을 보면 높게 올려도 될 것 같은데, 뒷공간 문제도 있을 것 같아서요.\n전술 보시는 분들 의견 듣고 싶어요.",
    tags: [pl(P.lisandro), pl(P.yoro), cl(C.MUN)],
    hoursAgo: 81,
    comments: [
      {
        by: "전술노트",
        body: "라인을 올리려면 앞에서 압박이 먼저 걸려야 합니다. 압박이 느슨하면 라인을 내리는 쪽이 안전하죠.",
      },
      { by: "수비수예찬", body: "저도 압박 강도가 먼저라고 생각합니다." },
    ],
    likes: ["전술노트", "수비수예찬"],
  },
  {
    by: "세트피스장인",
    kind: "board",
    category: "discussion",
    title: "외데고르 프리킥·코너 킥 질은 늘 한 수 위",
    body: "세트피스에서 공이 떨어지는 지점이 살리바·가브리엘이 달려 들어가는 지점이랑 정확히 맞아요.\n연습량이 느껴집니다.",
    tags: [pl(P.odegaard), cl(C.ARS)],
    hoursAgo: 85,
    comments: [
      { by: "북런던토박이", body: "세트피스 득점 비율 볼 때마다 뿌듯합니다" },
    ],
    likes: ["북런던토박이", "수비수예찬"],
  },
  {
    by: "프리미어중독",
    kind: "board",
    category: "discussion",
    title:
      "선수비교 기능 써 보니까 의외로 중위권 선수가 상위권보다 나은 지표도 있네요",
    body: "순위 높은 팀 선수가 항상 모든 지표에서 앞서는 건 아니더라고요.\n팀 순위랑 개인 지표를 따로 보는 습관이 생겼어요.",
    tags: [],
    hoursAgo: 89,
    comments: [
      {
        by: "xG덕후",
        body: "그게 이 사이트의 재미죠. 팀 성적이 개인 능력을 전부 설명하진 않으니까요.",
      },
      { by: "새벽축구러", body: "맞아요 저도 비교 많이 해 봐요" },
    ],
    likes: ["xG덕후", "새벽축구러", "축알못입문"],
  },
  {
    by: "해외축구초보",
    kind: "board",
    category: "question",
    title: "빅6가 뭐예요? 다른 팀은 왜 없나요?",
    body: "처음 와서 구단 목록 보니까 여섯 팀만 있던데 이유가 궁금해요.",
    tags: [],
    hoursAgo: 93,
    comments: [
      {
        by: "프리미어중독",
        body: "지금은 맨유·아스널·첼시·리버풀·토트넘·맨시티 여섯 팀만 깊게 다루고 있고, 나중에 다른 팀도 넓혀 간다고 해요.",
      },
      { by: "해외축구초보", body: "아 그렇군요 알려 주셔서 감사합니다!" },
    ],
    likes: ["해외축구초보"],
  },
  {
    by: "풀백연구소",
    kind: "board",
    category: "discussion",
    title: "루이스스켈리 같은 어린 선수는 어느 자리가 제일 잘 맞을까요",
    body: "중앙으로 들어와도 침착하고 측면에 있어도 위치 선정이 좋아서 오히려 한 자리로 고정하기가 아깝다는 생각이 듭니다.",
    tags: [pl(31), cl(C.ARS)],
    hoursAgo: 97,
    comments: [
      {
        by: "북런던토박이",
        body: "상황에 따라 바꿔 쓰는 게 팀에겐 더 이득일지도요.",
      },
    ],
    likes: ["북런던토박이"],
  },
  {
    by: "윙어사랑",
    kind: "board",
    category: "discussion",
    title: "마두에케 첫 터치가 정말 좋아요",
    body: "공이 오는 속도와 상관없이 첫 터치로 한 번에 방향을 잡으니까 수비수가 한 박자 늦게 따라가요.",
    tags: [pl(P.madueke), cl(C.ARS)],
    hoursAgo: 101,
    comments: [{ by: "북런던토박이", body: "맞아요 그 한 박자가 크죠" }],
    likes: ["북런던토박이", "윙어사랑"],
  },
  {
    by: "중원사령관",
    kind: "board",
    category: "discussion",
    title: "흐라번베르흐가 공을 몰고 전진할 때의 힘",
    body: "앞에서 압박이 들어와도 몸으로 버티면서 공을 운반하는 장면, 한 번 보면 계속 보게 돼요.\n중원 운반 능력만 놓고 보면 리그 최상위권이라고 느낍니다.",
    tags: [pl(P.gravenberch), cl(C.LIV)],
    hoursAgo: 105,
    comments: [
      { by: "쿱이야기", body: "공 잡고 몸으로 지키는 거 정말 좋아요" },
      {
        by: "xG덕후",
        body: "운반 지표는 데이터가 제한적이라 해석은 조심하되 눈으로 보이는 건 분명합니다.",
      },
    ],
    likes: ["쿱이야기", "안필드의밤", "xG덕후"],
  },
  {
    by: "후반역전러",
    kind: "board",
    category: "discussion",
    title: "경기 막판 체력 떨어지는 팀과 오히려 강해지는 팀",
    body: "경기를 보다 보면 후반 75분 이후에 라인이 내려가는 팀과 오히려 밀어붙이는 팀이 뚜렷하게 구분돼요.\n벤치 깊이 차이일까요?",
    tags: [],
    hoursAgo: 109,
    comments: [
      {
        by: "전술노트",
        body: "벤치 깊이도 있지만 전반에 얼마나 에너지를 아꼈는지도 영향이 큽니다.",
      },
      {
        by: "프리미어중독",
        body: "교체 선수 질이 팀 수준을 결정한다는 말이 맞는 듯해요.",
      },
    ],
    likes: ["전술노트", "프리미어중독"],
  },
  {
    by: "토트넘잔류파",
    kind: "board",
    category: "discussion",
    title: "쿨루셉스키 같은 선수는 오른쪽과 중앙 어디가 더 맞을까요",
    body: "공을 잡으면 안쪽으로 파고들면서 넓게 풀어 주는 능력이 좋은데 오른쪽에만 세우기엔 아깝다는 생각이 들어요.",
    tags: [pl(P.kulusevski), cl(C.TOT)],
    hoursAgo: 113,
    comments: [
      { by: "하얀백합", body: "중앙에서 연결 역할 하는 모습 보고 싶어요" },
    ],
    likes: ["하얀백합"],
  },
  {
    by: "퇴근후축구",
    kind: "board",
    category: "discussion",
    title: "하이라이트로만 볼 때 놓치는 것들",
    body: "골 장면만 보면 팀이 어떻게 그 장면까지 만들었는지, 상대가 어디서 무너졌는지를 놓치게 돼요.\n그래서 선수 페이지 근거 카드가 더 고마워요.",
    tags: [],
    hoursAgo: 117,
    comments: [
      {
        by: "주말직관러",
        body: "직관하면 하이라이트에 안 나오는 장면이 진짜 많아요",
      },
    ],
    likes: ["주말직관러", "해외축구초보"],
  },
  {
    by: "수비수예찬",
    kind: "board",
    category: "discussion",
    title: "수비수 평점은 왜 항상 박한가요",
    body: "골 넣은 선수는 8점, 막은 수비수는 6점…\n막은 장면이 눈에 안 띄어서 그런 건지 궁금해요.",
    tags: [],
    hoursAgo: 121,
    comments: [
      {
        by: "중원사령관",
        body: "실수는 눈에 띄고 잘 막은 건 당연하게 보이는 구조라서 그런 듯해요.",
      },
      { by: "골키퍼장갑", body: "골키퍼도 같은 이야기입니다 ㅠ" },
    ],
    likes: ["중원사령관", "골키퍼장갑"],
  },
  {
    by: "런던블루스",
    kind: "board",
    category: "question",
    title: "파머 같은 선수의 가치를 숫자로 설명하려면 어떤 지표를 봐야 할까요",
    body: "골, 도움 말고도 찬스를 만드는 능력이나 박스 안 터치 수 같은 걸 보면 좋을까요?\n입문자도 이해할 수 있게 설명해 주시면 감사하겠습니다.",
    tags: [pl(P.palmer), cl(C.CHE)],
    hoursAgo: 125,
    comments: [
      {
        by: "xG덕후",
        body: "기대 득점과 기대 도움을 같이 보는 게 가장 쉬워요. 선수 페이지에 90분당으로 정리돼 있어서 비교하기 좋습니다.",
      },
      { by: "런던블루스", body: "바로 확인해 볼게요!" },
    ],
    likes: ["xG덕후", "블루스탬퍼드"],
  },
  {
    by: "시티팬일기",
    kind: "board",
    category: "discussion",
    title: "돈나룸마 선방 장면은 몇 번을 봐도 소름",
    body: "분명 늦었다고 생각했는데 손이 먼저 나가 있어요.\n수비가 흔들려도 골문이 버텨 준다는 게 이렇게 든든할 줄 몰랐네요.",
    tags: [pl(P.donnarumma), cl(C.MCI)],
    hoursAgo: 129,
    comments: [
      {
        by: "골키퍼장갑",
        body: "반응 속도는 골키퍼의 기본이자 끝이죠. 이 선수는 그게 특히 좋아요.",
      },
    ],
    likes: ["골키퍼장갑", "시티즌블루"],
  },
  {
    by: "레드데빌스맨",
    kind: "board",
    category: "discussion",
    title: "세슈코 같은 장신 공격수가 가진 선택지",
    body: "공중볼 경합뿐 아니라 뒤로 등지고 받아 주는 것까지 가능하니까 팀이 빌드업 때 선택지가 하나 더 생긴다고 봐요.",
    tags: [pl(P.sesko), cl(C.MUN)],
    hoursAgo: 133,
    comments: [
      {
        by: "올드트래퍼드92",
        body: "기대가 큽니다. 시간이 좀 필요하겠지만요.",
      },
    ],
    likes: ["올드트래퍼드92"],
  },
  {
    by: "쿱이야기",
    kind: "board",
    category: "discussion",
    title: "소보슬러이는 중원에서 오른쪽 윙어까지 다 해내는 느낌",
    body: "자리를 가리지 않고 필요한 곳에서 일하는 선수가 한 명 있으면 감독 입장에서 정말 편할 것 같아요.",
    tags: [pl(P.szoboszlai), cl(C.LIV)],
    hoursAgo: 137,
    comments: [{ by: "안필드의밤", body: "활동량이 정말 대단해요" }],
    likes: ["안필드의밤", "중원사령관"],
  },
  {
    by: "세트피스장인",
    kind: "board",
    category: "discussion",
    title: "팀마다 코너킥 루틴이 다 달라서 보는 재미가 있어요",
    body: "니어포스트로 붙이는 팀, 파포스트 겨냥하는 팀, 일부러 짧게 가져가는 팀.\n경기 보기 전에 상대 세트피스 스타일 한번 확인해 보는 것도 재미있습니다.",
    tags: [],
    hoursAgo: 141,
    comments: [
      {
        by: "전술노트",
        body: "맞아요, 세트피스는 준비한 만큼 결과가 나오는 영역입니다.",
      },
    ],
    likes: ["전술노트"],
  },
  {
    by: "프리미어중독",
    kind: "board",
    category: "discussion",
    title: "이번 라운드 가장 인상 깊었던 경기 하나 골라 봐요",
    body: "저는 결과보다 흐름이 인상 깊은 경기를 좋아하는데, 여러분이 고른 경기는 뭔가요?",
    tags: [],
    hoursAgo: 145,
    comments: [
      {
        by: "후반역전러",
        body: "저는 후반에 흐름이 뒤집힌 경기가 제일 기억에 남아요.",
      },
      { by: "주말직관러", body: "직관한 경기가 당연히 제일이죠 ㅎㅎ" },
      {
        by: "새벽축구러",
        body: "새벽에 졸면서 본 경기가 의외로 제일 재밌었어요",
      },
    ],
    likes: ["후반역전러", "주말직관러", "새벽축구러", "퇴근후축구"],
  },
  // ── 분석 노트 (추가) ──
  {
    by: "중원사령관",
    kind: "note",
    title: "라이스와 수비멘디, 아스널 중원의 두 가지 수비 역할",
    body: "두 선수 근거 카드를 나란히 붙였습니다.\n둘 다 수비형이지만 지표에서 보이는 역할이 다릅니다. 같은 포지션 안에서의 위치를 보고, 어느 쪽이 공을 따내는 일에 가깝고 어느 쪽이 전진에 가까운지 판단해 보세요.\n표본 부족이 붙은 카드가 있다면 해석을 한 단계 낮춰서 읽어야 합니다.",
    tags: [pl(P.rice), pl(P.zubimendi), cl(C.ARS)],
    evidenceOf: [P.rice, P.zubimendi],
    hoursAgo: 14,
    comments: [
      {
        by: "전술노트",
        body: "표본 부족 카드까지 같이 설명해 주신 게 좋습니다.",
      },
    ],
    likes: ["전술노트", "북런던토박이"],
    judges: [
      { by: "전술노트", verdict: "sufficient" },
      { by: "xG덕후", verdict: "sufficient" },
    ],
  },
  {
    by: "전술노트",
    kind: "note",
    title: "비르츠의 기여는 득점으로만 읽으면 안 된다",
    body: "근거 카드로 득점·도움 지표와 기회 창출 지표를 함께 놓고 봤습니다.\n체감상 '아직 아쉽다'는 평가가 많지만, 같은 포지션 비교군 안에서의 위치는 체감과 다를 수 있습니다.\n다만 출전시간이 더 쌓여야 확신할 수 있는 수치라 결론은 조심스럽게 두겠습니다.",
    tags: [pl(P.wirtz), cl(C.LIV)],
    evidenceOf: [P.wirtz],
    hoursAgo: 38,
    comments: [
      {
        by: "안필드의밤",
        body: "제가 쓴 글이랑 같이 읽으면 재미있겠네요. 체감이 틀릴 수도 있다는 걸 인정합니다.",
      },
      { by: "쿱이야기", body: "표본 이야기까지 해 주셔서 좋아요" },
    ],
    likes: ["안필드의밤", "쿱이야기", "xG덕후"],
    judges: [
      { by: "xG덕후", verdict: "sufficient" },
      { by: "안필드의밤", verdict: "sufficient" },
      { by: "시티즌블루", verdict: "sufficient" },
    ],
  },
  {
    by: "xG덕후",
    kind: "note",
    title: "요케레스는 득점 지표와 팀 기여를 같이 봐야 한다",
    body: "공격수라고 해서 골 수만 보면 놓치는 게 많습니다.\n근거 카드 두 장으로 득점 관련 지표와 연결 관련 지표를 함께 붙였어요.\n제 해석은 '마무리뿐 아니라 공을 지켜서 2선에 연결해 주는 기여도 크다'입니다.",
    tags: [pl(P.gyokeres), cl(C.ARS)],
    evidenceOf: [P.gyokeres],
    hoursAgo: 62,
    comments: [
      {
        by: "북런던토박이",
        body: "등지는 플레이 이야기를 숫자로 풀어 주셔서 감사합니다.",
      },
    ],
    likes: ["북런던토박이", "전술노트"],
    judges: [
      { by: "전술노트", verdict: "sufficient" },
      { by: "북런던토박이", verdict: "insufficient" },
    ],
  },
  {
    by: "시티팬일기",
    kind: "note",
    title: "도쿠와 포든, 맨시티 측면 공격수 두 명의 수치 비교",
    body: "같은 포지션 안에서 두 선수가 어디쯤인지 근거 카드로 붙여 봤습니다.\n기회 창출 쪽과 마무리 쪽에서 강점이 갈리는지 보는 것이 포인트입니다.",
    tags: [pl(P.doku), pl(P.foden), cl(C.MCI)],
    evidenceOf: [P.doku, P.foden],
    hoursAgo: 94,
    comments: [{ by: "시티즌블루", body: "카드로 보니까 느낌이 정리돼요" }],
    likes: ["시티즌블루"],
    judges: [{ by: "시티즌블루", verdict: "sufficient" }],
  },
  {
    by: "토트넘잔류파",
    kind: "note",
    title: "매디슨이 만드는 기회, 숫자로 확인해 봤어요",
    body: "매디슨의 가치가 '눈에 띄는 한 방'에 있다는 말이 많아서, 근거 카드로 기회 창출 지표 위치를 확인했습니다.\n같은 포지션 비교군에서 어느 정도에 위치하는지를 기준으로 판단했고, 표본이 충분한지는 카드의 표시를 따랐습니다.",
    tags: [pl(P.maddison), cl(C.TOT)],
    evidenceOf: [P.maddison],
    hoursAgo: 118,
    comments: [{ by: "하얀백합", body: "칼럼이랑 같이 읽으면 좋네요" }],
    likes: ["하얀백합", "xG덕후"],
    judges: [{ by: "하얀백합", verdict: "sufficient" }],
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
