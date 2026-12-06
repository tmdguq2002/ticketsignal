// Pure diary/v1 Markdown handling. The .md file in the Obsidian vault is the source of truth,
// so updates touch only the named frontmatter key or section and keep everything else.
export const SECTIONS = [
  {id: 'summary', title: '한 줄 요약'},
  {id: 'events', title: '있었던 일'},
  {id: 'feelings', title: '감정'},
  {id: 'lessons', title: '배운 점'},
  {id: 'tomorrow', title: '내일 할 일'},
];
export const TEXT_BYTE_LIMIT = 7000;
const LIST_ITEMS = 20, LIST_ITEM_CHARS = 40;
const KST = 9 * 3600000;
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

export const kstDate = (now = new Date()) => new Date(now.getTime() + KST).toISOString().slice(0, 10);
const kstIso = now => new Date(now.getTime() + KST).toISOString().slice(0, 19) + '+09:00';

export function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + 'T00:00:00Z');
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

const weekday = date => WEEKDAYS[new Date(date + 'T00:00:00Z').getUTCDay()];

export function newDiary(date, now = new Date()) {
  const front = ['type: diary', 'schema: diary/v1', `date: ${date}`, `weekday: ${weekday(date)}`, 'timezone: Asia/Seoul', 'mood:', 'energy:', 'people: []', 'tags: ["diary"]', `updated: ${kstIso(now)}`].join('\n');
  const body = `# ${date} 일기\n\n` + SECTIONS.map(section => `## ${section.title}\n\n`).join('');
  return `---\n${front}\n---\n${body}`;
}

function split(markdown) {
  const text = markdown.replace(/\r\n/g, '\n');
  const match = text.match(/^---\n([\s\S]*?)\n---(?:\n|$)/);
  return match ? {front: match[1], body: text.slice(match[0].length)} : {front: '', body: text};
}
const join = ({front, body}) => `---\n${front}\n---\n${body}`;

const keyLine = (line, key) => line.startsWith(key + ':');
const isContinuation = line => /^\s+\S/.test(line) || /^-\s/.test(line);

function setKey(front, key, value) {
  const lines = front ? front.split('\n') : [];
  const index = lines.findIndex(line => keyLine(line, key));
  const rendered = value === '' ? `${key}:` : `${key}: ${value}`;
  if (index < 0) return [...lines, rendered].join('\n');
  let end = index + 1;
  // Obsidian's property editor rewrites lists as indented block sequences.
  while (end < lines.length && isContinuation(lines[end])) end++;
  lines.splice(index, end - index, rendered);
  return lines.join('\n');
}

