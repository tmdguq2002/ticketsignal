import {BASE, DEMO, lockDemoControls} from './diary-demo.mjs';
const $ = id => document.getElementById(id);
const REQUEST_LIMIT = 7900; // Caddy rejects bodies over 8KB before they reach the app.
const POLL_MS = 1500, POLL_LIMIT = 100;
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
const PLACEHOLDERS = {summary: '오늘을 한 문장으로', events: '무슨 일이 있었나요?', feelings: '어떤 마음이 들었나요?', lessons: '새로 알게 된 것', tomorrow: '할 일 추가 (Enter)'};
const encoder = new TextEncoder();
const bytes = text => encoder.encode(text).length;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const clone = value => JSON.parse(JSON.stringify(value));
const el = (tag, className, text) => { const node = document.createElement(tag); if (className) node.className = className; if (text !== undefined) node.textContent = text; return node; };

// Dates are plain YYYY-MM-DD strings; noon UTC keeps arithmetic clear of DST/zone edges.
const dayOf = date => new Date(date + 'T12:00:00Z');
const shift = (date, days) => { const day = dayOf(date); day.setUTCDate(day.getUTCDate() + days); return day.toISOString().slice(0, 10); };
const weekday = date => WEEKDAYS[dayOf(date).getUTCDay()];
const clock = iso => { const time = iso ? new Date(iso) : new Date(); return Number.isNaN(time.getTime()) ? '' : time.toLocaleTimeString('ko-KR', {hour: '2-digit', minute: '2-digit'}); };

let data, date, saved, work, draftKeys = new Set(), saveError = '';
let busy = false, saving = false, retry = null, readyShown = false, loadToken = 0;

/* ── server ─────────────────────────────────── */
async function post(body) {
  if (DEMO) throw Error('체험 모드에서는 저장할 수 없어요.');
  const response = await fetch(BASE, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(body)});
  const result = await response.json().catch(() => ({}));
  if (response.status === 401 && !DEMO) throw Error('로그인이 만료되었어요. 탭을 닫지 말고 새 탭에서 /admin에 로그인한 뒤 다시 시도해 주세요.');
  if (!response.ok) throw Error(result.error || '요청을 처리하지 못했어요.');
  return result;
}

async function poll(id) {
  if (DEMO) throw Error('체험 모드에서는 AI 대화를 사용할 수 없어요.');
  for (let i = 0; i < POLL_LIMIT; i++) {
    await wait(POLL_MS);
    const response = await fetch(BASE + '?format=job&id=' + id);
    if (response.status === 401 && !DEMO) throw Error('로그인이 만료되었어요. 새 탭에서 /admin에 로그인한 뒤 다시 시도해 주세요.');
    if (!response.ok) break;
    const job = await response.json();
    if (job.status === 'done') return job.result;
    if (job.status === 'failed') break;
  }
  throw Error('AI 응답을 받지 못했어요. 다시 시도하거나 직접 써 주세요.');
}

async function fetchDay(day) {
  const query = new URLSearchParams({format: 'json'});
  if (day) query.set('date', day);
  const response = await fetch(BASE + '?' + query);
  if (response.status === 401 && !DEMO) { location.href = '/admin?next=' + encodeURIComponent(BASE); return null; }
  if (!response.ok) throw Error('load failed');
  return response.json();
}

function withinLimit(text, extra) {
  return bytes(text) <= data.limit && bytes(JSON.stringify({date, text, ...extra})) <= REQUEST_LIMIT;
}

