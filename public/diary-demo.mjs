// Server-owned routing contract; private pages keep their original default.
export const BASE = document.body.dataset.base || '/diary';
export const DEMO = 'demo' in document.body.dataset;
const NOTICE = '체험 모드에서는 저장·AI 대화가 꺼져 있어요';
const WRITES = '#start,#send,#draft,#retry,#save,#discard,#tag-input,#manual,#manual-2,[data-manual],#tags button,#sections button,#sections input[type="checkbox"],.ready button';
const TEXT = '#input,#sections textarea,#sections input:not([type="checkbox"]),#fields textarea,input#tags';

export function lockDemoControls() {
  if (!DEMO) return;
  for (const control of document.querySelectorAll(WRITES + ',' + TEXT)) {
    control.title = NOTICE;
    control.setAttribute('aria-disabled', 'true');
    if (control.matches(TEXT)) {
      control.readOnly = true; // Keep text selectable and reachable by keyboard.
      control.setAttribute('aria-readonly', 'true');
    } else control.disabled = true;
  }
  const start = document.getElementById('start'), save = document.getElementById('save');
  if (start) start.textContent = '체험 모드: AI 대화 꺼짐';
  if (save) save.textContent = '체험 모드: 저장 안 됨';
}

if (DEMO) {
  const copy = {
    '.page-sub': '미리 준비한 샘플 대화와 일기를 읽어 보세요. 날짜 이동과 지난 일기 검색을 이용할 수 있어요.',
    '.prompt': '이 날짜에는 샘플 대화가 없어요. 다른 날짜의 대화와 기록을 둘러보세요.',
    '.composer .hint': '샘플 대화 · 읽기 전용',
    '.page.left .privacy p': '가상의 샘플 대화입니다. 체험 모드에서는 AI를 호출하거나 개인 기록을 조회하지 않아요.',
  };
  for (const [selector, text] of Object.entries(copy)) {
    const node = document.querySelector(selector);
    if (node) node.textContent = text;
  }
  const context = document.querySelector('.context-peek');
  if (context) context.hidden = true;
  const composer = document.getElementById('input');
  if (composer) composer.placeholder = '체험 모드에서는 대화를 입력할 수 없어요.';
  // Capture also blocks synthetic clicks and keyboard shortcuts on write controls.
  for (const type of ['click', 'keydown', 'input', 'change']) {
    document.addEventListener(type, event => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const write = target.closest(WRITES);
      const edit = target.closest(TEXT);
      if (!write && !(edit && (type === 'input' || type === 'change' || (type === 'keydown' && event.key === 'Enter')))) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    }, true);
  }
  const banner = document.querySelector('.demo-banner');
  const toolbar = document.querySelector('.top,.bar');
  const measure = () => {
    document.body.style.setProperty('--demo-banner-height', `${banner?.getBoundingClientRect().height || 0}px`);
    if (toolbar) document.body.style.setProperty('--demo-toolbar-bottom', `${toolbar.getBoundingClientRect().bottom}px`);
  };
  const observer = new ResizeObserver(measure);
  if (banner) observer.observe(banner);
  if (toolbar) observer.observe(toolbar);
  addEventListener('resize', measure);
  measure();
}
