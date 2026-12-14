document.documentElement.classList.add('js');

const languageButton = document.getElementById('language');
const portrait = document.querySelector('.avatar');
const englishAlt = portrait?.alt;

// Older links pointed to a section of the homepage.
const portfolioLink = document.querySelector('nav a[data-portfolio]');
if (portfolioLink) {
  function openLegacyPortfolio() {
    if (location.hash === '#ai-portfolio') location.replace(portfolioLink.href);
  }
  openLegacyPortfolio();
  window.addEventListener('hashchange', openLegacyPortfolio);
}

function showLanguage(language) {
  const chinese = language === 'zh-CN';
  document.documentElement.lang = chinese ? 'zh-CN' : 'en';
  languageButton.setAttribute('aria-label', chinese ? 'Switch to English' : '切换到中文');
  if (portrait) portrait.alt = chinese ? portrait.dataset.altZh : englishAlt;
  document.querySelector('nav').setAttribute('aria-label', chinese ? '主导航' : 'Main navigation');
  document.querySelector('.filters')?.setAttribute('aria-label', chinese ? '筛选论文' : 'Filter publications');
}
let saved = null;
try { saved = localStorage.getItem('homepage-language'); } catch { /* Storage is optional. */ }
showLanguage(saved);
languageButton.addEventListener('click', () => {
  const next = document.documentElement.lang === 'en' ? 'zh-CN' : 'en';
  showLanguage(next);
  try { localStorage.setItem('homepage-language', next); } catch { /* Storage is optional. */ }
});

const filters = document.querySelectorAll('[data-filter]');
const papers = document.querySelectorAll('.paper');
for (const button of filters) {
  button.addEventListener('click', () => {
    const key = button.dataset.filter;
    for (const item of filters) item.setAttribute('aria-pressed', String(item === button));
    for (const paper of papers) {
      paper.hidden = key !== 'all' && !paper.dataset.tags.split(' ').includes(key);
    }
    highlightSection();
  });
}

const navigation = Array.from(document.querySelectorAll('nav a[href^="#"]'));
const sections = navigation.map(link => document.querySelector(link.hash));
function highlightSection() {
  if (!sections.length) return;
  let active = sections[0];
  const threshold = document.querySelector('.topbar').offsetHeight + 40;
  for (const section of sections) {
    if (section.getBoundingClientRect().top <= threshold) active = section;
  }
  if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) {
    active = sections[sections.length - 1];
  }
  for (const link of navigation) {
    if (link.hash === '#' + active.id) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
}
let framePending = false;
window.addEventListener('scroll', () => {
  if (framePending) return;
  framePending = true;
  requestAnimationFrame(() => { highlightSection(); framePending = false; });
}, {passive: true});
window.addEventListener('resize', highlightSection);
highlightSection();
