import {BASE, DEMO} from './diary-demo.mjs';
import {LOTS, MAP_H, MAP_W, ROADS, SPARE_LOTS, TILE, TIME_LABEL} from './smallville-world.mjs';

const $ = id => document.getElementById(id);
const canvas = $('town'), ctx = canvas.getContext('2d');
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const WORLD_W = MAP_W * TILE, WORLD_H = MAP_H * TILE;
const DAY_START = 7 * 60, DAY_END = 24 * 60;
const SLOT = {morning: 8 * 60, noon: 12 * 60, afternoon: 15 * 60, evening: 19 * 60, night: 21 * 60 + 30};
const LINE_MIN = 25, WALK = 0.7, LEAVE = 80, SPEEDS = [0.5, 1, 2, 4];
const ROOMLESS = new Set(['park', 'station', 'river']);

let town = {places: [], characters: [], days: []}, pending = [], building = null, failed = [], raw = '';
let dayIndex = -1, places = new Map(), characters = new Map();
let view = {x: 0, y: 0, k: 1}, width = 0, height = 0, dpr = 1, userMoved = false;
let clock = DAY_START, playing = !REDUCED, speedIndex = 1, last = performance.now();
let terrain = document.createElement('canvas'), walk = new Uint8Array(MAP_W * MAP_H);
let agents = [], schedule = [], hover = null, selected = null, construction = null, time = 0;

