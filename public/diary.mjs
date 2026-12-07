import {BASE, DEMO, lockDemoControls} from './diary-demo.mjs';
const $ = id => document.getElementById(id);
const REQUEST_LIMIT = 7900; // Caddy rejects bodies over 8KB before they reach the app.
const POLL_MS = 1500, POLL_LIMIT = 100;
const encoder = new TextEncoder();
const bytes = text => encoder.encode(text).length;
const list = text => text.split(',').map(item => item.trim()).filter(Boolean);
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

let data, busy = false, dirty = false, retry = null;
const requested = new URLSearchParams(location.search).get('date');

function setStatus(id, message, isError = false) {
  const status = $(id);
  status.textContent = message;
  status.className = isError ? 'error' : 'muted';
}

function withinLimit(text, extra) {
  return bytes(text) <= data.limit && bytes(JSON.stringify({date: data.date, text, ...extra})) <= REQUEST_LIMIT;
}

function showCount(element, text, extra) {
  const ok = withinLimit(text, extra);
  element.textContent = `약 ${Math.ceil(bytes(text) / 3).toLocaleString('ko-KR')} / 2,300자` + (ok ? '' : ' · 너무 깁니다');
  element.className = 'count ' + (ok ? 'muted' : 'error');
  return ok;
}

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

function setBusy(value, message = '') {
  busy = value;
  for (const id of ['start', 'send', 'draft', 'retry']) $(id).disabled = DEMO || value;
  setStatus('chat-status', DEMO ? '체험 모드에서는 저장·AI 대화가 꺼져 있어요.' : message);
  if (value) $('retry').hidden = true;
}

function fail(error, action) {
  setBusy(false);
  setStatus('chat-status', error.message, true);
  retry = action;
  $('retry').hidden = !action;
}

function addMessage(role, text) {
  const item = document.createElement('div');
  item.className = 'message ' + role;
  item.textContent = text;
  $('log').append(item);
  item.scrollIntoView({block: 'nearest'});
}

function showConversation() {
  $('intro').hidden = true;
  $('conversation').hidden = false;
}

async function requestReply(text) {
  if (DEMO) return;
  setBusy(true, '질문을 생각하고 있어요…');
  try {
    const started = await post({date: data.date, action: 'chat', ...(text === undefined ? {} : {text})});
    const result = await poll(started.job);
    addMessage('assistant', result.message);
    setBusy(false, result.readyForDraft ? '이야기가 충분히 모인 것 같아요. 더 말해도 되고, 일기로 정리해도 좋아요.' : '');
    $('input').focus();
  } catch (error) {
    // The user's text is already stored once the POST succeeds, so retry only asks for a reply.
    fail(error, () => requestReply());
  }
}

async function send() {
  if (DEMO) return;
  const text = $('input').value.trim();
  if (busy || !text || !showCount($('input-count'), text, {action: 'chat'})) return;
  setBusy(true, '보내는 중…');
  addMessage('user', text);
  $('input').value = '';
  showCount($('input-count'), '', {action: 'chat'});
  try {
    const started = await post({date: data.date, action: 'chat', text});
    setBusy(true, '질문을 생각하고 있어요…');
    const result = await poll(started.job);
    addMessage('assistant', result.message);
    setBusy(false, result.readyForDraft ? '이야기가 충분히 모인 것 같아요. 더 말해도 되고, 일기로 정리해도 좋아요.' : '');
    $('input').focus();
  } catch (error) {
    if (error.message.includes('AI 응답')) fail(error, () => requestReply());
    else {
      // Not stored on the server: put the text back so nothing is lost.
      $('log').lastElementChild?.remove();
      $('input').value = text;
      showCount($('input-count'), text, {action: 'chat'});
      fail(error, null);
    }
  }
}

function openEditor(draft) {
  const source = draft || {};
  $('tags').value = [...new Set([...data.meta.tags, ...(source.tags || [])])].filter(tag => tag !== 'diary').join(', ');
  $('fields').replaceChildren(...data.fields.flatMap(field => {
    const label = document.createElement('label');
    label.htmlFor = 'field-' + field.id;
    label.textContent = field.title;
    const input = document.createElement('textarea');
    input.id = 'field-' + field.id;
    input.className = 'section-text';
    // An empty draft section must not wipe text that is already in the file.
    input.value = source.sections?.[field.id]?.trim() || data.sections[field.id] || '';
    const count = document.createElement('div');
    const update = () => showCount(count, input.value, {section: field.id});
    input.addEventListener('input', () => { dirty = true; update(); });
    update();
    return [label, input, count];
  }));
  lockDemoControls();
  $('editor').hidden = false;
  dirty = Boolean(draft);
  setStatus('save-status', '');
  $('editor').scrollIntoView({block: 'start'});
  $('editor-heading').tabIndex = -1;
  $('editor-heading').focus({preventScroll: true});
}

async function makeDraft() {
  if (DEMO) return;
  if (busy) return;
  setBusy(true, '대화를 일기로 정리하고 있어요…');
  try {
    const started = await post({date: data.date, action: 'draft'});
    const draft = await poll(started.job);
    await reload();
    setBusy(false);
    openEditor(draft);
  } catch (error) {
    fail(error, makeDraft);
  }
}

