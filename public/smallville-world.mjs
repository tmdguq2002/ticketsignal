// Smallville town model shared by the server and the page. Pure: no I/O.
// Each diary day is turned (by AI) into places, characters and scenes; buildWorld merges the days
// in date order so a place or character is "born" on the first day it appears.

export const TILE = 16, MAP_W = 64, MAP_H = 41;
export const KINDS = ['home', 'office', 'school', 'study', 'cafe', 'restaurant', 'concert', 'wedding', 'lab', 'shop', 'leisure', 'arena', 'park', 'station', 'river', 'other'];
export const TIMES = ['morning', 'noon', 'afternoon', 'evening', 'night'];
export const TIME_LABEL = {morning: '아침', noon: '점심', afternoon: '오후', evening: '저녁', night: '밤'};

// Building lots in tiles. Canonical places own a lot; new places take the spare lots in order.
export const LOTS = [
  {x: 3, y: 3, w: 9, h: 7},   // 0 home
  {x: 13, y: 3, w: 7, h: 7},  // 1 friend-house
  {x: 24, y: 3, w: 10, h: 7}, // 2 school
  {x: 35, y: 3, w: 6, h: 7},  // 3 study
  {x: 45, y: 3, w: 9, h: 7},  // 4 office
  {x: 55, y: 3, w: 6, h: 7},  // 5 cafe
  {x: 3, y: 14, w: 11, h: 6}, // 6 park
  {x: 24, y: 14, w: 11, h: 6},// 7 agent-lab
  {x: 45, y: 14, w: 7, h: 6}, // 8 restaurant
  {x: 3, y: 24, w: 10, h: 7}, // 9 concert-hall
  {x: 14, y: 24, w: 6, h: 7}, // 10 wedding-hall
  {x: 24, y: 24, w: 8, h: 7}, // 11 leisure
  {x: 33, y: 24, w: 8, h: 7}, // 12 mall
  {x: 45, y: 24, w: 10, h: 7},// 13 arena
  {x: 24, y: 34, w: 17, h: 5},// 14 station
  {x: 45, y: 34, w: 16, h: 5},// 15 sevit (river)
  {x: 15, y: 14, w: 5, h: 6}, // 16 spare
  {x: 36, y: 14, w: 5, h: 6}, // 17 spare
  {x: 53, y: 14, w: 8, h: 6}, // 18 spare
  {x: 56, y: 24, w: 5, h: 7}, // 19 spare
  {x: 3, y: 34, w: 8, h: 5},  // 20 spare
  {x: 12, y: 34, w: 8, h: 5}, // 21 spare
];
export const SPARE_LOTS = [16, 17, 18, 19, 20, 21];
// Horizontal and vertical streets, in tiles (inclusive ranges).
export const ROADS = [
  {x: 2, y: 11, w: 60, h: 2}, {x: 2, y: 21, w: 60, h: 2}, {x: 2, y: 32, w: 60, h: 1},
  {x: 21, y: 2, w: 2, h: 31}, {x: 42, y: 2, w: 2, h: 31},
];

// Generic defaults only: personal names and descriptions live in <vault>/.smallville/canon.json (see mergeCanon).
// Lots are fixed by the map; a user canon can rename a place or take over a lot with its own id.
export const PLACES = [
  {id: 'home', name: '우리 집', kind: 'home', lot: 0, note: '하루를 시작하고 마무리하는 집.'},
  {id: 'friend-house', name: '친구네 집', kind: 'home', lot: 1, note: '가까운 친구가 사는 집.'},
  {id: 'school', name: '학교', kind: 'school', lot: 2, note: '수업을 듣는 학교.'},
  {id: 'study', name: '공부방', kind: 'study', lot: 3, note: '혼자 공부하는 책상.'},
  {id: 'office', name: '회사', kind: 'office', lot: 4, note: '일하러 가는 회사.'},
  {id: 'cafe', name: '동네 카페', kind: 'cafe', lot: 5, note: '잠시 쉬었다 가는 카페.'},
  {id: 'park', name: '공원', kind: 'park', lot: 6, note: '산책하기 좋은 공원.'},
  {id: 'agent-lab', name: '에이전트 연구소', kind: 'lab', lot: 7, note: 'AI 비서들이 함께 일하는 작은 관제실.'},
  {id: 'restaurant', name: '식당가', kind: 'restaurant', lot: 8, note: '저녁 약속을 잡는 식당가.'},
  {id: 'concert-hall', name: '공연장', kind: 'concert', lot: 9, note: '공연을 보러 가는 곳.'},
  {id: 'wedding-hall', name: '예식장', kind: 'wedding', lot: 10, note: '결혼식이 열리는 홀.'},
  {id: 'leisure', name: '놀이터', kind: 'leisure', lot: 11, note: '주말에 여가를 즐기는 곳.'},
  {id: 'mall', name: '쇼핑몰', kind: 'shop', lot: 12, note: '이것저것 구경하는 쇼핑몰.'},
  {id: 'arena', name: '경기장', kind: 'arena', lot: 13, note: '경기를 보러 가는 곳.'},
  {id: 'station', name: '역', kind: 'station', lot: 14, note: '마을의 새 주민이 기차에서 내리는 곳.'},
  {id: 'sevit', name: '강 위의 섬', kind: 'river', lot: 15, note: '강변에서 밤을 보내는 곳.'},
];
export const CHARACTERS = [
  {id: 'me', name: '나', kind: 'person', role: '이 일기를 쓰는 사람.', look: {hair: '#2b211c', skin: '#f2c9a0', shirt: '#3f7cc4', pants: '#2f3440'}},
  {id: 'pickle', name: '피클', kind: 'ai', role: '일정과 할 일을 챙기는 AI 비서.', look: {body: '#7ab648', screen: '#d9f5b5'}},
  {id: 'claude', name: 'Claude', kind: 'ai', role: '글과 코드를 함께 만드는 AI.', look: {body: '#d97757', screen: '#fbe3d6'}},
  {id: 'codex', name: 'Codex', kind: 'ai', role: '다른 방식으로 만들어 비교해 보는 AI.', look: {body: '#3c3c46', screen: '#c9d1ff'}},
  {id: 'hermes', name: '헤르메스', kind: 'ai', role: '메신저로 알림을 보내는 에이전트.', look: {body: '#d4a72c', screen: '#fff1c2'}},
];
export const DEFAULT_CANON = {places: PLACES, characters: CHARACTERS};

const ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
const LIMITS = {places: 8, characters: 10, scenes: 8, lines: 4, cast: 6};
const text = (value, max) => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '';
const COLOR = /^#[0-9a-f]{6}$/;
const MAX_CHARACTERS = 30;

// Merges a user canon ({places, characters} from canon.json) over base. Pure; invalid entries are dropped and counted.
// Places: same id -> name/kind/note replaced, lot kept. New id + a base lot -> replaces that lot's entry (first claim wins).
// New id without a base lot -> ignored (lots come from the map). Characters: same id -> replaced, new id -> added (max 30).
export function mergeCanon(base = DEFAULT_CANON, user = {}) {
  let ignored = 0;
  const drop = () => { ignored++; return null; };
  const places = base.places.map(place => ({...place}));
  const claimed = new Set();
  for (const raw of Array.isArray(user?.places) ? user.places : []) {
    if (!raw || typeof raw !== 'object' || !ID.test(raw.id) || (raw.kind !== undefined && !KINDS.includes(raw.kind))) { drop(); continue; }
    const name = text(raw.name, 30), note = text(raw.note, 120);
    const index = places.findIndex(place => place.id === raw.id);
    if (index >= 0) {
      if (claimed.has(places[index].lot)) { drop(); continue; }
      claimed.add(places[index].lot);
      places[index] = {...places[index], ...(name && {name}), ...(raw.kind && {kind: raw.kind}), ...(note && {note})};
      continue;
    }
    const slot = Number.isInteger(raw.lot) ? places.findIndex(place => place.lot === raw.lot) : -1;
    if (slot < 0 || claimed.has(raw.lot) || !name) { drop(); continue; }
    claimed.add(raw.lot);
    places[slot] = {id: raw.id, name, kind: raw.kind || places[slot].kind, lot: raw.lot, note};
  }
  const characters = base.characters.map(character => ({...character}));
  for (const raw of Array.isArray(user?.characters) ? user.characters : []) {
    const look = raw?.look;
    const badLook = look !== undefined && (!look || typeof look !== 'object' || Array.isArray(look) || !Object.values(look).every(value => typeof value === 'string' && COLOR.test(value)));
    if (!raw || typeof raw !== 'object' || !ID.test(raw.id) || (raw.kind !== undefined && raw.kind !== 'person' && raw.kind !== 'ai') || badLook) { drop(); continue; }
    const name = text(raw.name, 30), role = text(raw.role, 120);
    const index = characters.findIndex(character => character.id === raw.id);
    if (index >= 0) { characters[index] = {...characters[index], ...(name && {name}), ...(raw.kind && {kind: raw.kind}), ...(role && {role}), ...(look && {look: {...look}})}; continue; }
    if (!name || characters.length >= MAX_CHARACTERS) { drop(); continue; }
    characters.push({id: raw.id, name, kind: raw.kind || 'person', role, look: look ? {...look} : null});
  }
  return {places, characters, ignored};
}