const unquote = value => value.trim().replace(/^(['"])(.*)\1$/, '$2');

function getKey(front, key) {
  const lines = front.split('\n');
  const index = lines.findIndex(line => keyLine(line, key));
  if (index < 0) return null;
  const value = lines[index].slice(key.length + 1).trim();
  if (value.startsWith('[') && value.endsWith(']')) {
    const inner = value.slice(1, -1).trim();
    return inner ? inner.split(',').map(unquote).filter(Boolean) : [];
  }
  if (value) return unquote(value);
  const items = [];
  for (let i = index + 1; i < lines.length && isContinuation(lines[i]); i++) {
    const item = lines[i].match(/^\s*-\s+(.*)$/);
    if (item) items.push(unquote(item[1]));
  }
  return items.length ? items : null;
}

const headingOf = id => SECTIONS.find(section => section.id === id)?.title;
const isHeading = (line, title) => line.trimEnd() === `## ${title}`;

function readSection(body, title) {
  const lines = body.split('\n');
  const start = lines.findIndex(line => isHeading(line, title));
  if (start < 0) return '';
  let end = start + 1;
  while (end < lines.length && !lines[end].startsWith('## ')) end++;
  return lines.slice(start + 1, end).join('\n').trim();
}

function writeSection(body, title, text) {
  const lines = body.split('\n');
  const block = text ? ['', ...text.split('\n'), ''] : [''];
  const start = lines.findIndex(line => isHeading(line, title));
  if (start < 0) return `${body.trimEnd()}\n\n## ${title}\n${block.join('\n')}\n`;
  let end = start + 1;
  while (end < lines.length && !lines[end].startsWith('## ')) end++;
  lines.splice(start + 1, end - start - 1, ...block);
  return lines.join('\n');
}

// A pasted "## x" line would otherwise start a new section and split the answer on the next read.
const demoteHeadings = text => text.replace(/^#{1,2}(?=\s)/gm, '###');
const asChecklist = text => text.split('\n').map(line => (!line.trim() || /^\s*([-*+]|\d+\.)\s/.test(line) ? line : `- [ ] ${line.trim()}`)).join('\n');

function cleanText(id, text) {
  const cleaned = demoteHeadings(text.replace(/\r\n?/g, '\n')).trim();
  return id === 'tomorrow' ? asChecklist(cleaned) : cleaned;
}

function cleanList(items, tag) {
  const out = [];
  for (const raw of items) {
    if (typeof raw !== 'string') continue;
    const item = (tag ? raw.trim().replace(/^#+/, '').replace(/\s+/g, '-') : raw.trim()).replace(/["\\\n\r\t,\[\]]/g, '').slice(0, LIST_ITEM_CHARS);
    if (item && !out.includes(item)) out.push(item);
    if (out.length === LIST_ITEMS) break;
  }
  return out;
}

const scale = (value, max) => value === null || (Number.isInteger(value) && value >= 1 && value <= max);

// Returns {update} or {error}; nothing unvalidated reaches the file.
export function validateUpdate(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return {error: '잘못된 요청입니다.'};
  if (input.section !== undefined) {
    if (!headingOf(input.section)) return {error: '없는 항목입니다.'};
    if (typeof input.text !== 'string') return {error: '내용이 올바르지 않습니다.'};
    if (Buffer.byteLength(input.text) > TEXT_BYTE_LIMIT) return {error: '답변이 너무 깁니다. 약 2,300자까지 저장할 수 있습니다.'};
    return {update: {section: input.section, text: input.text}};
  }
  const update = {};
  if (input.mood !== undefined) { if (!scale(input.mood, 10)) return {error: '기분은 1~10 사이여야 합니다.'}; update.mood = input.mood; }
  if (input.energy !== undefined) { if (!scale(input.energy, 5)) return {error: '에너지는 1~5 사이여야 합니다.'}; update.energy = input.energy; }
  for (const key of ['people', 'tags']) {
    if (input[key] === undefined) continue;
    if (!Array.isArray(input[key])) return {error: '목록 형식이 올바르지 않습니다.'};
    update[key] = cleanList(input[key], key === 'tags');
  }
  return Object.keys(update).length ? {update} : {error: '저장할 내용이 없습니다.'};
}

const flowList = items => '[' + items.map(item => JSON.stringify(item)).join(', ') + ']';

export function applyUpdate(existing, date, update, now = new Date()) {
  const doc = split(existing ?? newDiary(date, now));
  if (update.section) doc.body = writeSection(doc.body, headingOf(update.section), cleanText(update.section, update.text));
  for (const key of ['mood', 'energy']) if (update[key] !== undefined) doc.front = setKey(doc.front, key, update[key] === null ? '' : String(update[key]));
  if (update.people) doc.front = setKey(doc.front, 'people', flowList(update.people));
  if (update.tags) doc.front = setKey(doc.front, 'tags', flowList(update.tags.includes('diary') ? update.tags : ['diary', ...update.tags]));
  doc.front = setKey(doc.front, 'updated', kstIso(now));
  return join(doc);
}

export function parseDiary(markdown) {
  const {front, body} = split(markdown);
  const number = key => { const value = Number(getKey(front, key)); return getKey(front, key) !== null && Number.isFinite(value) ? value : null; };
  const list = key => { const value = getKey(front, key); return Array.isArray(value) ? value : value ? [value] : []; };
  return {
    meta: {mood: number('mood'), energy: number('energy'), people: list('people'), tags: list('tags'), updated: getKey(front, 'updated')},
    sections: Object.fromEntries(SECTIONS.map(section => [section.id, readSection(body, section.title)])),
  };
}
