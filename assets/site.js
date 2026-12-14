document.documentElement.classList.add('js');

const $ = selector => document.querySelector(selector);
const $$ = selector => Array.from(document.querySelectorAll(selector));
const bar = $('.topbar');
const menu = $('.nav-toggle');
const nav = $('#navigation');
const language = $('#language');
const portrait = $('.avatar');
const englishAlt = portrait?.alt;
const gallery = $('#figure');
const chinese = () => document.documentElement.lang === 'zh-CN';
const mobile = matchMedia('(max-width: 960px)');

if (document.body.classList.contains('home')) {
  const redirect = () => {
    if (location.hash === '#ai-portfolio') location.replace($('a[data-portfolio]').href);
  };
  redirect();
  window.addEventListener('hashchange', redirect);
  if (new URLSearchParams(location.search).get('view') === 'cv') {
    document.body.classList.add('cv');
    $('.cv-tools').insertBefore(language, $('#print'));
    document.title = 'CV · Xinyu Tan · 谭昕宇';
    $('#print').addEventListener('click', () => window.print());
  }
}

function setMenu(open) {
  bar.classList.toggle('expanded', open);
  menu.setAttribute('aria-expanded', String(open));
}
menu.addEventListener('click', () => {
  const opening = !bar.classList.contains('expanded');
  setMenu(opening);
  if (opening) nav.querySelector('a').focus({preventScroll: true});
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && bar.classList.contains('expanded')) {
    setMenu(false);
    menu.focus();
  }
});
document.addEventListener('click', e => {
  if (!bar.contains(e.target) || e.target.closest('a')) setMenu(false);
});
document.addEventListener('focusin', e => {
  if (!bar.contains(e.target)) setMenu(false);
});
mobile.addEventListener('change', () => setMenu(false));
window.addEventListener('pageshow', () => setMenu(false));

function showLanguage(lang) {
  const zh = lang === 'zh-CN';
  document.documentElement.lang = zh ? 'zh-CN' : 'en';
  language.setAttribute('aria-label', zh ? 'Switch to English' : '切换到中文');
  menu.setAttribute('aria-label', zh ? '导航菜单' : 'Navigation menu');
  nav.setAttribute('aria-label', zh ? '主导航' : 'Main navigation');
  if (portrait) portrait.alt = zh ? portrait.dataset.altZh : englishAlt;
  $('.filters')?.setAttribute('aria-label', zh ? '筛选论文' : 'Filter publications');
  $('#figure button')?.setAttribute('aria-label', zh ? '关闭预览' : 'Close preview');
  for (const thumb of $$('.thumb')) {
    const title = thumb.closest('.paper').querySelector('h3').textContent;
    thumb.setAttribute('aria-label', (zh ? '放大论文配图 · ' : 'View figure · ') + title);
  }
}
function restoreLanguage() {
  try { showLanguage(localStorage.getItem('homepage-language')); }
  catch { showLanguage(document.documentElement.lang); }
}
restoreLanguage();
window.addEventListener('pageshow', event => { if (event.persisted) restoreLanguage(); });
language.addEventListener('click', () => {
  const next = chinese() ? 'en' : 'zh-CN';
  showLanguage(next);
  try { localStorage.setItem('homepage-language', next); } catch { /* Optional. */ }
  refresh();
});

for (const button of $$('[data-filter]')) {
  button.addEventListener('click', () => {
    const key = button.dataset.filter;
    for (const item of $$('[data-filter]')) item.setAttribute('aria-pressed', String(item === button));
    for (const paper of $$('.paper')) {
      paper.hidden = key !== 'all' && !paper.dataset.tags.split(' ').includes(key);
    }
    refresh();
  });
}
if (gallery?.showModal) {
  for (const thumb of $$('.thumb')) {
    thumb.addEventListener('click', event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      const title = thumb.closest('.paper').querySelector('h3').textContent;
      gallery.querySelector('img').src = thumb.href;
      $('#figure-caption').textContent = title;
      gallery.showModal();
    });
  }
  gallery.addEventListener('click', event => {
    if (event.target === gallery) gallery.close();
  });
}

const toc = $('.contents details');
if (toc) {
  const alignContents = () => { toc.open = !mobile.matches; };
  alignContents();
  mobile.addEventListener('change', alignContents);
  toc.addEventListener('click', e => {
    if (mobile.matches && e.target.closest('a')) toc.open = false;
  });
}

// The two timelines share a row on wide screens. Honor the selected anchor.
const sectionLinks = $$('#navigation a[href^="#"], .toc a[href^="#"]')
  .map(link => ({link, section: document.getElementById(decodeURIComponent(link.hash.slice(1)))}))
  .filter(item => item.section);
const progress = $('.reading-progress');
const article = $('.article-body');
function refresh() {
  const threshold = bar.offsetHeight + 60;
  const atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 2;
  let current = sectionLinks[0], lastTop = -Infinity;
  for (const item of sectionLinks) {
    const top = item.section.getBoundingClientRect().top;
    if (top <= threshold && (top > lastTop + 1 || item.link.hash === location.hash)) {
      lastTop = top;
      current = item;
    }
  }
  if (atEnd) current = sectionLinks.at(-1);
  for (const item of sectionLinks) {
    if (item === current) item.link.setAttribute('aria-current', 'location');
    else item.link.removeAttribute('aria-current');
  }
  if (progress) {
    const rect = article.getBoundingClientRect();
    const ratio = (threshold - rect.top) / Math.max(1, rect.height - innerHeight + threshold);
    progress.style.transform = 'scaleX(' + (atEnd ? 1 : Math.max(0, Math.min(1, ratio))) + ')';
  }
}
let framePending = false;
function scheduleRefresh() {
  if (framePending) return;
  framePending = true;
  requestAnimationFrame(() => { refresh(); framePending = false; });
}
if (sectionLinks.length) {
  for (const event of ['scroll', 'resize', 'hashchange', 'load']) {
    window.addEventListener(event, scheduleRefresh, {passive: true});
  }
  document.fonts.ready.then(refresh);
  refresh();
}
