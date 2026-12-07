import {BASE, DEMO} from './diary-demo.mjs';
const $ = id => document.getElementById(id);
const canvas = $('sky'), ctx = canvas.getContext('2d');
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const COLORS = {note: '#a893f5', tag: '#f2c572', wikilink: 'rgba(200,190,255,.65)', tagLine: 'rgba(242,197,114,.28)', sequence: 'rgba(168,147,245,.2)', dim: 'rgba(255,255,255,.05)', label: '#eeecf6'};
const REST = {wikilink: 70, tag: 90, sequence: 60}, STRENGTH = {wikilink: .05, tag: .03, sequence: .012};
const REPEL = 2600, REPEL_RANGE = 320, GRAVITY = .012, DAMPING = .82, DRAG_PX = 6, MAX_LABELS = 150, LABEL_HEIGHT = 16;

let nodes = [], links = [], labelOrder = [], byId = new Map(), stars = [];
let view = {x: 0, y: 0, k: 1}, width = 0, height = 0, dpr = 1;
let alpha = 1, frame = 0, userMoved = false, selected = null, hover = null;

function setSize() {
  dpr = devicePixelRatio || 1;
  width = innerWidth;
  height = innerHeight;
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  if (!stars.length) stars = Array.from({length: 180}, () => ({x: Math.random(), y: Math.random(), r: Math.random() * 1.1 + .2, a: Math.random() * .5 + .1}));
  if (!userMoved && nodes.length) fit();
  request();
}

const toWorld = (sx, sy) => ({x: (sx - width / 2 - view.x) / view.k, y: (sy - height / 2 - view.y) / view.k});
const radius = node => node.type === 'tag' ? 3.5 + Math.min(node.degree, 12) * .35 : 4.5 + Math.min(node.degree, 16) * .55;

function nodeAt(sx, sy) {
  const point = toWorld(sx, sy);
  let best = null, bestDistance = Infinity;
  for (const node of nodes) {
    const distance = Math.hypot(node.x - point.x, node.y - point.y);
    const reach = radius(node) + 8 / view.k;
    if (distance < reach && distance < bestDistance) { best = node; bestDistance = distance; }
  }
  return best;
}

// Repulsion only looks at nearby grid cells, which keeps large vaults responsive.
function tick() {
  const grid = new Map(), key = (x, y) => x + ':' + y;
  for (const node of nodes) {
    const cell = key(Math.floor(node.x / REPEL_RANGE), Math.floor(node.y / REPEL_RANGE));
    if (!grid.has(cell)) grid.set(cell, []);
    grid.get(cell).push(node);
  }
  for (const node of nodes) {
    const cx = Math.floor(node.x / REPEL_RANGE), cy = Math.floor(node.y / REPEL_RANGE);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      for (const other of grid.get(key(cx + dx, cy + dy)) || []) {
        if (other === node) continue;
        const ax = node.x - other.x, ay = node.y - other.y, square = Math.max(ax * ax + ay * ay, 25);
        if (square > REPEL_RANGE * REPEL_RANGE) continue;
        const force = REPEL / square * alpha, distance = Math.sqrt(square);
        node.vx += ax / distance * force;
        node.vy += ay / distance * force;
      }
    }
    node.vx -= node.x * GRAVITY * alpha;
    node.vy -= node.y * GRAVITY * alpha;
  }
  for (const link of links) {
    const ax = link.to.x - link.from.x, ay = link.to.y - link.from.y, distance = Math.max(Math.hypot(ax, ay), 1);
    const force = (distance - REST[link.type]) * STRENGTH[link.type] * alpha;
    const fx = ax / distance * force, fy = ay / distance * force;
    link.from.vx += fx; link.from.vy += fy;
    link.to.vx -= fx; link.to.vy -= fy;
  }
  for (const node of nodes) {
    if (node.fixed) { node.vx = node.vy = 0; continue; }
    node.vx *= DAMPING; node.vy *= DAMPING;
    node.x += node.vx; node.y += node.vy;
  }
  alpha *= .985;
}

