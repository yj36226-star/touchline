# Phase 8 사진 개선 보고 (data)

> 브랜치 `phase-8/photos`. 규칙 공개 문서: [`docs/photo-rules.md`](photo-rules.md). 실행: `npm run photos:improve`. 주간 갱신(`update:weekly`)도 같은 단계를 돈다.

## 한눈에

- 선수 172명 가운데 **39명의 사진을 바꿨다.** 모두 "지금 사진보다 확실히 나은 현재 소속팀 사진"으로 바꾼 경우다. 나머지 107명은 지금 사진을 그대로 두었다(확신이 없으면 유지).
- **현재 소속팀 사진 비율: 20명(12%) → 53명(31%)** (전체 172명 기준. 사진이 있는 146명 기준으로는 14% → 36%).
  - "현재 소속팀 사진" = 파일 제목·카테고리·설명에 지금 구단 이름이 있고, 촬영일이 위키데이터 입단일 이후이며, 국가대표 사진이 아닌 것.
  - 바꾸기 전 사진(위키데이터 대표 사진)은 국가대표 경기(2026 월드컵 등) 사진이 많았다.
- 사진이 아예 없는 선수(이니셜 아바타)는 그대로 **26명**이다. 커먼즈에 자유 라이선스 사진이 없거나 위키데이터와 연결이 안 된 선수들이다.
- 라이선스 규칙은 그대로다: CC0·CC BY·CC BY-SA·퍼블릭 도메인만, 촬영자·라이선스·원본 링크 필수. 바꾼 사진 모두 확인됨.
- 화면 코드는 고치지 않았다. Photo 테이블 내용만 바뀌었다.

## 어떻게 골랐나 (쉬운 설명)

1. 위키데이터에 적힌 선수의 커먼즈 사진 묶음(카테고리)에서 후보를 모은다. 묶음이 연도별로 나뉘어 있으면 최근·현재 구단 묶음을 2개까지 더 본다.
2. 점수를 매긴다. 더하기: 현재 구단 사진(입단 이후), 최근 사진, 한 사람만 잘라 낸 사진, 세로 사진, 큰 사진. 빼기: 국가대표, 예전 구단, 유소년, 여러 명.
3. **바꾸는 조건**: 현재 구단 사진이고, 한 사람 사진이고, 지금 사진보다 2점 이상 높을 때만. 아니면 지금 사진 유지.
4. 사람이 직접 고르고 싶으면 `content/photos/overrides.json` 에 선수 slug·커먼즈 파일 이름·이유를 적고 `npm run photos:improve`. (지금은 비어 있음)

## 바뀐 선수 (39명)

