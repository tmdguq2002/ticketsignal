import test from 'node:test';
import assert from 'node:assert/strict';
import {SECTIONS,TEXT_BYTE_LIMIT,applyUpdate,kstDate,newDiary,parseDiary,validDate,validateUpdate} from '../server/diary-format.mjs';

const now = new Date('2026-11-07T05:00:00Z');
const date = '2026-11-07';

test('new diary follows the fixed diary/v1 schema in KST', () => {
  const md = newDiary(date, now);
  assert.match(md, /^---\ntype: diary\nschema: diary\/v1\ndate: 2026-11-07\nweekday: 토\ntimezone: Asia\/Seoul\n/);
  assert.match(md, /updated: 2026-11-07T14:00:00\+09:00\n---\n# 2026-11-07 일기\n/);
  for (const section of SECTIONS) assert.ok(md.includes(`## ${section.title}\n`));
});

test('KST date rolls over at 15:00 UTC', () => {
  assert.equal(kstDate(new Date('2026-11-07T14:59:59Z')), '2026-11-07');
  assert.equal(kstDate(new Date('2026-11-07T15:00:00Z')), '2026-11-08');
});

test('date validation rejects traversal and impossible dates', () => {
  assert.ok(validDate(date));
  for (const bad of ['../../etc/passwd', '2026-02-30', '2026-13-01', '2026-11-07.md', '', null, 20261107]) assert.equal(validDate(bad), false);
});

test('section save replaces only that section', () => {
  let md = applyUpdate(null, date, {section: 'summary', text: '좋은 날'}, now);
  md = applyUpdate(md, date, {section: 'events', text: '첫 줄\n\n둘째 줄'}, now);
  md = applyUpdate(md, date, {section: 'summary', text: '더 좋은 날'}, now);
  const {sections} = parseDiary(md);
  assert.equal(sections.summary, '더 좋은 날');
  assert.equal(sections.events, '첫 줄\n\n둘째 줄');
  assert.equal(sections.feelings, '');
  assert.equal(md.match(/## 한 줄 요약/g).length, 1);
});

test('edits made in Obsidian survive a save', () => {
  const edited = applyUpdate(null, date, {section: 'summary', text: 'a'}, now)
    .replace('tags: ["diary"]', 'tags:\n  - diary\n  - 여행\nlocation: 부산')
    .replace('# 2026-11-07 일기\n', '# 2026-11-07 일기\n\n![[photo.png]]\n') + '\n## 내 메모\n\n직접 쓴 내용\n';
  const md = applyUpdate(edited, date, {section: 'feelings', text: '편안함'}, now);
  assert.ok(md.includes('location: 부산'));
  assert.ok(md.includes('![[photo.png]]'));
  assert.ok(md.includes('## 내 메모\n\n직접 쓴 내용'));
  assert.deepEqual(parseDiary(md).meta.tags, ['diary', '여행']);
});

test('saving tags replaces a block list without leaving orphan lines', () => {
  const edited = newDiary(date, now).replace('tags: ["diary"]', 'tags:\n  - diary\n  - 여행');
  const md = applyUpdate(edited, date, {tags: ['음악']}, now);
  assert.ok(md.includes('tags: ["diary", "음악"]\n'));
  assert.ok(!md.includes('- 여행'));
});

test('Windows line endings do not break section parsing', () => {
  const md = applyUpdate(null, date, {section: 'summary', text: '요약'}, now).replace(/\n/g, '\r\n');
  const saved = applyUpdate(md, date, {section: 'events', text: '일\r\n정'}, now);
  assert.ok(!saved.includes('\r'));
  assert.equal(parseDiary(saved).sections.summary, '요약');
  assert.equal(parseDiary(saved).sections.events, '일\n정');
});

test('a heading typed in an answer cannot create a new section', () => {
  const md = applyUpdate(null, date, {section: 'events', text: '시작\n## 감정\n# 큰 제목\n끝'}, now);
  const {sections} = parseDiary(md);
  assert.equal(sections.events, '시작\n### 감정\n### 큰 제목\n끝');
  assert.equal(sections.feelings, '');
});

test('tomorrow lines become checkboxes idempotently', () => {
  const first = applyUpdate(null, date, {section: 'tomorrow', text: '운동\n- [x] 끝낸 일\n\n1. 번호'}, now);
  assert.equal(parseDiary(first).sections.tomorrow, '- [ ] 운동\n- [x] 끝낸 일\n\n1. 번호');
  const second = applyUpdate(first, date, {section: 'tomorrow', text: parseDiary(first).sections.tomorrow}, now);
  assert.equal(parseDiary(second).sections.tomorrow, parseDiary(first).sections.tomorrow);
});

test('metadata round-trips, and list input cannot inject YAML', () => {
  const {update} = validateUpdate({mood: 7, energy: 3, people: [' 민수 ', '민수', 'a"\nb: c'], tags: ['#음악 감상']});
  const md = applyUpdate(null, date, update, now);
  const {meta} = parseDiary(md);
  assert.equal(meta.mood, 7);
  assert.equal(meta.energy, 3);
  assert.deepEqual(meta.people, ['민수', 'ab: c']);
  assert.deepEqual(meta.tags, ['diary', '음악-감상']);
  assert.equal(md.split('\n').filter(line => line === '---').length, 2);
});

test('clearing mood leaves an empty key, not the text null', () => {
  const md = applyUpdate(applyUpdate(null, date, {mood: 7}, now), date, {mood: null}, now);
  assert.ok(md.includes('\nmood:\n'));
  assert.equal(parseDiary(md).meta.mood, null);
});

test('update validation rejects bad input', () => {
  for (const bad of [null, [], {}, {section: 'nope', text: 'x'}, {section: 'summary'}, {section: 'summary', text: 1}, {mood: 0}, {mood: 11}, {mood: 1.5}, {energy: 6}, {people: 'x'}]) assert.ok(validateUpdate(bad).error, JSON.stringify(bad));
  assert.ok(validateUpdate({section: 'summary', text: '가'.repeat(Math.floor(TEXT_BYTE_LIMIT / 3) + 1)}).error);
  assert.ok(validateUpdate({section: 'summary', text: '가'.repeat(2300)}).update);
});