/* ── page model ─────────────────────────────── */
// Mirrors the server's tag cleaning so the chips show what will actually be stored.
function cleanTags(items) {
  const out = [];
  for (const raw of items) {
    if (typeof raw !== 'string') continue;
    const tag = raw.trim().replace(/^#+/, '').replace(/\s+/g, '-').replace(/["\\\n\r\t,[\]]/g, '').slice(0, 40);
    if (tag && tag !== 'diary' && !out.includes(tag)) out.push(tag);
    if (out.length === 20) break;
  }
  return out;
}

const baseline = () => ({tags: cleanTags(data.meta.tags), ...Object.fromEntries(data.fields.map(field => [field.id, data.sections[field.id] || '']))});
const changedKeys = () => [
  ...(JSON.stringify(saved.tags) === JSON.stringify(work.tags) ? [] : ['tags']),
  ...data.fields.map(field => field.id).filter(id => work[id].trim() !== saved[id].trim()),
];
const unsavedInput = () => Boolean(work && changedKeys().length) || Boolean($('input').value.trim());

// "Tomorrow" is a Markdown checklist. The checklist UI is used only when it round-trips the text exactly,
// so anything hand-written in Obsidian (notes, nested items) stays editable as plain text instead of being lost.
const CHECK = /^- \[([ x])\] (.+)$/;
const parseChecklist = text => text.split('\n').map(line => line.match(CHECK)).map(match => ({text: match[2], done: match[1] === 'x'}));
const serializeChecklist = items => items.filter(item => item.text.trim()).map(item => `- [${item.done ? 'x' : ' '}] ${item.text}`).join('\n');
const isChecklist = text => !text.trim() || (text.split('\n').every(line => CHECK.test(line)) && serializeChecklist(parseChecklist(text)) === text);
const toChecklist = text => text.split('\n').map(line => {
  if (!line.trim()) return '';
  const box = line.match(/^\s*[-*+]\s+\[([ xX])\]\s+(.*)$/);
  if (box) return `- [${box[1] === ' ' ? ' ' : 'x'}] ${box[2].trim()}`;
  const bullet = line.match(/^\s*(?:[-*+]|\d+\.)\s+(.*)$/);
  return `- [ ] ${(bullet ? bullet[1] : line).trim()}`;
}).filter(line => line && line !== '- [ ] ').join('\n');

/* ── header, strip ──────────────────────────── */
function renderHeader() {
  const day = dayOf(date), isToday = date === data.today;
  $('current').textContent = `${day.getUTCMonth() + 1}월 ${day.getUTCDate()}일 ${weekday(date)}요일`;
  $('next').disabled = date >= data.today;
  $('go-today').hidden = isToday;
  $('date').value = date;
  $('date').max = data.today;
  $('day-number').textContent = date.slice(8);
  $('date-month').textContent = date.slice(0, 4) + ' / ' + date.slice(5, 7);
  $('date-weekday').textContent = weekday(date) + '요일' + (isToday ? ' · 오늘' : '');
  $('chat-heading').textContent = isToday ? '어떤 하루를 보냈나요?' : `${+date.slice(5, 7)}월 ${+date.slice(8)}일은 어땠나요?`;
  document.title = date + ' · 나의 일기';
}

function renderStrip() {
  const [year, month] = date.split('-');
  const days = new Date(Date.UTC(+year, +month, 0)).getUTCDate();
  const written = new Map(data.entries.map(entry => [entry.date, entry.summary]));
  $('cells').style.gridTemplateColumns = innerWidth > 980 ? `repeat(${days},1fr)` : '';
  $('strip-month').textContent = `${+month}월`;
  let count = 0;
  $('cells').replaceChildren(...Array.from({length: days}, (_, i) => {
    const day = `${year}-${month}-${String(i + 1).padStart(2, '0')}`;
    const cell = el('button', 'cell', String(i + 1));
    cell.type = 'button';
    const has = written.has(day), summary = written.get(day);
    if (has) count++;
    // Entries carry only a summary, so the shade says "written" vs "written with a summary".
    cell.dataset.level = has ? (summary ? 2 : 1) : 0;
    if (day > data.today) { cell.classList.add('future'); cell.disabled = true; }
    if (day === data.today) cell.classList.add('today');
    if (day === date) { cell.classList.add('selected'); cell.setAttribute('aria-current', 'date'); }
    if (['토', '일'].includes(weekday(day))) cell.classList.add('weekend');
    cell.title = `${+month}월 ${i + 1}일 (${weekday(day)})` + (has ? ' · ' + (summary || '요약 없음') : ' · 기록 없음');
    cell.setAttribute('aria-label', cell.title);
    cell.addEventListener('click', () => go(day));
    return cell;
  }));
  $('strip-count').textContent = `${count}일 기록`;
  let streak = 0, day = written.has(data.today) ? data.today : shift(data.today, -1);
  while (written.has(day)) { streak++; day = shift(day, -1); }
  $('streak').textContent = streak + '일';
}

/* ── chat ───────────────────────────────────── */
function setStatus(message, isError = false) {
  $('chat-status').textContent = message;
  $('chat-status').className = 'status' + (isError ? ' error' : '');
}

function scrollLog() { $('log').scrollTop = $('log').scrollHeight; }

function addMessage(role, text, at) {
  const item = el('div', 'msg ' + role, text);
  const time = el('time', '', clock(at));
  if (at) time.dateTime = at;
  item.append(time);
  $('log').append(item);
  scrollLog();
  return item;
}

function showTyping(on) {
  $('log').querySelector('.typing')?.remove();
  if (!on) return;
  const typing = el('div', 'typing');
  typing.setAttribute('aria-label', '질문을 생각하고 있어요');
  typing.append(el('i'), el('i'), el('i'));
  $('log').append(typing);
  scrollLog();
}

function showReady() {
  if (readyShown) return;
  readyShown = true;
  const ready = el('div', 'ready');
  const button = el('button', 'btn ai small', '페이지로 정리');
  button.type = 'button';
  button.addEventListener('click', makeDraft);
  ready.append(el('span', '', '✦ 이야기가 충분히 모였어요. 더 말해도 되고, 지금까지의 대화를 페이지로 정리해도 좋아요.'), button);
  $('log').append(ready);
  scrollLog();
}

function setBusy(value, message = '') {
  busy = value;
  for (const id of ['start', 'send', 'draft', 'retry']) $(id).disabled = DEMO || value;
  for (const button of $('log').querySelectorAll('.ready button')) button.disabled = DEMO || value;
  if (!value) showTyping(false);
  setStatus(DEMO ? '체험 모드에서는 저장·AI 대화가 꺼져 있어요.' : message);
  if (value) $('retry').hidden = true;
}

function fail(error, action) {
  setBusy(false);
  setStatus(error.message, true);
  retry = action;
  $('retry').hidden = !action;
}

function showConversation() {
  $('intro').hidden = true;
  $('conversation').hidden = false;
}

function countInput() {
  const text = $('input').value, ok = withinLimit(text, {action: 'chat'});
  $('input-count').textContent = text ? `약 ${Math.ceil(bytes(text) / 3).toLocaleString('ko-KR')} / 2,300자` + (ok ? '' : ' · 너무 깁니다') : '';
  $('input-count').classList.toggle('over', !ok);
  $('input').style.height = 'auto';
  $('input').style.height = Math.min($('input').scrollHeight + 2, 220) + 'px';
  return ok;
}

function receive(result) {
  addMessage('assistant', result.message);
  setBusy(false);
  if (result.readyForDraft) showReady();
  $('input').focus();
}

async function requestReply(text) {
  if (DEMO) return;
  setBusy(true, '질문을 생각하고 있어요…');
  showTyping(true);
  try {
    const started = await post({date, action: 'chat', ...(text === undefined ? {} : {text})});
    receive(await poll(started.job));
  } catch (error) {
    // The user's text is already stored once the POST succeeds, so retry only asks for a reply.
    fail(error, () => requestReply());
  }
}

async function send() {
  if (DEMO) return;
  const text = $('input').value.trim();
  if (busy || !text || !countInput()) return;
  setBusy(true, '보내는 중…');
  const mine = addMessage('user', text);
  $('input').value = '';
  countInput();
  try {
    const started = await post({date, action: 'chat', text});
    setBusy(true, '질문을 생각하고 있어요…');
    showTyping(true);
    receive(await poll(started.job));
  } catch (error) {
    if (error.message.includes('AI 응답')) fail(error, () => requestReply());
    else {
      // Not stored on the server: put the text back so nothing is lost.
      mine.remove();
      $('input').value = text;
      countInput();
      fail(error, null);
    }
  }
}

async function makeDraft() {
  if (DEMO) return;
  if (busy) return;
  const forDate = date;
  setBusy(true, '대화를 페이지로 정리하고 있어요…');
  showTyping(true);
  try {
    const started = await post({date, action: 'draft'});
    const draft = await poll(started.job);
    if (date !== forDate) { setBusy(false); return; }
    applyDraft(draft);
    setBusy(false, '초안을 오른쪽 페이지에 채웠어요. 고친 뒤 저장해 주세요.');
    if (innerWidth <= 860) setTab('page');
    document.querySelector('.sec.is-draft')?.scrollIntoView({block: 'nearest', behavior: 'smooth'});
  } catch (error) {
    fail(error, makeDraft);
  }
}

// An empty draft section must not wipe text that is already on the page.
function applyDraft(draft) {
  draftKeys = new Set();
  const tags = cleanTags([...work.tags, ...(draft?.tags || [])]);
  if (JSON.stringify(tags) !== JSON.stringify(work.tags)) { work.tags = tags; draftKeys.add('tags'); }
  for (const field of data.fields) {
    let text = draft?.sections?.[field.id];
    if (typeof text !== 'string' || !text.trim()) continue;
    text = field.id === 'tomorrow' ? toChecklist(text.trim()) : text.trim();
    if (!text) continue;
    work[field.id] = text;
    draftKeys.add(field.id);
  }
  saveError = '';
  renderTags();
  renderSections();
  updateState();
}

/* ── today's page ───────────────────────────── */
function edited(key) {
  saveError = '';
  if (draftKeys.delete(key)) {
    const section = document.querySelector(`.sec[data-id="${key}"]`);
    section?.classList.remove('is-draft');
    section?.querySelector('.draft-flag')?.remove();
  }
  updateState();
}

function renderTags() {
  const input = $('tag-input');
  $('tags').replaceChildren(...work.tags.map(tag => {
    const chip = el('span', 'tag', '#' + tag);
    const remove = el('button', '', '×');
    remove.type = 'button';
    remove.setAttribute('aria-label', tag + ' 태그 삭제');
    remove.addEventListener('click', () => { work.tags = work.tags.filter(item => item !== tag); renderTags(); edited('tags'); input.focus(); });
    chip.append(remove);
    return chip;
  }), input);
  lockDemoControls();
}

function addTag() {
  if (DEMO) return;
  const input = $('tag-input');
  const tags = cleanTags([...work.tags, input.value]);
  input.value = '';
  if (tags.length !== work.tags.length) { work.tags = tags; renderTags(); edited('tags'); }
  input.focus();
}

const autosize = area => { area.style.height = 'auto'; area.style.height = Math.max(area.scrollHeight, 60) + 'px'; };

function showSectionCount(element, id) {
  const text = work[id], size = bytes(text), ok = withinLimit(text, {section: id});
  element.textContent = size ? `약 ${Math.ceil(size / 3).toLocaleString('ko-KR')}자` + (ok ? '' : ' · 너무 깁니다') : '';
  element.classList.toggle('over', !ok);
}

function renderSections() {
  $('sections').replaceChildren(...data.fields.map(field => {
    const id = field.id, inputId = 'field-' + id;
    const wrap = el('div', 'sec' + (draftKeys.has(id) ? ' is-draft' : ''));
    wrap.dataset.id = id;
    const head = el('div', 'sec-head');
    const label = el('label', '', field.title);
    label.htmlFor = inputId;
    head.append(label);
    if (draftKeys.has(id)) head.append(el('span', 'draft-flag', '✦ AI 초안'));
    const count = el('span', 'count');
    head.append(count);
    wrap.append(head);
    const touch = () => { showSectionCount(count, id); edited(id); };

    if (id === 'tomorrow' && isChecklist(work[id])) {
      const items = work[id].trim() ? parseChecklist(work[id]) : [];
      const list = el('ul', 'todo');
      const commit = () => { work[id] = serializeChecklist(items); touch(); };
      const draw = () => list.replaceChildren(...items.map(item => {
        const row = el('li', item.done ? 'done' : '');
        const check = el('input');
        check.type = 'checkbox';
        check.checked = item.done;
        check.setAttribute('aria-label', '완료');
        check.addEventListener('change', () => { item.done = check.checked; row.className = check.checked ? 'done' : ''; commit(); });
        const text = el('input');
        text.type = 'text';
        text.value = item.text;
        text.setAttribute('aria-label', '할 일');
        text.addEventListener('input', () => { item.text = text.value; commit(); });
        text.addEventListener('blur', () => { if (!item.text.trim()) { items.splice(items.indexOf(item), 1); draw(); commit(); } });
        const remove = el('button', 'rm', '×');
        remove.type = 'button';
        remove.setAttribute('aria-label', '할 일 삭제');
        remove.addEventListener('click', () => { items.splice(items.indexOf(item), 1); draw(); commit(); });
        row.append(check, text, remove);
        return row;
      }));
      draw();
      const add = el('div', 'todo-add');
      const input = el('input');
      input.id = inputId;
      input.placeholder = PLACEHOLDERS[id];
      input.autocomplete = 'off';
      input.addEventListener('keydown', event => {
        if (event.key !== 'Enter' || event.isComposing || !input.value.trim()) return;
        event.preventDefault();
        items.push({text: input.value.trim(), done: false});
        input.value = '';
        draw();
        commit();
      });
      add.append(el('span', '', '+'), input);
      wrap.append(list, add);
    } else if (id === 'summary' && !work[id].includes('\n')) {
      const input = el('input', 'line');
      input.id = inputId;
      input.placeholder = PLACEHOLDERS[id];
      input.value = work[id];
      input.autocomplete = 'off';
      input.addEventListener('input', () => { work[id] = input.value; touch(); });
      wrap.append(input);
    } else {
      const area = el('textarea');
      area.id = inputId;
      area.placeholder = PLACEHOLDERS[id] || '';
      area.value = work[id];
      area.rows = 2;
      area.addEventListener('input', () => { work[id] = area.value; autosize(area); touch(); });
      wrap.append(area);
      requestAnimationFrame(() => autosize(area));
    }
    showSectionCount(count, id);
    return wrap;
  }));
  lockDemoControls();
}

function updateState() {
  const keys = changedKeys();
  const pill = $('page-pill'), hint = $('page-hint');
  const filled = data.fields.filter(field => work[field.id].trim()).length;
  const drafted = [...draftKeys].filter(key => key !== 'tags').length;
  if (draftKeys.size) { pill.className = 'pill draft'; pill.textContent = 'AI 초안'; hint.textContent = drafted ? `${drafted}개 섹션이 초안이에요. 고친 뒤 저장해 주세요.` : '초안 태그를 더했어요. 고친 뒤 저장해 주세요.'; }
  else if (keys.length) { pill.className = 'pill edited'; pill.textContent = '수정 중'; hint.textContent = `${filled} / ${data.fields.length} 섹션 작성`; }
  else if (data.exists) { pill.className = 'pill saved'; pill.textContent = '저장됨'; hint.textContent = `${filled} / ${data.fields.length} 섹션 · Diary/${date}.md`; }
  else { pill.className = 'pill empty'; pill.textContent = '빈 페이지'; hint.textContent = '아직 아무것도 쓰지 않았어요.'; }
  if (DEMO) { pill.textContent = data.exists ? '체험 · 읽기 전용' : '샘플 없음'; hint.textContent = '가상 샘플을 읽고 날짜별 기록을 둘러보세요.'; }
  $('tab-dot').hidden = !keys.length;
  if (saving) return;
  $('savebar').hidden = !keys.length && !saveError;
  $('savebar').classList.toggle('error', Boolean(saveError));
  $('save-bar-wrap').hidden = true;
  $('save-text').textContent = saveError || `저장되지 않은 변경 ${keys.length}곳`;
}

const keyName = key => key === 'tags' ? '태그' : data.fields.find(field => field.id === key).title;

async function save() {
  if (DEMO) return;
  const keys = changedKeys();
  if (saving || !keys.length) return;
  const over = keys.find(key => key !== 'tags' && !withinLimit(work[key], {section: key}));
  if (over) { saveError = `"${keyName(over)}"이 너무 길어요. 아직 저장되지 않았어요.`; updateState(); return; }
  const forDate = date, sent = clone(work);
  saving = true;
  saveError = '';
  $('save').disabled = $('discard').disabled = true;
  $('save-bar-wrap').hidden = false;
  $('save-bar').style.width = '0';
  $('savebar').classList.remove('error');
  try {
    // One request per section keeps each body under the proxy limit, and only changed parts are written
    // so edits made in Obsidian to other sections are left alone.
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      $('save-text').textContent = `저장 중 · ${keyName(key)} (${i + 1}/${keys.length})`;
      await post(key === 'tags' ? {date: forDate, tags: sent.tags} : {date: forDate, section: key, text: sent[key]});
      saved[key] = clone(sent[key]);
      $('save-bar').style.width = ((i + 1) / keys.length * 100) + '%';
    }
    const fresh = await fetchDay(forDate);
    if (fresh && date === forDate) {
      data = fresh;
      saved = baseline();
      // Show what the server actually stored, unless the page was edited while saving.
      if (JSON.stringify(work) === JSON.stringify(sent)) { work = clone(saved); draftKeys = new Set(); renderTags(); renderSections(); }
      renderStrip();
      renderArchive();
    }
    toast('저장됨 · ' + clock());
  } catch (error) {
    saveError = error.message + ' 입력한 내용은 이 화면에 남아 있어요.';
  } finally {
    saving = false;
    $('save').disabled = $('discard').disabled = false;
    updateState();
  }
}

