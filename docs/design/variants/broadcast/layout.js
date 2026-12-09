// 시안 공통: 테마 전환(밤/낮), 헤더·푸터 주입. 실제 앱에서는 SiteChrome 이 맡는 부분.
(function () {
  var KEY = "tl-theme";
  var q = new URLSearchParams(location.search).get("theme");
  var saved = null;
  try { saved = localStorage.getItem(KEY); } catch (_e) {}
  var theme = q === "day" || q === "night" ? q : saved || "night";
  document.documentElement.dataset.theme = theme;

  var NAV = [
    ["home", "홈", "index.html"],
    ["club", "구단", "club.html"],
    ["player", "선수", "player.html"],
    ["compare", "선수비교", "compare.html"],
    ["issues", "이슈모음", "issues.html"],
    ["predict", "승부예측", "predict.html"],
    ["standings", "순위", "standings.html"],
    ["board", "게시판", "board.html"],
  ];

  function mount() {
    var page = document.body.dataset.page || "";
    var cur = page === "match" ? "predict" : page;
    var nav = NAV.map(function (n) {
      return '<a href="' + n[2] + '"' + (n[0] === cur ? ' aria-current="page"' : "") + "><span>" + n[1] + "</span></a>";
    }).join("");

    var bar = document.createElement("div");
    bar.className = "note-bar";
    bar.innerHTML = "시안입니다 · 중계 그래픽 방향 · 오른쪽 위 버튼으로 밤/낮을 바꿉니다 · 숫자는 2026.12.05 기준 실제 값 (팬 투표·게시판 인원은 가상)";
    document.body.insertBefore(bar, document.body.firstChild);

    var head = document.getElementById("site-head");
    if (head) {
      head.className = "wrap";
      head.innerHTML =
        '<div class="head"><a class="logo" href="index.html">터치<b>라인</b></a>' +
        '<nav aria-label="주요 메뉴">' + nav + "</nav>" +
        '<div class="tools"><form role="search" action="player.html"><label class="sr" for="hq">선수 검색</label><input id="hq" type="search" placeholder="선수 이름 검색"></form>' +
        '<button class="tbtn" id="theme-btn" type="button" aria-pressed="false"></button>' +
        '<a class="tbtn go" href="board.html">회원 가입</a></div></div>';
    }
    var foot = document.getElementById("site-foot");
    if (foot) {
      foot.className = "wrap";
      foot.innerHTML =
        '<div class="foot"><span>© 2026 Touchline · 배팅 광고 없음 · 공식 발표와 확인된 사실만 · 숫자마다 근거 표시</span>' +
        '<nav aria-label="안내"><a href="#">지표사전</a><a href="#">추정가치 계산 방법</a><a href="#">데이터 출처·라이선스</a><a href="#">이용약관</a><a href="#"><b>개인정보처리방침</b></a><a href="#">문의하기 →</a></nav>' +
        '<p class="fine">기록: FPL 공개 데이터 · 인물 정보: 위키데이터 · 사진: Wikimedia Commons 자유 라이선스 · 구단 엠블럼의 권리는 각 구단에 있습니다. Touchline은 프리미어리그·각 구단과 관계가 없습니다.</p></div>';
    }
    var btn = document.getElementById("theme-btn");
    function paint() {
      var day = document.documentElement.dataset.theme === "day";
      btn.setAttribute("aria-pressed", day ? "true" : "false");
      btn.innerHTML = day ? "☾ 밤 화면으로" : "☀ 낮 화면으로";
    }
    btn.addEventListener("click", function () {
      var next = document.documentElement.dataset.theme === "day" ? "night" : "day";
      document.documentElement.dataset.theme = next;
      try { localStorage.setItem(KEY, next); } catch (_e) {}
      paint();
    });
    paint();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();
})();