| 선수 | 구단 | 이전 파일 | 이후 파일 |
|---|---|---|---|
| 부카요 사카 | 아스널 | Bukayo Saka England v Ghana 23 June 2026-057 (cropped).jpg | 1 bukayo saka arsenal 2025 (cropped).jpg |
| 에베레치 에제 | 아스널 | Eberechi Eze England v Ghana 23 June 2026-039.jpg | 1 Eberechi Eze 2026.jpg |
| 가브리엘 마갈량이스 | 아스널 | Gabriel Magalhaes Brazil V Morocco 13 June 2026-132 (cropped).jpg | 1 Gabriel Magalhães 2026 (cropped).jpg |
| 카이 하베르츠 | 아스널 | Kai Havertz Ecuador v Germany 25 June 2026-118.jpg | 1 kai havertz 2026 (cropped).jpg |
| 마르틴 외데고르 | 아스널 | Martin Odegaard Morocco v Norway 7 June 2026-56 (cropped).jpg | Arsenal v Everton (1) (cropped).jpg |
| 마르틴 수비멘디 | 아스널 | Martin Zubimendi Argentina v Spain 19 July 2026-012.jpg | 1 Martín Zubimendi arsenal 2025 (cropped).jpg |
| 맥스 다우먼 | 아스널 | 1 max dowman 2026b (cropped).jpg | 1 max dowman arsenal 2025 (cropped).jpg |
| 미켈 메리노 | 아스널 | Mikel Merino France v Spain 7.24.26-241 (cropped).jpg | 1 mikel merino arsenal 2025 (cropped).jpg |
| 마일스 루이스스켈리 | 아스널 | 1 Myles Lewis-Skelly arsenal 2025.jpg | 1 Myles Lewis-Skelly arsenal 2025 (cropped).jpg |
| 노니 마두에케 | 아스널 | Noni Madueke England v Panama 27 June 26-054.jpg | 1 Noni Madueke.jpg |
| 리카르도 칼라피오리 | 아스널 | 2024 Emirates Cup - Riccardo Calafiori (2) (cropped).jpg | 1 Riccardo Calafiori 2026 (cropped).jpg |
| 빅토르 요케레스 | 아스널 | Viktor Gyokeres France v Sweden 6.30.26-123 (cropped).jpg | 1 Viktor Gyökeres 2026.jpg |
| 윌리암 살리바 | 아스널 | William Saliba France v Paraguay 4 July 2026-183.jpg | 1 william saliba arsenal 2025 (cropped).jpg |
| Aaron Anselmino | 첼시 | Aarón Anselmino FIFA Club World Cup final extraction.jpg | Aaron Anselmino Chelsea AC Milan warm up.jpg |
| 콜 파머 | 첼시 | Cole Palmer 2025 FIFA Club World Cup Final.jpg | Cole Palmer 20042025 (1) (cropped).jpg |
| 조렐 하토 | 첼시 | Jorrel Hato (cropped).jpg | Jorrel Hato Chelsea AC Milan warm up.jpg |
| 리바이 콜윌 | 첼시 | Levi Colwill (cropped).png | Levi Colwill 20042025 (1).jpg |
| 말로 귀스토 | 첼시 | Malo Gusto France v Senegal 16 June 2026-399.jpg | Malo Gusto 20042025 (1).jpg |
| 모이세스 카이세도 | 첼시 | Moises Caicedo Ecuador v Germany 25 June 2026-051 (cropped).jpg | Moisés Caicedo 20042025 (1).jpg |
| 페드루 네투 | 첼시 | Pedro Neto Croatia v Portugal 2 July 2026-113.jpg | Pedro Neto 20042025 (1).jpg |
| 알렉시스 맥 알리스터 | 리버풀 | Alexis Mac Allister Argentina v Spain 19 July 2026-162 (cropped).jpg | Alexis Mac Allister 04012026 (1).jpg |
| 알리송 베케르 | 리버풀 | Alisson Becker Brazil V Morocco 13 June 2026-117 (cropped).jpg | Alisson Becker 04012026 (1).jpg |
| Conor Bradley | 리버풀 | Conor Bradley in 2021.jpg | Conor Bradley 04012026 (1).jpg |
| 페데리코 키에사 | 리버풀 | Federico Chiesa vs Zenit 2021-10-20 (cropped2).jpg | Federico Chiesa 04012026 (1).jpg |
| 플로리안 비르츠 | 리버풀 | Florian Wirtz Ecuador v Germany 25 June 2026-181 (cropped).jpg | Florian Wirtz 04012026 (1).jpg |
| 프레디 우드먼 | 리버풀 | Freddie Woodman 2022.png | Freddie Woodman 04012026 (1).jpg |
| 기오르기 마마르다슈빌리 | 리버풀 | Giorgi Mamardashvili 04012026 (1).jpg | Giorgi Mamardashvili 04012026 (2).jpg |
| 코스타스 치미카스 | 리버풀 | 2022-07-21 Fußball, Männer,Freundschaftsspiel, RB Leipzig - FC Liverpool 1DX 2184 by Stepro.jpg | Kostas Tsimikas 06042025 (1).jpg |
| 리오 은구모하 | 리버풀 | Rio Ngumoha 04012026 (4).jpg | Rio Ngumoha 04012026 (1).jpg |
| 라이언 흐라번베르흐 | 리버풀 | 2022-07-30 Fußball, Männer, DFL-Supercup, RB Leipzig - FC Bayern München 1DX 3342 by Stepro (cropped).jpg | Ryan Gravenberch 04012026 (4) (cropped).jpg |
| 버질 판 데이크 | 리버풀 | 20160604 AUT NED 8876 (cropped).jpg | Virgil van Dijk 06042025 (1).jpg |
| 엔도 와타루 | 리버풀 | Wataru Endo at Iran-Japan pre-match conference.jpg | Wataru Endō 06042025 (2).jpg |
| 마테오 코바치치 | 맨시티 | Mateo Kovacic Croatia v Portugal 2 July 2026-132.jpg | Yokohama F. Marinos - Manchester City (3-5) - 53075077396 (cropped) (cropped).jpg |
| 후벵 디아스 | 맨시티 | Ruben Dias Croatia v Portugal 2 July 2026-228 (cropped).jpg | Ruben Dias, 14 November 2024 (4) (cropped).jpg |
| 아마드 디알로 | 맨유 | Amad Diallo Cote D'Ivoire v Ecuador 14 June 2026-256 (cropped 2).jpg | Manchester United v BSC Young Boys, 8 December 2021 (17) (cropped).jpg |
| 브루노 페르난데스 | 맨유 | Bruno Fernandes USMNT v Portugal Mar 31 2026-27 (cropped).jpg | Bruno Fernandes 00-07-14.16.png |
| 조슈아 지르크제이 | 맨유 | Joshua Zirkzee 2019.jpg | LIV-MU-CARABAO-24(18) (Joshua Zirkzee, 11).jpg |
| 메이슨 마운트 | 맨유 | Mountbrightonoct3 2019 (cropped).jpg | Mason Mount Manchester United Signing Day.jpg |
| 제임스 매디슨 | 토트넘 | James Maddison pre-match training (cropped).jpg | Rangers v Tottenham Hotspur (James Maddison).jpg |