function discard() {
  if (DEMO) return;
  if (saving || !confirm('저장하지 않은 변경을 모두 되돌릴까요?')) return;
  work = clone(saved);
  draftKeys = new Set();
  saveError = '';
  renderTags();
  renderSections();
  updateState();
}

function writeDirectly() {
  if (DEMO) return;
  if (innerWidth <= 860) setTab('page');
  const first = $('field-summary') || $('sections').querySelector('input,textarea');
  first?.focus();
  first?.scrollIntoView({block: 'nearest', behavior: 'smooth'});
}

/* ── archive ────────────────────────────────── */
function highlight(target, text, query) {
  const at = query ? text.toLowerCase().indexOf(query) : -1;
  if (at < 0) { target.textContent = text; return; }
  target.append(text.slice(0, at), el('mark', '', text.slice(at, at + query.length)), text.slice(at + query.length));
}

function renderArchive() {
  const query = $('q').value.trim().toLowerCase();
  const list = data.entries.filter(entry => !query || entry.date.includes(query) || entry.summary.toLowerCase().includes(query));
  if (!list.length) {
    $('archive').replaceChildren(el('div', 'empty-state', data.entries.length ? '찾는 날이 없어요. 다른 말로 검색해 보세요.' : '아직 빈 책장이에요. 첫 번째 하루를 남겨 보세요.'));
    return;
  }
  const months = new Map();
  for (const entry of list) {
    const key = entry.date.slice(0, 7);
    if (!months.has(key)) months.set(key, []);
    months.get(key).push(entry);
  }
  $('archive').replaceChildren(...[...months].map(([month, entries]) => {
    const section = el('section', 'month');
    section.append(el('h3', '', `${month.slice(0, 4)}년 ${+month.slice(5)}월 · ${entries.length}일`));
    const grid = el('div', 'cards');
    for (const entry of entries) {
      const card = el('button', 'card');
      card.type = 'button';
      const top = el('div', 'card-top');
      top.append(el('span', 'card-day', String(+entry.date.slice(8))), el('span', 'card-wd', weekday(entry.date) + '요일' + (entry.date === data.today ? ' · 오늘' : '')));
      const summary = el('p', 'card-sum' + (entry.summary ? '' : ' none'));
      if (entry.summary) highlight(summary, entry.summary, query);
      else summary.textContent = '요약 없음';
      card.append(top, summary);
      card.setAttribute('aria-label', `${entry.date} ${entry.summary || '요약 없음'}`);
      card.addEventListener('click', () => openReader(entry.date));
      grid.append(card);
    }
    section.append(grid);
    return section;
  }));
}