// ---------- small helpers ----------
const hash = text => { let h = 2166136261; for (const c of text) h = Math.imul(h ^ c.codePointAt(0), 16777619); return h >>> 0; };
const rng = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (list, n) => list[n % list.length];
const short = name => name.length <= 2 ? name : name.slice(0, 2);
const hhmm = minutes => `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(Math.floor(minutes % 60)).padStart(2, '0')}`;
const dateLabel = date => { const d = new Date(date + 'T00:00:00Z'); return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 (${'일월화수목금토'[d.getUTCDay()]})`; };
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) if (key === 'on') for (const [type, fn] of Object.entries(value)) node.addEventListener(type, fn); else if (key === 'class') node.className = value; else node.setAttribute(key, value);
  for (const child of children.flat()) if (child !== null && child !== undefined && child !== false) node.append(child.nodeType ? child : String(child));
  return node;
}
const currentDay = () => town.days[dayIndex] || null;
const currentDate = () => currentDay()?.date || '9999-12-31';
const builtPlaces = () => town.places.filter(place => place.lot !== null && place.born <= currentDate());

// ---------- terrain ----------
let g;
const r = (x, y, w, h, color) => { g.fillStyle = color; g.fillRect(x, y, w, h); };
const inRect = (tx, ty, rect, pad = 0) => tx >= rect.x - pad && tx < rect.x + rect.w + pad && ty >= rect.y - pad && ty < rect.y + rect.h + pad;
const onRoad = (tx, ty, pad = 0) => ROADS.some(road => inRect(tx, ty, road, pad));
const inLot = (tx, ty, pad = 0) => LOTS.some(lot => inRect(tx, ty, lot, pad));
const doorOf = lot => ({x: lot.x + Math.floor(lot.w / 2) - 1, y: lot.y >= 33 ? lot.y : lot.y + lot.h - 1});
const setWalk = (tx, ty, value) => { if (tx >= 0 && ty >= 0 && tx < MAP_W && ty < MAP_H) walk[ty * MAP_W + tx] = value; };

function tree(px, py) {
  r(px + 6, py + 10, 4, 6, '#7a4b2a');
  r(px + 2, py + 2, 12, 9, '#3f8f3a'); r(px + 1, py + 4, 14, 5, '#3f8f3a'); r(px + 4, py, 8, 2, '#3f8f3a');
  r(px + 4, py + 2, 4, 3, '#5fb24f'); r(px + 3, py + 9, 10, 2, '#2e6e2d');
}
function table(x, y, w, h) { r(x, y + 1, w, h, '#7d4e2a'); r(x, y, w, h - 1, '#a0673a'); }
function chair(x, y, color = '#c98b4e') { r(x, y, 5, 5, color); r(x, y, 5, 2, 'rgba(0,0,0,.18)'); }
function plant(x, y) { r(x + 1, y + 5, 5, 4, '#b5651d'); r(x, y, 7, 5, '#3f9d4a'); r(x + 2, y - 2, 3, 3, '#58b85f'); }
function shelf(x, y, w) { r(x, y, w, 8, '#8a5a33'); for (let i = 1; i < w - 2; i += 3) r(x + i, y + 1, 2, 5, pick(['#e15b5b', '#4f8fdd', '#ffd34d', '#4caf7a', '#8e6bd1'], i)); }
function desk(x, y) { r(x, y + 5, 14, 6, '#8b6a4f'); r(x + 3, y, 8, 6, '#2d3a4a'); r(x + 4, y + 1, 6, 4, '#7fd3ff'); chair(x + 4, y + 12, '#555b66'); }
function bed(x, y, color) { r(x, y, 14, 22, '#7d4e2a'); r(x + 1, y + 1, 12, 20, color); r(x + 2, y + 2, 10, 5, '#ffffff'); }

function floor(x, y, w, h, kind, rand) {
  const plank = (base, line) => { r(x, y, w, h, base); for (let yy = 4; yy < h; yy += 5) r(x, y + yy, w, 1, line); for (let yy = 0; yy < h; yy += 5) for (let xx = (yy / 5 % 2) * 12; xx < w; xx += 24) r(x + xx, y + yy, 1, 4, line); };
  const grid = (base, line, step = 8) => { r(x, y, w, h, base); for (let xx = 0; xx < w; xx += step) r(x + xx, y, 1, h, line); for (let yy = 0; yy < h; yy += step) r(x, y + yy, w, 1, line); };
  const checker = (a, b) => { for (let yy = 0; yy < h; yy += 8) for (let xx = 0; xx < w; xx += 8) r(x + xx, y + yy, Math.min(8, w - xx), Math.min(8, h - yy), ((xx + yy) / 8) % 2 ? a : b); };
  ({home: () => plank('#dba468', '#c48a52'), school: () => plank('#e5bd80', '#cfa46a'), study: () => plank('#c99d6e', '#b0845a'), restaurant: () => plank('#d8b48a', '#c29d73'), leisure: () => plank('#e7d3b0', '#d4bd96'),
    office: () => grid('#d3d7dc', '#bec3ca'), lab: () => grid('#a8cbe2', '#8fb4cd'), shop: () => grid('#ece5d5', '#d8d0bd', 16), cafe: () => checker('#efe3cb', '#e0cfae'),
    concert: () => r(x, y, w, h, '#4a3a5c'), wedding: () => r(x, y, w, h, '#f6f0e7'), arena: () => r(x, y, w, h, '#d89b5b')}[kind] || (() => plank('#ddd0b8', '#c9b99c')))();
  furnish(x, y, w, h, kind, rand);
}

function furnish(x, y, w, h, kind, rand) {
  const cx = x + w / 2 | 0;
  if (kind === 'home') { bed(x + 4, y + 4, '#6fa0d8'); shelf(x + w - 26, y + 2, 22); table(cx - 8, y + h / 2 | 0, 16, 10); chair(cx - 14, (y + h / 2 | 0) + 3); chair(cx + 10, (y + h / 2 | 0) + 3); plant(x + w - 10, y + h - 14); r(x + 22, y + 4, 14, 3, '#333'); }
  else if (kind === 'office') { for (let yy = y + 6; yy < y + h - 20; yy += 24) for (let xx = x + 6; xx < x + w - 16; xx += 22) desk(xx, yy); plant(x + w - 10, y + 3); shelf(x + 3, y + h - 12, 26); }
  else if (kind === 'school') { r(cx - 24, y + 2, 48, 9, '#7d5a3a'); r(cx - 22, y + 3, 44, 7, '#2f5d45'); r(cx - 12, y + 5, 10, 1, '#e8e8e8'); for (let yy = y + 18; yy < y + h - 12; yy += 14) for (let xx = x + 8; xx < x + w - 12; xx += 16) { table(xx, yy, 10, 6); chair(xx + 2, yy + 7, '#8ba0b5'); } }
  else if (kind === 'study') { shelf(x + 3, y + 2, w - 6); for (let yy = y + 14; yy < y + h - 14; yy += 22) { desk(x + 6, yy); r(x + 24, yy, 3, 6, '#ffd34d'); } plant(x + w - 10, y + h - 12); }
  else if (kind === 'cafe') { r(x + 4, y + 3, w - 8, 8, '#8a5a33'); r(x + 6, y + 4, 6, 4, '#eee'); r(x + 16, y + 4, 4, 5, '#6b3f22'); for (let i = 0; i < 3; i++) { const tx = x + 8 + (i % 2) * 34, ty = y + 22 + i * 14; if (tx + 14 < x + w && ty + 10 < y + h) { table(tx, ty, 10, 8); chair(tx - 7, ty + 2, '#e58f4e'); chair(tx + 12, ty + 2, '#e58f4e'); } } }
  else if (kind === 'restaurant') { r(x + 3, y + 3, w - 6, 7, '#7d4e2a'); for (let yy = y + 16; yy < y + h - 12; yy += 18) for (let xx = x + 8; xx < x + w - 18; xx += 28) { table(xx, yy, 14, 9); chair(xx - 6, yy + 2, '#d9534f'); chair(xx + 15, yy + 2, '#d9534f'); } }
  else if (kind === 'concert') { r(x, y, w, 20, '#7a4f2f'); r(x, y + 18, w, 2, '#5b3920'); r(cx - 1, y + 6, 2, 10, '#ccc'); r(cx - 2, y + 4, 4, 3, '#555'); r(x + 4, y + 4, 8, 12, '#222'); r(x + w - 12, y + 4, 8, 12, '#222'); for (let yy = y + 28; yy < y + h - 8; yy += 8) for (let xx = x + 6; xx < x + w - 6; xx += 7) r(xx, yy, 5, 4, pick(['#d9534f', '#c0392b', '#a83228'], xx + yy)); }
  else if (kind === 'wedding') { r(cx - 6, y, 12, h, '#c0392b'); r(cx - 20, y + 3, 40, 4, '#f4a7b9'); for (let i = -18; i <= 18; i += 6) r(cx + i, y + 2, 3, 3, pick(['#ff8fab', '#ffffff', '#ffd34d'], i + 18)); for (let yy = y + 16; yy < y + h - 10; yy += 9) { for (let xx = x + 4; xx < cx - 10; xx += 7) chair(xx, yy, '#e8e8e8'); for (let xx = cx + 10; xx < x + w - 6; xx += 7) chair(xx, yy, '#e8e8e8'); } }
  else if (kind === 'lab') { for (let xx = x + 4; xx < x + w - 10; xx += 12) { r(xx, y + 2, 9, 16, '#3b4252'); for (let yy = y + 4; yy < y + 16; yy += 3) r(xx + 2, yy, 2, 1, rand() < .5 ? '#5ef38c' : '#7fd3ff'); } for (let xx = x + 8; xx < x + w - 20; xx += 30) { r(xx, y + 34, 22, 6, '#e8eef3'); r(xx + 2, y + 26, 18, 8, '#1f2430'); r(xx + 3, y + 27, 16, 6, pick(['#7fd3ff', '#c3a6ff', '#ffd09b'], xx)); } }
  else if (kind === 'shop') { for (let yy = y + 6; yy < y + h - 12; yy += 16) for (let xx = x + 6; xx < x + w - 20; xx += 26) shelf(xx, yy, 20); r(x + w - 18, y + h - 16, 14, 8, '#8a5a33'); }
  else if (kind === 'leisure') { r(x + 4, y + 3, w / 2 - 6, h - 14, '#3c8d3a'); r(x + 6, y + 5, w / 2 - 10, h - 18, '#5cb85c'); r(x + 10, y + 14, 1, 10, '#fff'); r(x + 11, y + 14, 5, 3, '#e74c3c'); const mx = x + w / 2 + 6, my = y + h / 2 - 12; r(mx, my, 24, 24, '#256b3e'); for (let i = 0; i < 4; i++) { r(mx + 3 + i * 5, my + 2, 3, 4, '#f5f0e1'); r(mx + 3 + i * 5, my + 18, 3, 4, '#f5f0e1'); } chair(mx + 9, my - 7, '#a0673a'); chair(mx + 9, my + 26, '#a0673a'); }
  else if (kind === 'arena') { r(x + 10, y + 8, w - 20, h - 16, '#e0a96a'); g.strokeStyle = '#fff'; g.lineWidth = 1; g.strokeRect(x + 12.5, y + 10.5, w - 25, h - 21); r(cx, y + 10, 1, h - 20, '#fff'); g.beginPath(); g.arc(cx + .5, y + h / 2, 8, 0, Math.PI * 2); g.stroke(); for (let xx = x + 2; xx < x + w - 2; xx += 4) { r(xx, y + 1, 3, 4, pick(['#d9534f', '#f0a830', '#4f8fdd'], xx)); r(xx, y + h - 6, 3, 4, pick(['#d9534f', '#f0a830', '#4f8fdd'], xx + 1)); } }
  else { table(cx - 10, y + h / 2 - 5 | 0, 20, 10); plant(x + 4, y + 4); plant(x + w - 11, y + 4); }
}

function room(lot, kind, rand) {
  const X = lot.x * TILE, Y = lot.y * TILE, W = lot.w * TILE, H = lot.h * TILE, door = doorOf(lot);
  r(X + 3, Y + 4, W, H, 'rgba(0,0,0,.18)');
  floor(X + 4, Y + 12, W - 8, H - 16, kind, rand);
  const top = '#9c9488', face = '#d8d0c4', line = '#4d4339';
  r(X, Y, W, 12, face); r(X, Y, W, 3, top);
  for (let xx = X + 10; xx < X + W - 14; xx += 28) { r(xx, Y + 4, 8, 6, '#9fd3f0'); r(xx, Y + 4, 8, 1, '#ffffff'); }
  r(X, Y, 4, H, top); r(X + W - 4, Y, 4, H, top); r(X, Y + H - 4, W, 4, top);
  g.strokeStyle = line; g.lineWidth = 1; g.strokeRect(X + .5, Y + .5, W - 1, H - 1);
  const dx = door.x * TILE, dy = door.y * TILE;
  if (door.y === lot.y) { r(dx + 2, Y, 28, 12, '#c8a070'); r(dx + 2, Y, 28, 2, line); }
  else { r(dx + 2, Y + H - 4, 28, 4, '#c8a070'); r(dx + 4, Y + H, 24, 3, '#b5651d'); }
  for (let tx = lot.x; tx < lot.x + lot.w; tx++) for (let ty = lot.y; ty < lot.y + lot.h; ty++) {
    const edge = tx === lot.x || ty === lot.y || tx === lot.x + lot.w - 1 || ty === lot.y + lot.h - 1;
    setWalk(tx, ty, edge && !(ty === door.y && (tx === door.x || tx === door.x + 1)) ? 0 : 1);
  }
}

function park(lot, rand) {
  const X = lot.x * TILE, Y = lot.y * TILE, W = lot.w * TILE, H = lot.h * TILE, door = doorOf(lot);
  r(X, Y, W, H, '#a6dd74');
  for (let i = 0; i < 40; i++) r(X + rand() * W | 0, Y + rand() * H | 0, 2, 2, pick(['#ff6b6b', '#ffd34d', '#ffffff', '#c98bff'], i));
  r(X + W - 46, Y + 14, 30, 16, '#5aa9e6'); r(X + W - 42, Y + 18, 8, 2, '#8fd0ff');
  r(X + 18, Y + 50, 20, 6, '#8a5a33'); r(X + 18, Y + 56, 2, 4, '#5b3920'); r(X + 36, Y + 56, 2, 4, '#5b3920');
  tree(X + 30, Y + 16); tree(X + 46, Y + 20);
  for (let xx = X; xx < X + W; xx += 8) { if (!(Math.floor(xx / TILE) >= door.x && Math.floor(xx / TILE) <= door.x + 1)) { r(xx, Y + H - 8, 3, 8, '#8a5a33'); } r(xx, Y, 3, 8, '#8a5a33'); }
  for (let yy = Y; yy < Y + H; yy += 8) { r(X, yy, 3, 8, '#8a5a33'); r(X + W - 3, yy, 3, 8, '#8a5a33'); }
  r(X, Y + 3, W, 2, '#b07a4a'); r(X, Y, 2, H, '#b07a4a'); r(X + W - 2, Y, 2, H, '#b07a4a');
  r(X, Y + H - 5, door.x * TILE - X, 2, '#b07a4a'); r((door.x + 2) * TILE, Y + H - 5, X + W - (door.x + 2) * TILE, 2, '#b07a4a');
  for (let tx = lot.x; tx < lot.x + lot.w; tx++) for (let ty = lot.y; ty < lot.y + lot.h; ty++) {
    const edge = tx === lot.x || ty === lot.y || tx === lot.x + lot.w - 1 || ty === lot.y + lot.h - 1;
    setWalk(tx, ty, edge && !(ty === door.y && (tx === door.x || tx === door.x + 1)) ? 0 : 1);
  }
}

function station(lot) {
  const X = lot.x * TILE, Y = lot.y * TILE, W = lot.w * TILE, H = lot.h * TILE, platform = (lot.h - 2) * TILE;
  r(X, Y, W, platform, '#c9c9c9'); for (let xx = X; xx < X + W; xx += 16) r(xx, Y, 1, platform, '#b5b5b5'); r(X, Y + platform - 3, W, 3, '#ffd34d');
  r(X, Y + platform, W, H - platform, '#8d8478');
  for (let xx = X; xx < X + W; xx += 6) r(xx, Y + platform + 4, 3, 22, '#6b4a2e');
  r(X, Y + platform + 8, W, 2, '#5b5b5b'); r(X, Y + platform + 20, W, 2, '#5b5b5b');
  const tx = X + W - 120; r(tx, Y + platform + 3, 100, 24, '#2f6db5'); r(tx, Y + platform + 3, 100, 4, '#1f4f8a'); for (let xx = tx + 6; xx < tx + 94; xx += 14) r(xx, Y + platform + 9, 9, 7, '#bfe3ff'); r(tx + 2, Y + platform + 20, 96, 2, '#ffd34d');
  r(X + 8, Y + 2, 44, 20, '#b04a3a'); r(X + 8, Y + 2, 44, 4, '#8c372a'); r(X + 22, Y + 10, 16, 12, '#f2e6d0');
  for (let t = lot.x; t < lot.x + lot.w; t++) for (let ty = lot.y; ty < lot.y + lot.h; ty++) setWalk(t, ty, ty < lot.y + lot.h - 2 ? 1 : 0);
}

const islandOf = lot => ({x: lot.x + 4, y: lot.y + 2, w: 8, h: 2});
const bridgeOf = lot => ({x: lot.x + 7, y: lot.y, w: 2, h: 2});
function river(lot, rand) {
  const X = lot.x * TILE, Y = lot.y * TILE, W = lot.w * TILE, H = lot.h * TILE, island = islandOf(lot), bridge = bridgeOf(lot);
  r(X, Y, W, H, '#5aa9e6');
  for (let i = 0; i < 70; i++) r(X + rand() * (W - 6) | 0, Y + rand() * H | 0, 5, 1, '#8fd0ff');
  const ix = island.x * TILE, iy = island.y * TILE;
  r(ix - 4, iy - 2, island.w * TILE + 8, island.h * TILE + 4, '#3b7fbf');
  r(ix, iy, island.w * TILE, island.h * TILE, '#d8cdb8'); r(ix + 2, iy + 2, island.w * TILE - 4, island.h * TILE - 4, '#e8dfcc');
  for (const [dx, color] of [[6, '#7fd3ff'], [50, '#c3a6ff'], [100, '#ffd09b']]) { r(ix + dx, iy + 4, 18, 10, color); r(ix + dx + 3, iy + 1, 12, 3, color); r(ix + dx + 4, iy + 6, 10, 2, '#ffffff'); }
  r(bridge.x * TILE, Y, bridge.w * TILE, bridge.h * TILE, '#b98a55'); for (let yy = Y; yy < Y + bridge.h * TILE; yy += 4) r(bridge.x * TILE, yy, bridge.w * TILE, 1, '#8a5a33');
  for (let t = lot.x; t < lot.x + lot.w; t++) for (let ty = lot.y; ty < lot.y + lot.h; ty++) setWalk(t, ty, inRect(t, ty, island) || inRect(t, ty, bridge) ? 1 : 0);
}

function construction_(lot, rand) {
  const X = lot.x * TILE, Y = lot.y * TILE, W = lot.w * TILE, H = lot.h * TILE;
  r(X, Y, W, H, '#b08a5a'); for (let i = 0; i < 50; i++) r(X + rand() * W | 0, Y + rand() * H | 0, 3, 2, '#9a774c');
  for (let xx = X + 4; xx < X + W; xx += 14) r(xx, Y + 4, 2, H - 8, '#c0c0c0'); for (let yy = Y + 8; yy < Y + H; yy += 16) r(X + 4, yy, W - 8, 2, '#c0c0c0');
  for (const [cx, cy] of [[X + 4, Y + H - 10], [X + W - 10, Y + H - 10]]) { r(cx + 2, cy, 2, 2, '#ff8c1a'); r(cx + 1, cy + 2, 4, 3, '#ff8c1a'); r(cx, cy + 5, 6, 2, '#ff8c1a'); }
}
function emptyLot(lot, rand) {
  const X = lot.x * TILE, Y = lot.y * TILE, W = lot.w * TILE, H = lot.h * TILE;
  for (let i = 0; i < 3; i++) tree(X + 6 + (rand() * (W - 28) | 0), Y + 6 + (rand() * (H - 28) | 0));
  for (let i = 0; i < 12; i++) r(X + 4 + (rand() * (W - 8) | 0), Y + 4 + (rand() * (H - 8) | 0), 2, 2, pick(['#ff6b6b', '#ffd34d', '#ffffff', '#c98bff'], i));
  r(X + 2, Y + 2, W - 4, H - 4, 'rgba(60,110,40,.12)');
  g.setLineDash([4, 4]); g.strokeStyle = 'rgba(70,110,40,.45)'; g.strokeRect(X + 2.5, Y + 2.5, W - 5, H - 5); g.setLineDash([]);
  r(X + W / 2 - 1 | 0, Y + H / 2 - 2 | 0, 2, 8, '#8a5a33'); r(X + W / 2 - 6 | 0, Y + H / 2 - 6 | 0, 12, 6, '#c8a070');
}

function paintTerrain() {
  terrain.width = WORLD_W; terrain.height = WORLD_H; g = terrain.getContext('2d'); walk.fill(1);
  const rand = rng(7);
  r(0, 0, WORLD_W, WORLD_H, '#8fce5f');
  for (let ty = 0; ty < MAP_H; ty++) for (let tx = 0; tx < MAP_W; tx++) {
    const px = tx * TILE, py = ty * TILE, v = rand();
    if (v < .3) { r(px + (rand() * 12 | 0), py + (rand() * 12 | 0), 2, 3, '#7dbd52'); r(px + (rand() * 12 | 0), py + (rand() * 12 | 0), 1, 2, '#7dbd52'); }
    else if (v < .35) { const c = pick(['#ff6b6b', '#ffd34d', '#ffffff', '#c98bff'], tx * 7 + ty); r(px + 6, py + 6, 3, 3, c); r(px + 7, py + 7, 1, 1, '#ffd34d'); }
  }
  for (const road of ROADS) {
    const X = road.x * TILE, Y = road.y * TILE, W = road.w * TILE, H = road.h * TILE;
    r(X, Y, W, H, '#f2dd94'); for (let i = 0; i < W * H / 90; i++) r(X + rand() * W | 0, Y + rand() * H | 0, 2, 1, '#e3c978');
  }
  const byLot = new Map(builtPlaces().map(place => [place.lot, place]));
  LOTS.forEach((lot, index) => {
    const place = byLot.get(index), lotRand = rng(index * 31 + 3);
    if (place) { if (place.kind === 'park') park(lot, lotRand); else if (place.kind === 'station') station(lot); else if (place.kind === 'river') river(lot, lotRand); else room(lot, place.kind, lotRand); }
    else if (index === construction) construction_(lot, lotRand);
    else emptyLot(lot, lotRand);
  });
  for (let ty = 0; ty < MAP_H; ty++) for (let tx = 0; tx < MAP_W; tx++) {
    const border = tx < 2 || tx >= MAP_W - 2 || ty < 2 || ty >= MAP_H - 2;
    if ((border && !inLot(tx, ty)) || (!border && !onRoad(tx, ty, 1) && !inLot(tx, ty, 1) && rand() < .05)) { tree(tx * TILE, ty * TILE); setWalk(tx, ty, 0); }
  }
}

// ---------- places, spots and paths ----------
function spotsOf(place) {
  if (!place || place.lot === null) return [];
  const lot = LOTS[place.lot], tiles = [];
  let area = {x: lot.x + 1, y: lot.y + 1, w: lot.w - 2, h: lot.h - 2};
  if (place.kind === 'river') area = islandOf(lot);
  if (place.kind === 'station') area = {x: lot.x + 1, y: lot.y, w: lot.w - 2, h: lot.h - 2};
  for (let tx = area.x; tx < area.x + area.w; tx++) for (let ty = area.y; ty < area.y + area.h; ty++) if (walk[ty * MAP_W + tx]) tiles.push({x: tx, y: ty});
  const cx = area.x + area.w / 2 - .5, cy = area.y + area.h / 2 - .5;
  return tiles.sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy) || a.x - b.x);
}
const plazaSpot = n => ({x: 4 + (n * 5) % 54, y: 21 + (n % 2)});
const feet = tile => ({x: tile.x * TILE + 8, y: tile.y * TILE + 13});

function path(from, to) {
  const start = from.y * MAP_W + from.x, goal = to.y * MAP_W + to.x;
  if (start === goal) return [];
  if (!walk[goal] || start < 0 || start >= walk.length) return null;
  const prev = new Int32Array(walk.length).fill(-1), queue = [start];
  prev[start] = start;
  for (let head = 0; head < queue.length; head++) {
    const at = queue[head];
    if (at === goal) break;
    const x = at % MAP_W, y = at / MAP_W | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy, next = ny * MAP_W + nx;
      if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H || prev[next] !== -1 || !walk[next]) continue;
      prev[next] = at; queue.push(next);
    }
  }
  if (prev[goal] === -1) return null;
  const steps = [];
  for (let at = goal; at !== start; at = prev[at]) steps.push({x: at % MAP_W, y: at / MAP_W | 0});
  return steps.reverse();
}

// ---------- day setup ----------
function setupDay() {
  const day = currentDay(), date = currentDate();
  places = new Map(town.places.map(place => [place.id, place]));
  characters = new Map(town.characters.map(character => [character.id, character]));
  const latest = dayIndex === town.days.length - 1, used = new Set(town.places.map(place => place.lot));
  construction = pending.length && (latest || dayIndex < 0) ? SPARE_LOTS.find(index => !used.has(index)) ?? null : null;
  paintTerrain();
  const built = new Map(builtPlaces().map(place => [place.id, place]));
  const spots = new Map([...built.values()].map(place => [place.id, spotsOf(place)]));
  const busy = new Map();
  schedule = (day?.scenes || []).filter(scene => built.has(scene.place)).map((scene, index) => {
    const start = Math.min(DAY_END - 40, Math.max(SLOT[scene.time] ?? SLOT.afternoon, ...scene.cast.map(id => busy.get(id) || 0)));
    const end = start + Math.max(60, scene.lines.length * LINE_MIN + 30);
    for (const id of scene.cast) busy.set(id, end + 15);
    const list = spots.get(scene.place);
    return {...scene, index, start, end, spot: new Map(scene.cast.map((id, i) => [id, list[(i * 2 + index) % Math.max(1, list.length)] || list[0]]))};
  });
  const idleCount = new Map();
  const stationSpots = spots.get('station') || [];
  agents = town.characters.filter(character => character.born <= date).map((character, n) => {
    const base = built.get(character.base) || built.get('home');
    let idle;
    if (base) { const list = spots.get(base.id), k = idleCount.get(base.id) || 0; idleCount.set(base.id, k + 1); idle = list[Math.max(0, list.length - 1 - (k * 3) % Math.min(list.length, 14))]; }
    else idle = plazaSpot(n);
    const fresh = character.born === day?.date;
    // Newcomers step off the train, or walk in from the west end of the main road before the station exists.
    const startTile = fresh ? (stationSpots[n % Math.max(1, stationSpots.length)] || {x: 2, y: 21 + n % 2}) : idle;
    const look = character.look || lookOf(character);
    return {c: character, look, idle, tile: {...startTile}, ...feet(startTile), route: [], goalKey: '', dir: 'down', moving: false, fresh, phase: hash(character.id) % 100};
  });
  clock = DAY_START; last = performance.now();
  renderSide();
}

function lookOf(character) {
  const h = hash(character.id);
  if (character.kind === 'ai') return {body: pick(['#7ab648', '#5b8def', '#d97757', '#9b6bd6', '#3fb3b3', '#e0a030'], h), screen: '#e8f4ff'};
  return {hair: pick(['#2b211c', '#4a3020', '#111111', '#6b4a2e', '#a0522d', '#3d2b1f', '#8b8b8b'], h), skin: pick(['#f2c9a0', '#e8b98f', '#f5d1ae', '#d9a77c'], h >> 3), shirt: pick(['#e15b5b', '#4f8fdd', '#4caf7a', '#f0a830', '#8e6bd1', '#e58fb0', '#3fb3b3', '#7a7a7a'], h >> 6), pants: pick(['#2f3440', '#394150', '#4a3b2e', '#2c3a4a', '#555555'], h >> 9)};
}

// ---------- simulation ----------
const sceneFor = agent => schedule.find(scene => scene.cast.includes(agent.c.id) && clock < scene.end && clock >= scene.start - LEAVE);
function target(agent) {
  const scene = sceneFor(agent);
  if (scene && scene.spot.get(agent.c.id)) return {key: 's' + scene.index, tile: scene.spot.get(agent.c.id)};
  return {key: 'idle', tile: agent.idle};
}
function step(dtMinutes) {
  for (const agent of agents) {
    const goal = target(agent);
    if (goal.key !== agent.goalKey) {
      agent.goalKey = goal.key;
      const route = path(agent.tile, goal.tile);
      if (route === null) { agent.tile = {...goal.tile}; Object.assign(agent, feet(goal.tile)); agent.route = []; }
      else agent.route = route;
    }
    let budget = WALK * TILE * dtMinutes;
    agent.moving = false;
    while (budget > 0 && agent.route.length) {
      const next = feet(agent.route[0]), dx = next.x - agent.x, dy = next.y - agent.y, dist = Math.hypot(dx, dy);
      agent.moving = true;
      if (Math.abs(dx) > Math.abs(dy)) agent.dir = dx > 0 ? 'right' : 'left'; else if (dy) agent.dir = dy > 0 ? 'down' : 'up';
      if (dist <= budget) { agent.x = next.x; agent.y = next.y; agent.tile = agent.route.shift(); budget -= dist; }
      else { agent.x += dx / dist * budget; agent.y += dy / dist * budget; budget = 0; }
    }
    if (!agent.route.length && !agent.moving) agent.dir = 'down';
  }
}
function jumpTo(minutes) {
  clock = minutes;
  for (const agent of agents) { const goal = target(agent); agent.goalKey = goal.key; agent.route = []; agent.tile = {...goal.tile}; Object.assign(agent, feet(goal.tile)); }
}

// ---------- drawing ----------
function drawPerson(c, x, y, look, moving, dir, frame) {
  const R = (a, b, w, h, color) => { c.fillStyle = color; c.fillRect(x + a, y + b, w, h); };
  R(-5, -1, 10, 2, 'rgba(0,0,0,.25)');
  const s = moving ? frame : 0;
  R(-3, -5, 2, 4 - s, look.pants); R(1, -5, 2, 3 + s, look.pants); R(-3, -2 + (s ? -1 : 0), 2, 1, '#222'); R(1, -2 + (s ? 0 : -1) + 1, 2, 1, '#222');
  R(-4, -11, 8, 6, look.shirt); R(-5, -10 + (moving ? s : 0), 1, 4, look.skin); R(4, -10 + (moving ? 1 - s : 0), 1, 4, look.skin);
  R(-4, -17, 8, 6, look.skin);
  if (dir === 'up') R(-4, -18, 8, 6, look.hair);
  else { R(-4, -18, 8, 3, look.hair); if (dir !== 'right') R(-4, -15, 1, 2, look.hair); if (dir !== 'left') R(3, -15, 1, 2, look.hair); if (dir === 'down') { R(-2, -14, 1, 1, '#222'); R(1, -14, 1, 1, '#222'); } else R(dir === 'left' ? -3 : 2, -14, 1, 1, '#222'); }
}
function drawRobot(c, x, y, look, moving, dir, frame, t) {
  const bob = Math.round(Math.sin(t / 250) * .8);
  const R = (a, b, w, h, color) => { c.fillStyle = color; c.fillRect(x + a, y + b + (b < -4 ? bob : 0), w, h); };
  R(-5, -1, 10, 2, 'rgba(0,0,0,.25)');
  R(-3, -4, 2, 3 - (moving ? frame : 0), '#555'); R(1, -4, 2, 2 + (moving ? frame : 1), '#555');
  R(-4, -10, 8, 6, look.body); R(-2, -9, 4, 2, look.screen);
  R(-5, -17, 10, 7, look.body); R(-4, -16, 8, 5, '#1f2430');
  if (dir !== 'up') { R(dir === 'right' ? -1 : -3, -14, 2, 2, look.screen); R(dir === 'left' ? -1 : 1, -14, 2, 2, look.screen); }
  R(0, -20, 1, 3, '#555'); R(-1, -21, 3, 2, look.screen);
}

function roundRect(c, x, y, w, h, radius) { c.beginPath(); c.roundRect(x, y, w, h, radius); }
function wrap(c, text, max) {
  const lines = []; let line = '';
  for (const ch of text) { if (c.measureText(line + ch).width > max && line) { lines.push(line); line = ch.trim() ? ch : ''; } else line += ch; }
  if (line) lines.push(line);
  return lines.slice(0, 5);
}
function bubble(sx, sy, text, big) {
  ctx.font = big ? '13px ui-monospace,"D2Coding",Menlo,Consolas,"Apple SD Gothic Neo","Malgun Gothic",monospace' : '12px ui-monospace,"D2Coding",Menlo,Consolas,"Apple SD Gothic Neo","Malgun Gothic",monospace';
  const lines = big ? wrap(ctx, text, 210) : [text], lh = big ? 17 : 15;
  const w = Math.max(...lines.map(line => ctx.measureText(line).width)) + 14, h = lines.length * lh + 8;
  const x = Math.round(Math.min(Math.max(sx - w / 2, 4), width - w - 4)), y = Math.round(sy - h - 8);
  ctx.fillStyle = '#fff'; ctx.strokeStyle = '#2a2a2a'; ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 6); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(sx - 5, y + h - .5); ctx.lineTo(sx, y + h + 6); ctx.lineTo(sx + 5, y + h - .5); ctx.fill();
  ctx.beginPath(); ctx.moveTo(sx - 5, y + h); ctx.lineTo(sx, y + h + 6); ctx.lineTo(sx + 5, y + h); ctx.stroke();
  ctx.fillStyle = '#1d1d1f'; ctx.textBaseline = 'top';
  lines.forEach((line, i) => ctx.fillText(line, x + 7, y + 5 + i * lh));
}
function tag(sx, sy, text, color, textColor = '#fff') {
  ctx.font = '600 11px system-ui,"Apple SD Gothic Neo","Malgun Gothic",sans-serif';
  const w = ctx.measureText(text).width + 10;
  ctx.fillStyle = color; roundRect(ctx, Math.round(sx - w / 2), Math.round(sy), w, 16, 8); ctx.fill();
  ctx.fillStyle = textColor; ctx.textBaseline = 'middle'; ctx.fillText(text, Math.round(sx - w / 2 + 5), Math.round(sy + 8.5));
}
const toScreen = (x, y) => ({x: x * view.k + view.x, y: y * view.k + view.y});

function draw(t) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#4f8f3c'; ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = false;
  ctx.setTransform(dpr * view.k, 0, 0, dpr * view.k, dpr * view.x, dpr * view.y);
  ctx.drawImage(terrain, 0, 0);
  const date = currentDate();
  if (selected?.type === 'place') { const lot = LOTS[selected.item.lot]; ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 2 / view.k * 1.5; ctx.strokeRect(lot.x * TILE - 1, lot.y * TILE - 1, lot.w * TILE + 2, lot.h * TILE + 2); }
  const frame = Math.floor(t / 180) % 2;
  for (const agent of [...agents].sort((a, b) => a.y - b.y)) {
    const x = Math.round(agent.x), y = Math.round(agent.y);
    if (selected?.type === 'character' && selected.item.id === agent.c.id) { ctx.fillStyle = 'rgba(255,211,77,.8)'; ctx.fillRect(x - 7, y - 2, 14, 4); }
    (agent.c.kind === 'ai' ? drawRobot : drawPerson)(ctx, x, y, agent.look, agent.moving, agent.dir, frame, t + agent.phase * 40);
  }
  if (!REDUCED) for (const place of builtPlaces()) if (place.born === date) {
    const lot = LOTS[place.lot], seeded = rng(hash(place.id));
    for (let i = 0; i < 5; i++) { const a = (Math.sin(t / 300 + i * 1.7) + 1) / 2, sx = lot.x * TILE + seeded() * lot.w * TILE, sy = lot.y * TILE + seeded() * lot.h * TILE; ctx.fillStyle = `rgba(255,235,120,${a})`; ctx.fillRect(sx, sy - 2, 1, 5); ctx.fillRect(sx - 2, sy, 5, 1); }
  }
  // Screen-space overlay: labels and speech bubbles stay crisp at any zoom.
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  for (const place of builtPlaces()) {
    const lot = LOTS[place.lot], p = toScreen((lot.x + lot.w / 2) * TILE, lot.y * TILE - 4);
    if (lot.w * TILE * view.k < 44) continue;
    tag(p.x, p.y - 14, place.name, 'rgba(40,40,44,.82)');
    if (place.born === date) tag(p.x + ctx.measureText(place.name).width / 2 + 22, p.y - 14, 'NEW', '#ff6b6b');
  }
  if (construction !== null) { const lot = LOTS[construction], p = toScreen((lot.x + lot.w / 2) * TILE, lot.y * TILE - 4); tag(p.x, p.y - 14, '공사 중', '#ff8c1a'); }
  const speaking = [];
  for (const agent of agents) {
    const head = toScreen(agent.x, agent.y - 21);
    if (head.x < -50 || head.y < -50 || head.x > width + 50 || head.y > height + 80) continue;
    if (view.k >= 2.2) { ctx.font = '11px system-ui,"Apple SD Gothic Neo","Malgun Gothic",sans-serif'; const w = ctx.measureText(agent.c.name).width; const fp = toScreen(agent.x, agent.y); ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(fp.x - w / 2 - 3, fp.y + 3, w + 6, 14); ctx.fillStyle = '#fff'; ctx.textBaseline = 'top'; ctx.fillText(agent.c.name, fp.x - w / 2, fp.y + 4); }
    if (agent.fresh && clock < DAY_START + 240) tag(head.x, head.y - 34, '새 주민', '#4f8fdd');
    const scene = schedule.find(s => s.cast.includes(agent.c.id) && clock >= s.start && clock < s.end);
    if (scene && !agent.route.length) {
      const line = scene.lines[Math.floor((clock - scene.start) / LINE_MIN)];
      if (line?.who === agent.c.id) speaking.push([head, `[${agent.c.name}]: ${line.text}`]);
      else bubble(head.x, head.y, `${short(agent.c.name)}: ${scene.emoji}`, false);
    } else if (!agent.route.length && clock >= 23 * 60) bubble(head.x, head.y, `${short(agent.c.name)}: 💤`, false);
    else if (hover?.type === 'character' && hover.item.id === agent.c.id) bubble(head.x, head.y, agent.c.name, false);
  }
  for (const [head, text] of speaking) bubble(head.x, head.y, text, true);
}

// ---------- loop ----------
function tick(now) {
  const dt = Math.min(100, now - last); last = now; time = now;
  if (playing && dayIndex >= 0) {
    clock = Math.min(DAY_END, clock + dt / 100 * SPEEDS[speedIndex]);
    if (clock >= DAY_END) { playing = false; updateControls(); }
  }
  step(playing ? dt / 100 * SPEEDS[speedIndex] : 0);
  draw(now);
  $('clock').textContent = hhmm(clock);
  markCurrentScene();
  requestAnimationFrame(tick);
}

// ---------- camera ----------
function fit() {
  const folded = $('side').classList.contains('folded'), side = width > 760 && !folded ? 360 : 0;
  const top = document.querySelector('.bar').getBoundingClientRect().bottom + 8, bottom = width > 760 ? 0 : folded ? 56 : height * .42;
  const k = Math.min((width - side - 20) / WORLD_W, (height - top - bottom - 10) / WORLD_H);
  view.k = Math.max(.4, k);
  view.x = (width - side - WORLD_W * view.k) / 2; view.y = top + (height - top - bottom - WORLD_H * view.k) / 2;
}
function setSize() {
  dpr = devicePixelRatio || 1; width = innerWidth; height = innerHeight;
  canvas.width = width * dpr; canvas.height = height * dpr;
  if (!userMoved) fit();
}
function focusLot(lot) {
  const side = width > 760 ? 360 : 0;
  view.k = Math.max(view.k, Math.min(3, width / 500));
  view.x = (width - side) / 2 - (lot.x + lot.w / 2) * TILE * view.k;
  view.y = (width > 760 ? height / 2 : height * .3) - (lot.y + lot.h / 2) * TILE * view.k;
  userMoved = true;
}
function zoomAt(sx, sy, factor) {
  const k = Math.min(6, Math.max(.4, view.k * factor));
  view.x = sx - (sx - view.x) * k / view.k; view.y = sy - (sy - view.y) * k / view.k; view.k = k; userMoved = true;
}
function hitTest(sx, sy) {
  const wx = (sx - view.x) / view.k, wy = (sy - view.y) / view.k;
  let best = null, bestDist = 12;
  for (const agent of agents) { const d = Math.hypot(agent.x - wx, agent.y - 9 - wy); if (d < bestDist) { best = agent; bestDist = d; } }
  if (best) return {type: 'character', item: best.c};
  const place = builtPlaces().find(p => inRect(wx / TILE, wy / TILE, LOTS[p.lot]));
  return place ? {type: 'place', item: place} : null;
}
const pointers = new Map(); let dragStart = null, pinch = 0;
canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); pointers.set(e.pointerId, {x: e.clientX, y: e.clientY}); dragStart = {x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, moved: false}; if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); } });
canvas.addEventListener('pointermove', e => {
  if (pointers.has(e.pointerId)) pointers.set(e.pointerId, {x: e.clientX, y: e.clientY});
  if (pointers.size === 2) { const [a, b] = [...pointers.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, d / pinch); pinch = d; if (dragStart) dragStart.moved = true; return; }
  if (dragStart && pointers.size === 1) {
    const dx = e.clientX - dragStart.x, dy = e.clientY - dragStart.y;
    if (Math.hypot(dx, dy) > 5) { dragStart.moved = true; canvas.classList.add('grabbing'); }
    if (dragStart.moved) { view.x = dragStart.vx + dx; view.y = dragStart.vy + dy; userMoved = true; }
    return;
  }
  hover = hitTest(e.clientX, e.clientY); canvas.classList.toggle('over', !!hover);
});
const release = e => {
  pointers.delete(e.pointerId); canvas.classList.remove('grabbing');
  if (e.type === 'pointerup' && dragStart && !dragStart.moved && pointers.size === 0) { const hit = hitTest(e.clientX, e.clientY); if (hit) select(hit); else closeCard(); }
  if (pointers.size === 0) dragStart = null; pinch = 0;
};
canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release);
canvas.addEventListener('wheel', e => { e.preventDefault(); zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * .0015)); }, {passive: false});
addEventListener('resize', setSize);

// ---------- panels ----------
function sceneButton(scene) {
  const place = places.get(scene.place);
  return el('li', {'data-scene': scene.index}, el('button', {type: 'button', on: {click: () => { jumpTo(scene.start); focusLot(LOTS[place.lot]); select({type: 'scene', item: scene}); }}},
    el('span', {class: 'when'}, `${hhmm(scene.start)} · ${TIME_LABEL[scene.time]} · ${place.name}`), el('span', {class: 'cap'}, `${scene.emoji} ${scene.caption}`)));
}
function renderSide() {
  const day = currentDay(), date = currentDate();
  $('summary').textContent = day?.summary || '';
  const newPlaces = town.places.filter(place => place.born === day?.date), newPeople = town.characters.filter(character => character.born === day?.date);
  $('news').replaceChildren(...(newPlaces.length || newPeople.length ? [el('p', {}, el('strong', {}, '이날 새로 생긴 것'), el('br'), ...newPlaces.map(place => el('span', {class: 'chip'}, '🏠 ' + place.name)), ...newPeople.map(character => el('span', {class: 'chip person'}, (character.kind === 'ai' ? '🤖 ' : '🙂 ') + character.name)))] : []));
  $('scenes').replaceChildren(...schedule.map(sceneButton));
  const residents = town.characters.filter(character => character.born <= date);
  $('people-count').textContent = `${residents.length}명`;
  $('people').replaceChildren(...residents.map(character => el('li', {}, el('button', {type: 'button', on: {click: () => select({type: 'character', item: character})}}, `${character.kind === 'ai' ? '🤖' : '🙂'} ${character.name} `, el('span', {class: 'born'}, `· ${character.days.length}일 등장`)))));
}
let markedScene = null;
function markCurrentScene() {
  const now = schedule.find(scene => clock >= scene.start && clock < scene.end);
  const id = now ? String(now.index) : null;
  if (id === markedScene) return;
  markedScene = id;
  for (const li of $('scenes').children) li.classList.toggle('now', li.dataset.scene === id);
}
function dialog(scene) { return el('div', {class: 'dialog'}, scene.lines.length ? scene.lines.map(line => `[${characters.get(line.who)?.name || line.who}]: ${line.text}`).join('\n') : `${scene.emoji} ${scene.caption}`); }
function gotoDate(date) { const index = town.days.findIndex(day => day.date === date); if (index >= 0) { dayIndex = index; fillDays(); setupDay(); } }
const dateLink = date => el('button', {type: 'button', class: 'link', on: {click: () => gotoDate(date)}}, dateLabel(date));
function select(hit) {
  selected = hit.type === 'scene' ? null : hit;
  const body = [];
  if (hit.type === 'scene') {
    const scene = hit.item, place = places.get(scene.place);
    body.push(el('h3', {}, `${scene.emoji} ${scene.caption}`), el('p', {class: 'meta'}, `${hhmm(scene.start)} · ${TIME_LABEL[scene.time]} · ${place.name}`), dialog(scene));
  } else if (hit.type === 'character') {
    const character = hit.item, today = schedule.filter(scene => scene.cast.includes(character.id));
    body.push(el('h3', {}, `${character.kind === 'ai' ? '🤖' : '🙂'} ${character.name}`), el('p', {class: 'meta'}, `처음 등장: ${dateLabel(character.born)} · 일기 ${character.days.length}일에 등장`), character.role ? el('p', {}, character.role) : null);
    if (today.length) body.push(el('strong', {}, '이날 한 일'), el('ul', {}, today.map(scene => el('li', {}, `${hhmm(scene.start)} ${places.get(scene.place).name} — ${scene.emoji} ${scene.caption}`))));
    body.push(el('strong', {}, '등장한 날'), el('p', {}, character.days.slice(-12).flatMap((date, i) => i ? [' · ', dateLink(date)] : [dateLink(date)])));
  } else {
    const place = hit.item, visits = town.days.flatMap(day => day.scenes.filter(scene => scene.place === place.id).map(scene => ({date: day.date, scene})));
    body.push(el('h3', {}, place.name), el('p', {class: 'meta'}, `생긴 날: ${dateLabel(place.born)} · ${place.visits.length}일 방문`), place.note ? el('p', {}, place.note) : null);
    if (visits.length) body.push(el('strong', {}, '여기서 있었던 일'), el('ul', {}, visits.slice(-10).reverse().map(({date, scene}) => el('li', {}, dateLink(date), ` ${scene.emoji} ${scene.caption}`))));
  }
  $('card-body').replaceChildren(...body.filter(Boolean)); $('card').hidden = false;
}
function closeCard() { $('card').hidden = true; selected = null; }
$('close').addEventListener('click', closeCard);
addEventListener('keydown', e => { if (e.key === 'Escape') closeCard(); });

function fillDays() {
  const select = $('day');
  select.replaceChildren(...town.days.map((day, i) => el('option', {value: i}, `${dateLabel(day.date)} · 장면 ${day.scenes.length}`)));
  select.value = dayIndex; select.disabled = !town.days.length;
  $('prev').disabled = dayIndex <= 0; $('next').disabled = dayIndex >= town.days.length - 1;
}
$('day').addEventListener('change', e => { dayIndex = Number(e.target.value); closeCard(); fillDays(); setupDay(); playing = !REDUCED; updateControls(); });
$('prev').addEventListener('click', () => { if (dayIndex > 0) { dayIndex--; closeCard(); fillDays(); setupDay(); playing = !REDUCED; updateControls(); } });
$('next').addEventListener('click', () => { if (dayIndex < town.days.length - 1) { dayIndex++; closeCard(); fillDays(); setupDay(); playing = !REDUCED; updateControls(); } });
function updateControls() { $('play').textContent = playing ? '❚❚' : '▶'; $('play').setAttribute('aria-label', playing ? '일시정지' : '재생'); $('speed').textContent = SPEEDS[speedIndex] + '×'; }
$('play').addEventListener('click', () => { if (clock >= DAY_END) jumpTo(DAY_START); playing = !playing; updateControls(); });
$('speed').addEventListener('click', () => { speedIndex = (speedIndex + 1) % SPEEDS.length; updateControls(); });
$('restart').addEventListener('click', () => { setupDay(); playing = true; updateControls(); });
$('fold').addEventListener('click', () => { const folded = $('side').classList.toggle('folded'); $('fold').setAttribute('aria-expanded', String(!folded)); if (!userMoved) fit(); });

function renderStatus() {
  const date = currentDate();
  $('status').textContent = town.days.length ? `일기 ${town.days.length}일 · 주민 ${town.characters.filter(c => c.born <= date).length}명 · 장소 ${builtPlaces().length}곳` : '아직 마을이 비어 있어요';
  const banner = $('building');
  if (pending.length) { banner.hidden = false; banner.textContent = `일기 ${pending.length}일치를 읽고 마을을 짓는 중…${building ? ` (${dateLabel(building)})` : ''}`; }
  else if (failed.length) { banner.hidden = false; banner.textContent = `${failed.map(dateLabel).join(', ')} 일기는 아직 마을로 만들지 못했어요. 잠시 뒤 다시 시도해요.`; }
  else banner.hidden = true;
}

// ---------- data ----------
let pollTimer = null;
async function load() {
  clearTimeout(pollTimer);
  try {
    const response = await fetch(BASE + '/smallville?format=json', {headers: {accept: 'application/json'}});
    if (response.status === 401 && !DEMO) { location.href = '/admin?next=' + encodeURIComponent(BASE + '/smallville'); return; }
    const text = await response.text(), data = JSON.parse(text);
    if (!response.ok) throw Error(data.error || '불러오지 못했어요.');
    const changed = JSON.stringify(data.town) !== raw, wasLatest = dayIndex === town.days.length - 1, hadPending = pending.length > 0;
    pending = data.pending; building = data.building; failed = data.failed;
    if (changed) {
      raw = JSON.stringify(data.town); town = data.town;
      if (dayIndex < 0 || wasLatest || dayIndex >= town.days.length) dayIndex = town.days.length - 1;
      fillDays(); setupDay();
    } else if (hadPending !== pending.length > 0) setupDay();
    renderStatus();
    if (!DEMO && pending.length) pollTimer = setTimeout(load, 6000);
  } catch (error) { $('status').textContent = error.message || '불러오지 못했어요.'; if (!DEMO) pollTimer = setTimeout(load, 15000); }
}

if (innerWidth <= 760) { $('side').classList.add('folded'); $('fold').setAttribute('aria-expanded', 'false'); }
setSize(); paintTerrain(); updateControls(); load();
requestAnimationFrame(tick);
