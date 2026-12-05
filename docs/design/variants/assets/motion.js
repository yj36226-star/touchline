// 시안 공통 등장 동작: 섹션 안의 제목 → 글 → 그림이 60~90ms 간격으로 떠오른다.
// 스크립트가 없거나 '동작 줄이기' 설정이면 아무것도 숨기지 않는다.
(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;
  const css = document.createElement('style');
  css.textContent = `
    .rv { opacity: 0; transform: translateY(24px); transition: opacity .6s cubic-bezier(.2,.7,.2,1), transform .6s cubic-bezier(.2,.7,.2,1); }
    .rv.in { opacity: 1; transform: none; }`;
  document.head.appendChild(css);
  const groups = document.querySelectorAll('main section, main article, .board > *, .t, .panel, .card, .bd, .scoreline .field > *');
  const io = new IntersectionObserver((es) => {
    es.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.querySelectorAll(':scope .rv').forEach((el) => el.classList.add('in'));
      e.target.classList.add('in');
      io.unobserve(e.target);
    });
  }, { rootMargin: '0px 0px -8% 0px' });
  groups.forEach((g) => {
    const parts = g.querySelectorAll(':scope > h1, :scope > h2, :scope > h3, :scope > p, :scope > div, :scope > figure, :scope > img, :scope > table, :scope > ol, :scope > ul, :scope > dl, :scope > details');
    parts.forEach((el, i) => { if (el.closest('.rv')) return; el.classList.add('rv'); el.style.transitionDelay = `${Math.min(i, 6) * 75}ms`; });
    io.observe(g);
  });
})();