// Splits a diary file into its "## " sections in order, so the reader shows everything, including
// headings that were added by hand in Obsidian.
function readMarkdown(markdown) {
  const text = markdown.replace(/\r\n/g, '\n');
  const match = text.match(/^---\n([\s\S]*?)\n---(?:\n|$)/);
  const front = match ? match[1] : '', body = match ? text.slice(match[0].length) : text;
  const tags = [];
  const lines = front.split('\n'), at = lines.findIndex(line => line.startsWith('tags:'));
  if (at >= 0) {
    const value = lines[at].slice(5).trim();
    if (value.startsWith('[')) tags.push(...value.slice(1, -1).split(',').map(item => item.trim().replace(/^(['"])(.*)\1$/, '$2')));
    else if (value) tags.push(value.replace(/^(['"])(.*)\1$/, '$2'));
    else for (let i = at + 1; i < lines.length && /^(\s+\S|-\s)/.test(lines[i]); i++) { const item = lines[i].match(/^\s*-\s+(.*)$/); if (item) tags.push(item[1].trim().replace(/^(['"])(.*)\1$/, '$2')); }
  }
  const blocks = [];
  let current = {title: null, lines: []};
  for (const line of body.split('\n')) {
    if (line.startsWith('## ')) { blocks.push(current); current = {title: line.slice(3).trim(), lines: []}; }
    else current.lines.push(line);
  }
  blocks.push(current);
  return {
    tags: cleanTags(tags),
    blocks: blocks.map(block => ({title: block.title, text: (block.title ? block.lines : block.lines.filter(line => !/^# /.test(line))).join('\n').trim()})).filter(block => block.text),
  };
}

function checklistView(text) {
  const list = el('ul');
  for (const line of text.split('\n').filter(line => line.trim())) {
    const box = line.match(/^\s*[-*+]\s+\[([ xX])\]\s+(.*)$/), bullet = line.match(/^\s*(?:[-*+]|\d+\.)\s+(.*)$/);
    const done = box && box[1] !== ' ';
    const item = el('li', done ? 'done' : '');
    item.append(el('span', '', box ? (done ? '☑' : '☐') : '•'), el('span', '', box ? box[2] : bullet ? bullet[1] : line.trim()));
    list.append(item);
  }
  return list;
}

async function openReader(day) {
  const body = $('reader-body');
  const header = el('header');
  const meta = el('div');
  const title = el('div', '', weekday(day) + '요일' + (day === data.today ? ' · 오늘' : ''));
  title.id = 'reader-title';
  meta.append(el('div', 'ym', day.slice(0, 4) + ' / ' + day.slice(5, 7)), title);
  const close = el('button', 'btn ghost small close', '닫기 ✕');
  close.type = 'button';
  close.addEventListener('click', () => $('reader').close());
  header.append(el('span', 'num', String(+day.slice(8))), meta, close);
  const content = el('div');
  content.append(el('p', 'reader-note', '불러오는 중…'));
  const footer = el('footer');
  const open = el('button', 'linkish', '이 날짜 펼치기 →');
  open.type = 'button';
  open.addEventListener('click', () => { $('reader').close(); go(day); scrollTo({top: 0, behavior: 'smooth'}); });
  const raw = el('a', '', 'Markdown 원문');
  raw.href = `${BASE}?date=${day}&format=md`;
  raw.target = '_blank';
  raw.rel = 'noopener';
  footer.append(open, el('span', 'spacer'), raw);
  body.replaceChildren(header, content, footer);
  if (!$('reader').open) $('reader').showModal();
  // Bodies load on each open so Obsidian edits show up.
  try {
    const response = await fetch(`${BASE}?date=${day}&format=md`);
    if (response.status === 401 && !DEMO) throw Error('로그인이 만료되었어요. 새 탭에서 /admin에 로그인해 주세요.');
    if (!response.ok) throw Error('일기를 불러오지 못했어요. 다시 열어 주세요.');
    const {tags, blocks} = readMarkdown(await response.text());
    const parts = [];
    for (const block of blocks) {
      if (block.title === '한 줄 요약') { parts.push(el('p', 'sumline', block.text)); continue; }
      if (block.title) parts.push(el('h4', '', block.title));
      parts.push(block.title === '내일 할 일' ? checklistView(block.text) : el('p', '', block.text));
    }
    if (!parts.length) parts.push(el('p', 'reader-note', '아직 내용이 없어요.'));
    if (tags.length) parts.push(el('p', 'reader-tags', tags.map(tag => '#' + tag).join(' ')));
    content.replaceChildren(...parts);
  } catch (error) {
    content.replaceChildren(el('p', 'reader-note', error.message));
  }
}

/* ── navigation ─────────────────────────────── */
function setTab(tab) {
  $('spread').dataset.tab = tab;
  $('tab-chat').setAttribute('aria-selected', String(tab === 'chat'));
  $('tab-page').setAttribute('aria-selected', String(tab === 'page'));
}

function show(next) {
  data = next;
  date = data.date;
  saved = baseline();
  work = clone(saved);
  draftKeys = new Set();
  saveError = '';
  readyShown = false;
  retry = null;
  renderHeader();
  $('log').replaceChildren();
  $('input').value = '';
  setBusy(false);
  $('retry').hidden = true;
  const chatting = data.messages.length > 0;
  $('intro').hidden = chatting;
  $('conversation').hidden = !chatting;
  for (const message of data.messages) addMessage(message.role, message.text, message.at);
  if (!DEMO && chatting && data.messages.at(-1).role === 'user') fail(Error('마지막 메시지에 아직 답을 받지 못했어요.'), () => requestReply());
  countInput();
  renderStrip();
  renderTags();
  renderSections();
  updateState();
  renderArchive();
}

async function go(day) {
  if (!day || !data || day === date || day > data.today) return;
  if (busy || saving) { toast(busy ? 'AI 응답을 기다린 뒤 이동해 주세요.' : '저장이 끝난 뒤 이동해 주세요.'); return; }
  if (unsavedInput() && !confirm('저장하지 않은 내용이 있어요. 다른 날짜로 이동할까요?')) { $('date').value = date; return; }
  const token = ++loadToken;
  try {
    const next = await fetchDay(day);
    if (!next || token !== loadToken) return;
    show(next);
    history.replaceState(null, '', BASE + '?date=' + date);
  } catch {
    toast('일기를 불러오지 못했어요.');
  }
}

let toastTimer;
function toast(message) {
  const box = $('toast');
  box.textContent = message;
  box.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove('show'), 1800);
}

lockDemoControls();

$('start').addEventListener('click', () => { showConversation(); requestReply(); });
$('send').addEventListener('click', send);
$('draft').addEventListener('click', makeDraft);
$('retry').addEventListener('click', () => retry?.());
$('save').addEventListener('click', save);
$('discard').addEventListener('click', discard);
for (const button of document.querySelectorAll('[data-manual]')) button.addEventListener('click', writeDirectly);
$('input').addEventListener('input', countInput);
// Enter is left alone for line breaks and Korean IME composition; Ctrl/Cmd+Enter sends.
$('input').addEventListener('keydown', event => { if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !event.isComposing) { event.preventDefault(); send(); } });
$('tag-input').addEventListener('keydown', event => {
  if (event.isComposing) return;
  if (event.key === 'Enter' || event.key === ',') { event.preventDefault(); addTag(); }
  else if (event.key === 'Backspace' && !event.target.value && work.tags.length) { work.tags = work.tags.slice(0, -1); renderTags(); edited('tags'); $('tag-input').focus(); }
});
$('tag-input').addEventListener('blur', () => { if ($('tag-input').value.trim()) addTag(); });
$('prev').addEventListener('click', () => date && go(shift(date, -1)));
$('next').addEventListener('click', () => date && go(shift(date, 1)));
$('go-today').addEventListener('click', () => data && go(data.today));
$('current').addEventListener('click', () => { try { $('date').showPicker(); } catch { $('date').focus(); } });
$('date').addEventListener('change', () => { if ($('date').value) go($('date').value); });
$('tab-chat').addEventListener('click', () => setTab('chat'));
$('tab-page').addEventListener('click', () => setTab('page'));
$('q').addEventListener('input', () => data && renderArchive());
$('reader').addEventListener('click', event => { if (event.target === $('reader')) $('reader').close(); });
addEventListener('keydown', event => {
  if (!date || event.altKey || event.ctrlKey || event.metaKey || $('reader').open || event.target.closest('input,textarea,select,dialog,[contenteditable]')) return;
  if (event.key === 'ArrowLeft') go(shift(date, -1));
  if (event.key === 'ArrowRight' && date < data.today) go(shift(date, 1));
});
addEventListener('resize', () => data && renderStrip());
addEventListener('beforeunload', event => { if (unsavedInput()) event.preventDefault(); });

try {
  const first = await fetchDay(new URLSearchParams(location.search).get('date'));
  if (first) show(first);
} catch {
  setStatus('일기를 불러오지 못했어요. 새로고침해 주세요.', true);
  $('page-hint').textContent = '일기를 불러오지 못했어요.';
}