function fit() {
  if (!nodes.length) return;
  const xs = nodes.map(node => node.x), ys = nodes.map(node => node.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  view.k = Math.max(.15, Math.min(1.6, Math.min((width - 120) / Math.max(maxX - minX, 1), (height - 180) / Math.max(maxY - minY, 1))));
  view.x = -(minX + maxX) / 2 * view.k;
  view.y = -(minY + maxY) / 2 * view.k;
}

const isNear = node => !selected || node === selected || selected.neighbors.has(node);
const labelWidth = node => node.labelWidth ??= ctx.measureText(node.title).width * view.k;

function draw() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  for (const star of stars) {
    ctx.fillStyle = `rgba(255,255,255,${star.a})`;
    ctx.beginPath();
    ctx.arc(star.x * width, star.y * height, star.r, 0, 7);
    ctx.fill();
  }
  ctx.translate(width / 2 + view.x, height / 2 + view.y);
  ctx.scale(view.k, view.k);
  ctx.lineWidth = 1 / view.k;
  for (const link of links) {
    const lit = !selected || link.from === selected || link.to === selected;
    ctx.strokeStyle = !lit ? COLORS.dim : link.type === 'tag' ? COLORS.tagLine : COLORS[link.type];
    ctx.beginPath();
    ctx.moveTo(link.from.x, link.from.y);
    ctx.lineTo(link.to.x, link.to.y);
    ctx.stroke();
  }
  const glow = nodes.length <= 500;
  for (const node of nodes) {
    ctx.globalAlpha = isNear(node) ? 1 : .18;
    const color = COLORS[node.type];
    if (glow) { ctx.shadowColor = color; ctx.shadowBlur = (node === selected ? 26 : 12) * view.k; }
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(node.x, node.y, radius(node), 0, 7);
    ctx.fill();
  }
  ctx.shadowBlur = 0;
  ctx.font = `${12 / view.k}px system-ui,'Apple SD Gothic Neo','Malgun Gothic',sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.label;
  // Labels are placed busiest-first and skipped when they would overlap one already drawn.
  const placed = [];
  const place = (node, forced) => {
    const x = node.x * view.k, y = (node.y + radius(node)) * view.k + 14;
    const half = labelWidth(node) / 2 + 3;
    if (!forced && (placed.length >= MAX_LABELS || placed.some(box => x - half < box.x + box.half && x + half > box.x - box.half && Math.abs(y - box.y) < LABEL_HEIGHT))) return;
    placed.push({x, y, half});
    ctx.globalAlpha = forced ? 1 : .75;
    ctx.fillText(node.title, node.x, node.y + radius(node) + 14 / view.k);
  };
  const forced = [selected, hover, ...(selected ? selected.neighbors : [])].filter(Boolean);
  for (const node of new Set(forced)) place(node, true);
  if (!selected) for (const node of labelOrder) if (node !== hover) place(node, false);
  ctx.globalAlpha = 1;
  if (hover?.summary && hover !== selected) {
    ctx.fillStyle = COLORS.label;
    ctx.fillText(hover.summary.length > 40 ? hover.summary.slice(0, 40) + '…' : hover.summary, hover.x, hover.y - radius(hover) - 8 / view.k);
  }
}

function loop() {
  frame = 0;
  if (alpha > .02) { tick(); if (!userMoved) fit(); request(); }
  draw();
}
function request() { if (!frame) frame = requestAnimationFrame(loop); }
function reheat(value = .4) { alpha = Math.max(alpha, value); request(); }

// --- Note panel ---
function inline(parent, text) {
  const pattern = /(!?\[\[[^\]\n]+\]\]|\*\*[^*\n]+\*\*|`[^`\n]+`)/g;
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    parent.append(text.slice(last, match.index));
    last = match.index + match[0].length;
    const token = match[0];
    if (token.startsWith('**')) {
      const strong = document.createElement('strong');
      strong.textContent = token.slice(2, -2);
      parent.append(strong);
    } else if (token.startsWith('`')) {
      const code = document.createElement('code');
      code.textContent = token.slice(1, -1);
      parent.append(code);
    } else {
      const [target, alias] = token.replace(/^!?\[\[|\]\]$/g, '').split('|');
      const name = target.split('#')[0].trim().toLowerCase();
      const linked = nodes.find(node => node.type === 'note' && (node.title.toLowerCase() === name || node.id.replace(/\.md$/i, '').toLowerCase() === name));
      if (linked) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'wikilink';
        button.textContent = alias || target;
        button.addEventListener('click', () => select(linked, true));
        parent.append(button);
      } else parent.append(alias || target);
    }
  }
  parent.append(text.slice(last));
}