## 여전히 사진이 없는 선수 (26명, 이니셜 아바타)

| 선수 | 구단 | 이유 |
|---|---|---|
| Emmanuel Emegha (`emmanuel-emegha`) | 첼시 | 위키데이터와 연결 안 됨(docs/unmatched.md) |
| 제오바니 켄다 (`geovany-quenda`) | 첼시 | 커먼즈에 사진 없음 |
| 제이미 기튼스 (`jamie-gittens`) | 첼시 | 커먼즈에 사진 없음 |
| Josh Acheampong (`josh-acheampong`) | 첼시 | 커먼즈 후보 1장이 있으나 조건(한 사람·이름·국가대표 아님)에 맞는 사진 없음 |
| Mahdi Nicoll-Jazuli (`mahdi-nicoll-jazuli`) | 첼시 | 커먼즈에 사진 없음 |
| 마르코 팔레스트라 (`marco-palestra`) | 첼시 | 커먼즈에 사진 없음 |
| Olutayo Subuloye (`olutayo-subuloye`) | 첼시 | 커먼즈에 사진 없음 |
| Pep Chavarría (`pep-chavarria`) | 첼시 | 커먼즈에 사진 없음 |
| Shim Mheuka (`shim-mheuka`) | 첼시 | 커먼즈에 사진 없음 |
| 조반니 레오니 (`giovanni-leoni`) | 리버풀 | 커먼즈 후보 6장이 있으나 조건(한 사람·이름·국가대표 아님)에 맞는 사진 없음 |
| Harvey Davies (`harvey-davies`) | 리버풀 | 위키데이터와 연결 안 됨(docs/unmatched.md) |
| James McConnell (`james-mcconnell`) | 리버풀 | 커먼즈에 사진 없음 |
| 제이든 댄스 (`jayden-danns`) | 리버풀 | 커먼즈에 사진 없음 |
| Wellity Lucky Omoruyi (`wellity-lucky-omoruyi`) | 리버풀 | 커먼즈에 사진 없음 |
| Floyd Samba (`floyd-samba`) | 맨시티 | 커먼즈 후보 1장이 있으나 조건(한 사람·이름·국가대표 아님)에 맞는 사진 없음 |
| Joško Gvardiol (`josko-gvardiol`) | 맨시티 | 위키데이터와 연결 안 됨(docs/unmatched.md) |
| Kaden Braithwaite (`kaden-braithwaite`) | 맨시티 | 커먼즈 후보 1장이 있으나 조건(한 사람·이름·국가대표 아님)에 맞는 사진 없음 |
| Ryan McAidoo (`ryan-mcaidoo`) | 맨시티 | 커먼즈에 사진 없음 |
| Bendito Mantato (`bendito-mantato`) | 맨유 | 커먼즈에 사진 없음 |
| Jack Fletcher (`jack-fletcher`) | 맨유 | 커먼즈에 사진 없음 |
| Shea Lacey (`shea-lacey`) | 맨유 | 위키데이터와 연결 안 됨(docs/unmatched.md) |
| 안토닌 킨스키 (`antonin-kinsky`) | 토트넘 | 커먼즈 후보 5장이 있으나 조건(한 사람·이름·국가대표 아님)에 맞는 사진 없음 |
| Callum Olusesi (`callum-olusesi`) | 토트넘 | 커먼즈에 사진 없음 |
| James Rowswell (`james-rowswell`) | 토트넘 | 커먼즈에 사진 없음 |
| Jun'ai Byfield (`jun-ai-byfield`) | 토트넘 | 커먼즈에 사진 없음 |
| Luca Gunter (`luca-gunter`) | 토트넘 | 커먼즈에 사진 없음 |

