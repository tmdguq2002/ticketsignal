import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {LOTS,SPARE_LOTS,buildWorld,cleanDay} from '../public/smallville-world.mjs';
import {diaryDays,diaryText,startTownBuild,townPrompt} from '../server/node/smallville-build.mjs';

const day=(places,characters,scenes)=>({places,characters,scenes});

test('cleanDay drops bad ids, unknown kinds and lines from outside the cast', ()=>{
 const clean=cleanDay({places:[{id:'Bad Id',name:'x',kind:'home',note:''},{id:'gym',name:'헬스장',kind:'castle',note:'운동'}],characters:[{id:'kim',name:'김',kind:'robot',role:''}],
  scenes:[{time:'dawn',place:'gym',cast:['me','kim','me'],emoji:'',caption:'운동',lines:[{who:'kim',text:'안녕'},{who:'ghost',text:'누구?'}]},{time:'noon',place:'gym',cast:[],emoji:'🏋️',caption:'',lines:[]}]});
 assert.deepEqual(clean.places,[{id:'gym',name:'헬스장',kind:'other',note:'운동'}]);
 assert.equal(clean.characters[0].kind,'person');
 assert.equal(clean.scenes.length,1);
 assert.deepEqual(clean.scenes[0],{time:'afternoon',place:'gym',cast:['me','kim'],emoji:'💬',caption:'운동',lines:[{who:'kim',text:'안녕'}]});
 assert.throws(()=>cleanDay(null));
});

test('buildWorld gives birth dates, canonical lots, spare lots and merges names', ()=>{
 const world=buildWorld([
  {date:'2026-11-08',summary:'둘째',data:day([{id:'gym',name:'헬스장',kind:'leisure',note:''},{id:'home',name:'아무 이름',kind:'office',note:''}],[{id:'kim',name:'김',kind:'person',role:'친구'}],
   [{time:'evening',place:'gym',cast:['kim','me'],emoji:'🏋️',caption:'운동',lines:[{who:'kim',text:'하나 더'}]},{time:'morning',place:'home',cast:['me','pickle'],emoji:'☀️',caption:'기상',lines:[]}])},
  {date:'2026-11-07',summary:'첫날',data:day([{id:'fitness',name:'헬스장',kind:'leisure',note:''}],[],[{time:'noon',place:'fitness',cast:['me'],emoji:'💪',caption:'첫 운동',lines:[]},{time:'noon',place:'nowhere',cast:['me'],emoji:'❓',caption:'사라짐',lines:[]}])},
 ]);
 const gym=world.places.find(place=>place.name==='헬스장');
 assert.equal(world.places.filter(place=>place.name==='헬스장').length,1);
 assert.equal(gym.born,'2026-11-07');assert.equal(gym.lot,SPARE_LOTS[0]);assert.deepEqual(gym.visits,['2026-11-07','2026-11-08']);
 const home=world.places.find(place=>place.id==='home');
 assert.equal(home.name,'우리 집');assert.equal(home.kind,'home');assert.equal(home.lot,0);
 assert.deepEqual(world.days.map(d=>d.date),['2026-11-07','2026-11-08']);
 assert.deepEqual(world.days[0].scenes.map(s=>s.caption),['첫 운동']);
 assert.deepEqual(world.days[1].scenes.map(s=>s.time),['morning','evening']);
 assert.equal(world.days[1].scenes[1].place,gym.id);
 const me=world.characters.find(c=>c.id==='me'),pickle=world.characters.find(c=>c.id==='pickle');
 assert.equal(me.born,'2026-11-07');assert.equal(me.base,'home');
 assert.equal(pickle.kind,'ai');assert.equal(pickle.born,'2026-11-08');
 assert.ok(LOTS[gym.lot]);
});

test('spare lots run out without breaking the town', ()=>{
 const places=Array.from({length:SPARE_LOTS.length+2},(_,i)=>({id:'p'+i,name:'장소'+i,kind:'other',note:''}));
 const world=buildWorld([{date:'2026-11-07',data:day(places,[],[])}]);
 assert.equal(world.places.filter(place=>place.lot===null).length,2);
});

test('diary text keeps the five sections and tags, and the build reads each changed day once', async()=>{
 const root=await mkdtemp(join(tmpdir(),'smallville-'));
 const previous=process.env.OBSIDIAN_VAULT_PATH;process.env.OBSIDIAN_VAULT_PATH=root;
 try{
  await mkdir(join(root,'Diary'));
  await writeFile(join(root,'Diary','2026-11-07.md'),'---\ntags: ["diary", "공연"]\n---\n# 2026-11-07 일기\n\n## 한 줄 요약\n\n콘서트\n\n## 있었던 일\n\n루온 공연\n\n## 감정\n\n');
  await writeFile(join(root,'Diary','2026-11-08.md'),'---\ntags: ["diary"]\n---\n## 한 줄 요약\n\n');
  assert.equal(diaryText(await readFile(join(root,'Diary','2026-11-07.md'),'utf8')),'태그: 공연\n\n## 한 줄 요약\n콘서트\n\n## 있었던 일\n루온 공연');
  const days=await diaryDays();
  assert.deepEqual(days.map(d=>d.date),['2026-11-07']);
  assert.match(townPrompt(days[0],{places:[],characters:[]}),/<diary date="2026-11-07">[\s\S]*루온 공연/);
  const asked=[];
  const ask=async(system,schema,prompt)=>{asked.push(prompt);return {places:[{id:'concert-hall',name:'공연장',kind:'concert',note:''}],characters:[{id:'singer',name:'루온',kind:'person',role:''}],scenes:[{time:'evening',place:'concert-hall',cast:['me','singer'],emoji:'🎤',caption:'공연',lines:[{who:'singer',text:'반가워요'}]}]};};
  await startTownBuild({ask});
  await startTownBuild({ask});
  assert.equal(asked.length,1);
  const store=JSON.parse(await readFile(join(root,'.smallville','world.json'),'utf8'));
  assert.equal(store.days['2026-11-07'].data.scenes[0].caption,'공연');
  await writeFile(join(root,'Diary','2026-11-07.md'),'## 한 줄 요약\n\n고침\n');
  await startTownBuild({ask:async(...args)=>{asked.push(args[2]);throw Error('down');}});
  assert.equal(asked.length,2);
  await startTownBuild({ask});
  assert.equal(asked.length,2,'a failed day waits before retrying');
 }finally{if(previous===undefined)delete process.env.OBSIDIAN_VAULT_PATH;else process.env.OBSIDIAN_VAULT_PATH=previous;await rm(root,{recursive:true,force:true});}
});