async function saveEditor() {
  if (DEMO) return;
  const button = $('save');
  const edits = data.fields.map(field => ({section: field.id, text: $('field-' + field.id).value}));
  if (edits.some(edit => !withinLimit(edit.text, {section: edit.section}))) return setStatus('save-status', '너무 긴 항목을 줄여 주세요. 아직 저장되지 않았어요.', true);
  button.disabled = true;
  setStatus('save-status', '저장 중…');
  try {
    // One request per section keeps each body under the proxy limit.
    await post({date: data.date, tags: list($('tags').value)});
    for (const edit of edits) await post({date: data.date, ...edit});
    dirty = false;
    await reload();
    renderEntries();
    setStatus('save-status', '저장됨 · ' + new Date().toLocaleTimeString('ko-KR', {hour: '2-digit', minute: '2-digit'}));
  } catch (error) {
    setStatus('save-status', error.message + ' 입력한 내용은 이 화면에 남아 있어요.', true);
  }
  button.disabled = false;
}

function link(href, text) {
  const anchor = document.createElement('a');
  anchor.href = href;
  anchor.textContent = text;
  return anchor;
}

// Bodies load only when opened, and again on each open so Obsidian edits show up.
async function loadEntry(date, body) {
  const pre = document.createElement('pre');
  pre.textContent = '불러오는 중…';
  body.replaceChildren(pre);
  try {
    const response = await fetch(`${BASE}?date=${date}&format=md`);
    if (!response.ok) throw Error('load failed');
    pre.textContent = await response.text();
    const links = document.createElement('div');
    links.className = 'entry-links';
    const raw = link(`${BASE}?date=${date}&format=md`, 'Markdown 원문');
    raw.target = '_blank';
    raw.rel = 'noopener';
    links.append(link(BASE + '?date=' + date, '이 날짜 열기'), raw);
    body.append(links);
  } catch {
    pre.textContent = '일기를 불러오지 못했어요. 다시 펼쳐 주세요.';
  }
}

function renderEntries() {
  $('date').value = data.date;
  $('empty').hidden = data.entries.length > 0;
  $('entries').replaceChildren(...data.entries.map(({date, summary}) => {
    const entry = document.createElement('details');
    entry.className = 'entry';
    const title = document.createElement('summary');
    const day = document.createElement('span');
    day.className = 'entry-date';
    day.textContent = date;
    const line = document.createElement('span');
    line.textContent = summary || '요약 없음';
    if (!summary) line.className = 'muted';
    title.append(day, line);
    const body = document.createElement('div');
    body.className = 'entry-body';
    entry.append(title, body);
    entry.addEventListener('toggle', () => { if (entry.open) loadEntry(date, body); });
    return entry;
  }));
}

async function reload() {
  const query = new URLSearchParams({format: 'json'});
  if (requested) query.set('date', requested);
  const response = await fetch(BASE + '?' + query);
  if (response.status === 401 && !DEMO) { location.href = '/admin?next=' + encodeURIComponent(BASE); return false; }
  if (!response.ok) throw Error('load failed');
  data = await response.json();
  return true;
}

lockDemoControls();

$('start').addEventListener('click', () => { showConversation(); requestReply(); });
$('send').addEventListener('click', send);
$('draft').addEventListener('click', makeDraft);
$('save').addEventListener('click', saveEditor);
$('retry').addEventListener('click', () => retry?.());
for (const id of ['manual', 'manual-2']) $(id).addEventListener('click', () => openEditor());
$('input').addEventListener('input', () => showCount($('input-count'), $('input').value, {action: 'chat'}));
// Enter is left alone for line breaks and Korean IME composition; Ctrl/Cmd+Enter sends.
$('input').addEventListener('keydown', event => { if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !event.isComposing) { event.preventDefault(); send(); } });
$('tags').addEventListener('input', () => { dirty = true; });
$('date').addEventListener('change', () => { if ($('date').value) location.href = BASE + '?date=' + $('date').value; });
addEventListener('beforeunload', event => { if (dirty || $('input').value.trim()) event.preventDefault(); });

try {
  if (await reload()) {
    const selectedDay = new Date(data.date + 'T12:00:00+09:00');
    $('day-number').textContent = data.date.slice(8);
    $('date-month').textContent = data.date.slice(0, 4) + ' / ' + data.date.slice(5, 7);
    $('date-weekday').textContent = new Intl.DateTimeFormat('ko-KR', {weekday: 'long', timeZone: 'Asia/Seoul'}).format(selectedDay) + (data.date === data.today ? ' · 오늘' : '');
    document.title = data.date + ' · 나의 일기';
    if (data.messages.length) {
      showConversation();
      for (const message of data.messages) addMessage(message.role, message.text);
      if (!DEMO && data.messages.at(-1).role === 'user') fail(Error('마지막 메시지에 아직 답을 받지 못했어요.'), () => requestReply());
    }
    showCount($('input-count'), '', {action: 'chat'});
    renderEntries();
  }
} catch {
  setStatus('chat-status', '일기를 불러오지 못했어요. 새로고침해 주세요.', true);
}