## 사람이 골라 주면 좋을 선수

자동 규칙으로는 "확실한 현재 구단 사진"을 찾지 못해 국가대표·예전 구단 사진을 그대로 둔 선수들이다. 커먼즈 후보는 있으므로 사람이 보고 고르면 나아질 수 있다.
커먼즈 카테고리 이름은 대개 영어 이름이다(예: `Category:Declan Rice`). 고른 파일은 `content/photos/overrides.json` 에 적는다.

### 먼저 볼 선수: 후보 20장 이상 (47명)

| 선수 | 구단 | 지금 사진 | 후보 수 |
|---|---|---|---|
| 브래들리 바르콜라 (`bradley-barcola`) | 리버풀 | Bradley Barcola France v Spain 7.24.26-112 (cropped).jpg | 101 |
| 케파 아리사발라가 (`kepa-arrizabalaga`) | 아스널 | Kepa Arrizabalaga 2021 (cropped).jpg | 100 |
| 헤로니모 룰리 (`geronimo-rulli`) | 맨시티 | Geronimo Rulli Argentina v Spain 19 July 2026-267 (cropped).jpg | 87 |
| 대니 웰벡 (`danny-welbeck`) | 첼시 | Danny Welbeck 2018-06-13 1.jpg | 80 |
| 엘링 홀란 (`erling-haaland`) | 맨시티 | Erling Braut Haaland Norway.jpg | 66 |
| 엔소 페르난데스 (`enzo-fernandez`) | 맨시티 | Enzo Fernandez Argentina v Spain 19 July 2026-050 (cropped).jpg | 62 |
| 잔루이지 돈나룸마 (`gianluigi-donnarumma`) | 맨시티 | Norway Italy - June 2025 B 33 - Gianluigi Donnarumma (close-up).jpg | 59 |
| 에밀리아노 마르티네스 (`emiliano-martinez`) | 첼시 | Emiliano Martinez Argentina v Spain 19 July 2026-269.jpg | 55 |
| 해리 애머스 (`harry-amass`) | 맨유 | Harry Amass 18102025 (4).jpg | 54 |
| 니코 오라일리 (`nico-o-reilly`) | 맨시티 | Nico O'Reilly England v Ghana 23 June 2026-043 (cropped).jpg | 52 |
| 산드로 토날리 (`sandro-tonali`) | 토트넘 | Norway Italy - June 2025 B 03.jpg | 52 |
| 사비우 (`savinho`) | 토트넘 | Manchester City 2025 06 26 Juventus (cropped).jpg | 52 |
| 앤드루 로버트슨 (`andrew-andy-robertson`) | 토트넘 | Andy Robertson Scotland v Bolivia 6 June 2026-43.jpg | 51 |
| 베냐민 셰슈코 (`benjamin-sesko`) | 맨유 | FC RB Salzburg gegen SK Austria Klagenfurt (2023-05-28) 38 (cropped).jpg | 50 |
| 막상스 라크루아 (`maxence-lacroix`) | 첼시 | Maxence Lacroix France v Norway 26 June 26-031 (cropped).jpg | 48 |
| 에즈리 콘사 (`ezri-konsa`) | 아스널 | Ezri Konsa England v Panama 27 June 26-259 (cropped).jpg | 47 |
| 마크 게히 (`marc-guehi`) | 맨시티 | Marc Guehi England v Panama 27 June 26-182.jpg | 46 |
| 마티스 텔 (`mathys-tel`) | 토트넘 | Mathys Tel en 2026.png | 46 |
| 리스 제임스 (`reece-james`) | 첼시 | Reece James England v Ghana 23 June 2026-248 (cropped).jpg | 43 |
| 브루누 기마랑이스 (`bruno-guimaraes`) | 아스널 | Bruno Guimaraes Brazil V Morocco 13 June 2026-78 (cropped).jpg | 42 |
| 엘리엇 앤더슨 (`elliot-anderson`) | 맨시티 | Elliot Anderson England v Ghana 23 June 2026-059 (cropped).jpg | 42 |
| 오마르 마르무시 (`omar-marmoush`) | 토트넘 | Omar Marmoush Argentina v Egypt 7 July 2026-018.jpg | 42 |
| 조던 헨더슨 (`jordan-henderson`) | 첼시 | Jordan Henderson England v Ghana 23 June 2026-029 (cropped).jpg | 40 |
| 벤 화이트 (`ben-white`) | 아스널 | Ben White 2018.jpg | 39 |
| 마르틴 두브라우카 (`martin-dubravka`) | 토트넘 | Martin Dubravka 2018.jpg | 39 |
| 피에로 잉카피에 (`piero-hincapie`) | 아스널 | Piero Hincapie Cote D'Ivoire v Ecuador 14 June 2026-247 (cropped).jpg | 38 |
| 유리 틸레만스 (`youri-tielemans`) | 맨유 | Youri Tielemans USMNT v Belgium Mar 28 2026-20 (cropped).jpg | 35 |
| 알렉산데르 이사크 (`alexander-isak`) | 리버풀 | Alexander Isak - Sweden - Greece21 (cropped).jpg | 34 |
| 앙투안 세메뇨 (`antoine-semenyo`) | 맨시티 | Antoine Semenyo England v Ghana 23 June 2026-209 (cropped2).jpg | 34 |
| 제레미 도쿠 (`jeremy-doku`) | 맨시티 | Jeremy Doku Belgium v USA 6 July 2026-156.jpg | 34 |
| 마르코스 세네시 (`marcos-senesi`) | 토트넘 | Marcos Senesi Argentina v Spain 19 July 2026-266.jpg | 32 |
| 데얀 쿨루셰프스키 (`dejan-kulusevski`) | 토트넘 | Sweden-Slovenia Nations League 2022-09-27 17 Kulusevski (cropped).jpg | 31 |
| 데클런 라이스 (`declan-rice`) | 아스널 | Declan Rice England v Ghana 23 June 2026-150 (cropped).jpg | 30 |
| 마테우스 쿠냐 (`matheus-cunha`) | 맨유 | Matheus Cunha Brazil V Morocco 13 June 2026-178 (cropped).jpg | 30 |
| 로날드 아라우호 (`ronald-araujo`) | 리버풀 | FC Red Bull Salzburg gegen CF Barcelona (Testspiel 4. August 2021) 45 (cropped).jpg | 28 |
| 아유브 부아디 (`ayyoub-bouaddi`) | 맨시티 | Ayyoub Bouaddi Morocco v Norway 7 June 2026-71.jpg | 27 |
| 루카스 베리발 (`lucas-bergvall`) | 토트넘 | Lucas Bergvall France v Sweden 6.30.26-050.jpg | 27 |
| 다비드 라야 (`david-raya`) | 아스널 | David Raya Argentina v Spain 19 July 2026-003 (cropped).jpg | 23 |
| 마커스 래시포드 (`marcus-rashford`) | 맨유 | Marcus Rashford England v Panama 27 June 26-047.jpg | 23 |
| 데스티니 우도기 (`destiny-udogie`) | 토트넘 | Norway Italy - June 2025 A 37 (cropped).jpg | 22 |
| 얀 파울 판헤케 (`jan-paul-van-hecke`) | 토트넘 | Jan Paul van Hecke 24012026 (2) (cropped).jpg | 22 |
| 모하메드 쿠두스 (`mohammed-kudus`) | 토트넘 | GAE - Ajax - 52788309814 (Mohammed Kudus).jpg | 22 |
| 도미닉 솔란케 (`dominic-solanke`) | 토트넘 | Dominic Solanke at Avatar fire and ash premiere London 2025.jpg | 21 |
| 일란 멜리에 (`illan-meslier`) | 아스널 | Illan Meslier April 2019.jpg | 21 |
| 미하일로 무드리크 (`mykhailo-mudryk`) | 토트넘 | Михаил Мудрик. 26 мая 2021 года — 1233123 (cropped).jpg | 21 |
| 누사이르 마즈라위 (`noussair-mazraoui`) | 맨유 | Noussair Mazraoui France v Morocco 9 July 2026-125 (cropped).jpg | 21 |
| 차비 시몬스 (`xavi-simons`) | 토트넘 | 2023-10-04 Fußball, Männer, UEFA Champions League, RB Leipzig - Manchester City FC 1DX 2672 (Xavi Simons).jpg | 21 |