// Validates one day of AI output. Unknown shapes are dropped rather than trusted.
export function cleanDay(raw) {
  if (!raw || typeof raw !== 'object') throw Error('Invalid smallville day');
  const list = (value, max) => Array.isArray(value) ? value.slice(0, max) : [];
  const places = list(raw.places, LIMITS.places).filter(place => ID.test(place?.id) && text(place.name, 30))
    .map(place => ({id: place.id, name: text(place.name, 30), kind: KINDS.includes(place.kind) ? place.kind : 'other', note: text(place.note, 120)}));
  const characters = list(raw.characters, LIMITS.characters).filter(character => ID.test(character?.id) && text(character.name, 20))
    .map(character => ({id: character.id, name: text(character.name, 20), kind: character.kind === 'ai' ? 'ai' : 'person', role: text(character.role, 100)}));
  const scenes = list(raw.scenes, LIMITS.scenes).filter(scene => ID.test(scene?.place) && text(scene.caption, 60)).map(scene => {
    const cast = [...new Set(list(scene.cast, LIMITS.cast).filter(id => typeof id === 'string' && ID.test(id)))];
    if (!cast.length) cast.push('me');
    const lines = list(scene.lines, LIMITS.lines).filter(line => cast.includes(line?.who) && text(line.text, 140)).map(line => ({who: line.who, text: text(line.text, 140)}));
    return {time: TIMES.includes(scene.time) ? scene.time : 'afternoon', place: scene.place, cast, emoji: text(scene.emoji, 8) || '💬', caption: text(scene.caption, 60), lines};
  });
  return {places, characters, scenes};
}

// days: [{date, summary, data}] in any order -> merged town as of every date.
export function buildWorld(days, canon = DEFAULT_CANON) {
  const canonPlace = new Map(canon.places.map(place => [place.id, place]));
  const canonCharacter = new Map(canon.characters.map(character => [character.id, character]));
  const places = new Map(), characters = new Map(), out = [];
  const free = [...SPARE_LOTS];
  const byName = (map, name) => [...map.values()].find(item => item.name === name);
  const addPlace = (date, source) => {
    const canon = canonPlace.get(source.id);
    const known = places.get(source.id) || (!canon && byName(places, source.name));
    if (known) { if (!known.visits.includes(date)) known.visits.push(date); if (!known.note && source.note) known.note = source.note; return known.id; }
    const lot = canon ? canon.lot : free.length ? free.shift() : null;
    const place = {id: source.id, name: canon?.name || source.name, kind: canon?.kind || source.kind || 'other', note: canon?.note || source.note || '', born: date, lot, visits: [date]};
    places.set(place.id, place);
    return place.id;
  };
  const addCharacter = (date, source) => {
    const canon = canonCharacter.get(source.id);
    const known = characters.get(source.id) || (!canon && byName(characters, source.name));
    if (known) { if (!known.days.includes(date)) known.days.push(date); if (!known.role && source.role) known.role = source.role; return known.id; }
    const character = {id: source.id, name: canon?.name || source.name, kind: canon?.kind || source.kind || 'person', role: canon?.role || source.role || '', look: canon?.look || null, born: date, days: [date], base: null};
    characters.set(character.id, character);
    return character.id;
  };
  for (const day of [...days].sort((a, b) => a.date.localeCompare(b.date))) {
    const {date} = day, data = day.data || {places: [], characters: [], scenes: []};
    const placeAlias = new Map(), characterAlias = new Map();
    for (const place of data.places) placeAlias.set(place.id, addPlace(date, place));
    for (const character of data.characters) characterAlias.set(character.id, addCharacter(date, character));
    const scenes = [];
    for (const scene of data.scenes) {
      let place = placeAlias.get(scene.place) || (places.has(scene.place) ? scene.place : null);
      if (!place && canonPlace.has(scene.place)) place = addPlace(date, canonPlace.get(scene.place));
      if (!place) continue;
      if (!places.get(place).visits.includes(date)) places.get(place).visits.push(date);
      const resolve = id => characterAlias.get(id) || (characters.has(id) ? id : canonCharacter.has(id) ? addCharacter(date, canonCharacter.get(id)) : null);
      const cast = [...new Set(scene.cast.map(resolve).filter(Boolean))];
      if (!cast.length) cast.push(addCharacter(date, canonCharacter.get('me')));
      for (const id of cast) { const character = characters.get(id); if (!character.days.includes(date)) character.days.push(date); if (!character.base) character.base = place; }
      const lines = scene.lines.map(line => ({who: resolve(line.who), text: line.text})).filter(line => line.who && cast.includes(line.who));
      scenes.push({time: scene.time, place, cast, emoji: scene.emoji, caption: scene.caption, lines});
    }
    scenes.sort((a, b) => TIMES.indexOf(a.time) - TIMES.indexOf(b.time));
    out.push({date, summary: day.summary || '', scenes});
  }
  for (const character of characters.values()) {
    if (character.id === 'me') character.base = 'home';
    else if (character.kind === 'ai' && places.has('agent-lab')) character.base = 'agent-lab';
  }
  return {places: [...places.values()], characters: [...characters.values()], days: out};
}