// DOM nodes only, never innerHTML: note text is always shown as text.
function renderNote(text, container) {
  const body = text.replace(/\r\n/g, '\n').replace(/^---\n[\s\S]*?\n---(?:\n|$)/, '');
  let list = null, fence = null;
  container.replaceChildren();
  for (const line of body.split('\n')) {
    if (line.startsWith('```')) {
      if (fence) fence = null;
      else { fence = document.createElement('pre'); container.append(fence); }
      list = null;
      continue;
    }
    if (fence) { fence.textContent += line + '\n'; continue; }
    const item = line.match(/^\s*[-*+]\s+(.*)$/);
    if (item) {
      if (!list) { list = document.createElement('ul'); container.append(list); }
      const li = document.createElement('li');
      const task = item[1].match(/^\[( |x|X)\]\s*(.*)$/);
      if (task) {
        li.className = 'task';
        const box = document.createElement('input');
        box.type = 'checkbox';
        box.disabled = true;
        box.checked = task[1] !== ' ';
        li.append(box, ' ');
        inline(li, task[2]);
      } else inline(li, item[1]);
      list.append(li);
      continue;
    }
    list = null;
    if (!line.trim()) continue;
    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    let element;
    if (heading) {
      element = document.createElement('h' + Math.min(heading[1].length + 2, 6));
      inline(element, heading[2]);
    } else if (line.startsWith('> ')) {
      element = document.createElement('blockquote');
      inline(element, line.slice(2));
    } else {
      element = document.createElement('p');
      inline(element, line);
    }
    container.append(element);
  }
}

let openId = null;
async function select(node, moveFocus = false) {
  selected = node;
  request();
  if (!node) { $('panel').hidden = true; openId = null; return; }
  openId = node.id;
  $('panel').hidden = false;
  $('panel-title').textContent = node.title;
  const content = $('content'), links = $('panel-links');
  links.replaceChildren();
  if (moveFocus) $('panel-title').focus();
  if (node.type === 'tag') {
    const list = document.createElement('ul');
    for (const note of [...node.neighbors].sort((a, b) => b.title.localeCompare(a.title))) {
      const li = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = note.title + (note.summary ? ' · ' + note.summary : '');
      button.addEventListener('click', () => select(note, true));
      li.append(button);
      list.append(li);
    }
    content.replaceChildren(list);
    return;
  }
  content.textContent = '불러오는 중…';
  try {
    const response = await fetch(BASE + '/graph?format=note&id=' + encodeURIComponent(node.id));
    if (response.status === 401 && !DEMO) { location.href = '/admin?next=' + encodeURIComponent(BASE + '/graph'); return; }
    if (!response.ok) throw Error('load failed');
    const {text} = await response.json();
    if (openId !== node.id) return; // Another note was opened while this one loaded.
    renderNote(text, content);
    const date = node.id.match(/^Diary\/(\d{4}-\d{2}-\d{2})\.md$/)?.[1];
    if (date) {
      const open = document.createElement('a');
      open.href = BASE + '?date=' + date;
      open.textContent = '이 날짜 열기';
      links.append(open);
    }
  } catch {
    if (openId === node.id) content.textContent = '노트를 불러오지 못했어요. 다시 눌러 주세요.';
  }
}

// --- Input ---
const pointers = new Map();
let gesture = null;

function zoomAt(sx, sy, factor) {
  const k = Math.max(.1, Math.min(5, view.k * factor));
  const point = toWorld(sx, sy);
  view.k = k;
  view.x = sx - width / 2 - point.x * k;
  view.y = sy - height / 2 - point.y * k;
  userMoved = true;
  request();
}