### 그다음: 후보 5~19장 (32명)

에스테반 윌리앙(`estevao`), 모건 로저스(`morgan-rogers`), 토신 아다라비오요(`tosin-adarabioyo`), 리산드로 마르티네스(`lisandro-martinez`), 밀로시 케르케즈(`milos-kerkez`), 칼 달로(`karl-darlow`), 라얀 셰르키(`rayan-cherki`), 코너 갤러거(`conor-gallagher`), 마테이스 더 리흐트(`matthijs-de-ligt`), 발렌틴 바르코(`valentin-barco`), 압두코디르 후사노프(`abdukodir-khusanov`), 페드로 포로(`pedro-porrero`), 라얀 아이트누리(`rayan-ait-nouri`), 마테우스 누네스(`matheus-nunes`), 톰 히턴(`tom-heaton`), 안드레이 산투스(`andrey-santos`), 카를로스 발레바(`carlos-baleba`), 해리 매과이어(`harry-maguire`), 마커스 베티넬리(`marcus-bettinelli`), 크리스토스 촐리스(`christos-tzolis`), 일리만 은디아예(`iliman-ndiaye`), 빅토르 무뇨스(`victor-munoz`), 코비 메이누(`kobbie-mainoo`), 미키 판 더 펜(`micky-van-de-ven`), 세너 라먼스(`senne-lammens`), 유리언 팀버르(`jurrien-timber`), 마이크 펜더르스(`mike-penders`), Vitor Reis(`vitor-reis`), 브라이언 음뵈모(`bryan-mbeumo`), 디오구 달로(`diogo-dalot`), 마테우스 페르난데스(`mateus-fernandes`), 타일러 플레처(`tyler-fletcher`)

## 남은 것 · 알아 둘 것

- **User-Agent 연락처 미설정**: `.env.local` 의 `HTTP_USER_AGENT` 연락처가 아직 `SET_ME` 다. 위키미디어는 연락처 없는 요청에 제한을 세게 건다. 이번 실행에서도 1분에 10회 남짓만 받았고, 10회마다 HTTP 429(24초 대기)를 받았다. 172명 한 번에 20~30분. 공개해도 되는 연락처(프로젝트 메일·저장소 주소)를 넣으면 빨라지고 위키미디어 정책에도 맞는다. 개인 메일은 사용자 확인 없이 넣지 않았다.
- 얼굴 인식은 하지 않는다. 파일 제목·카테고리·설명·크기·촬영일로만 판단하므로, 잘못 고른 사진은 `content/photos/overrides.json` 으로 바로잡는다. 화면에서 한 번 훑어보길 권한다(디자인·qa).
- 매일 갱신(`update:daily`)이 새로 들어온 선수를 시드할 때는 예전처럼 P18 만 쓴다. 주간 갱신에서 개선된다.
- main 병합 안 함. 로컬 DB(`prisma/dev.db`)에만 반영. 실행 로그: `logs/photos-improve-*.json`(바뀐 선수·이전/이후 파일·점수 내역).