canvas.addEventListener('pointerdown', event => {
  canvas.setPointerCapture(event.pointerId);
  pointers.set(event.pointerId, {x: event.clientX, y: event.clientY});
  if (pointers.size === 2) {
    if (gesture?.node) gesture.node.fixed = false;
    const [a, b] = [...pointers.values()];
    gesture = {pinch: Math.hypot(a.x - b.x, a.y - b.y), moved: DRAG_PX};
    return;
  }
  const node = nodeAt(event.clientX, event.clientY);
  if (node) node.fixed = true;
  gesture = {node, startX: event.clientX, startY: event.clientY, viewX: view.x, viewY: view.y, moved: 0};
  canvas.classList.add('grabbing');
});

canvas.addEventListener('pointermove', event => {
  if (pointers.has(event.pointerId)) pointers.set(event.pointerId, {x: event.clientX, y: event.clientY});
  if (!gesture) {
    const node = nodeAt(event.clientX, event.clientY);
    if (node !== hover) { hover = node; canvas.classList.toggle('over', Boolean(node)); request(); }
    return;
  }
  if (gesture.pinch && pointers.size === 2) {
    const [a, b] = [...pointers.values()], distance = Math.hypot(a.x - b.x, a.y - b.y);
    zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, distance / gesture.pinch);
    gesture.pinch = distance;
    return;
  }
  if (gesture.pinch) return;
  gesture.moved = Math.max(gesture.moved, Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY));
  if (gesture.moved < DRAG_PX) return;
  userMoved = true;
  if (gesture.node) {
    const point = toWorld(event.clientX, event.clientY);
    gesture.node.x = point.x;
    gesture.node.y = point.y;
    reheat(.25);
  } else {
    view.x = gesture.viewX + event.clientX - gesture.startX;
    view.y = gesture.viewY + event.clientY - gesture.startY;
    request();
  }
});

function endPointer(event) {
  pointers.delete(event.pointerId);
  canvas.classList.remove('grabbing');
  if (!gesture || pointers.size) { if (!pointers.size) gesture = null; return; }
  if (gesture.node) gesture.node.fixed = false;
  if (event.type === 'pointerup' && gesture.moved < DRAG_PX && !gesture.pinch) select(gesture.node);
  gesture = null;
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('wheel', event => { event.preventDefault(); zoomAt(event.clientX, event.clientY, Math.exp(-event.deltaY * .0015)); }, {passive: false});
$('close').addEventListener('click', () => select(null));
addEventListener('keydown', event => { if (event.key === 'Escape') select(null); });
addEventListener('resize', setSize);

// --- Start ---
function load({nodes: rawNodes, links: rawLinks}) {
  byId = new Map();
  nodes = rawNodes.map((node, index) => {
    // A golden-angle spiral gives a stable, evenly spread starting layout.
    const angle = index * 2.39996, distance = 18 * Math.sqrt(index + 1);
    const item = {...node, x: Math.cos(angle) * distance, y: Math.sin(angle) * distance, vx: 0, vy: 0, degree: 0, neighbors: new Set()};
    byId.set(node.id, item);
    return item;
  });
  links = rawLinks.map(link => ({from: byId.get(link.source), to: byId.get(link.target), type: link.type})).filter(link => link.from && link.to);
  for (const {from, to} of links) {
    from.degree++; to.degree++;
    from.neighbors.add(to); to.neighbors.add(from);
  }
  labelOrder = [...nodes].sort((a, b) => b.degree - a.degree);
  const notes = nodes.filter(node => node.type === 'note');
  $('counts').textContent = notes.length ? `노트 ${notes.length}개 · 태그 ${nodes.length - notes.length}개 · 연결 ${links.length}개` : '볼트에 노트가 아직 없습니다.';
  $('list').replaceChildren(...[...notes].sort((a, b) => b.title.localeCompare(a.title)).concat(nodes.filter(node => node.type === 'tag')).map(node => {
    const li = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = node.title;
    button.addEventListener('click', () => select(node, true));
    li.append(button);
    return li;
  }));
  if (REDUCED) { for (let i = 0; i < 300; i++) tick(); alpha = 0; }
  setSize();
  request();
}

try {
  const response = await fetch(BASE + '/graph?format=json');
  if (response.status === 401 && !DEMO) location.href = '/admin?next=' + encodeURIComponent(BASE + '/graph');
  else if (!response.ok) throw Error('load failed');
  else load(await response.json());
} catch {
  $('counts').textContent = '그래프를 불러오지 못했어요. 새로고침해 주세요.';
}
