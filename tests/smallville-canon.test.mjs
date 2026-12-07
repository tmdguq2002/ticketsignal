import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {CHARACTERS,DEFAULT_CANON,LOTS,PLACES,SPARE_LOTS,buildWorld,mergeCanon} from '../public/smallville-world.mjs';
import {loadCanon,startTownBuild,townPrompt} from '../server/node/smallville-build.mjs';
import {DEMO_VAULT} from '../server/node/diary-demo.mjs';

// All names below are fictional fixtures.
const look={hair:'#1d1d1d',skin:'#f0c8a0',shirt:'#aa3366',pants:'#223344'};
const day=(places,characters,scenes)=>({places,characters,scenes});
const placeAt=(merged,lot)=>merged.places.find(place=>place.lot===lot);
async function withWarnings(run){
 const original=console.warn,seen=[];console.warn=(...args)=>seen.push(args.join(' '));
 try{return [await run(),seen];}finally{console.warn=original;}
}

test('mergeCanon keeps lots, replaces lots by new id, and drops invalid entries', ()=>{
 const merged=mergeCanon(DEFAULT_CANON,{places:[
  {id:'office',name:'가상 상사',note:'가상의 회사 설명',lot:9},          // same id: text replaced, lot kept
  {id:'old-friend-house',lot:1,name:'가상 친구 집',kind:'home',note:'옛 id 호환'}, // new id on a base lot replaces it
  {id:'second-claim',lot:1,name:'두 번째',kind:'home'},                // duplicate lot ignored
  {id:'floating',name:'갈 곳 없는 장소'},                               // new id without a base lot ignored
  {id:'Bad Id',lot:3,name:'잘못된 id'},{id:'cafe',kind:'spaceship'},     // invalid id / kind dropped
 ],characters:[
  {id:'me',role:'가상의 일기 주인.'},
  {id:'friend-a',name:'가상친구',kind:'person',role:'가상의 친구.',look},
  {id:'bad-look',name:'색 오류',look:{hair:'red'}},
  {id:'bad-kind',name:'종류 오류',kind:'robot'},
 ]});
 assert.equal(merged.places.length,PLACES.length);
 const office=merged.places.find(place=>place.id==='office');
 assert.deepEqual([office.name,office.note,office.lot,office.kind],['가상 상사','가상의 회사 설명',4,'office']);
 assert.deepEqual(placeAt(merged,1),{id:'old-friend-house',name:'가상 친구 집',kind:'home',lot:1,note:'옛 id 호환'});
 assert.ok(!merged.places.some(place=>['friend-house','second-claim','floating','Bad Id'].includes(place.id)));
 assert.equal(merged.places.find(place=>place.id==='cafe').kind,'cafe');
 assert.equal(merged.characters.find(c=>c.id==='me').role,'가상의 일기 주인.');
 assert.equal(merged.characters.find(c=>c.id==='me').name,'나');
 assert.deepEqual(merged.characters.find(c=>c.id==='friend-a').look,look);
 assert.ok(!merged.characters.some(c=>c.id==='bad-look'||c.id==='bad-kind'));
 assert.equal(merged.ignored,6);
 // Base is never mutated.
 assert.equal(PLACES.find(place=>place.id==='office').name,'회사');
 const many=mergeCanon(DEFAULT_CANON,{characters:Array.from({length:40},(_,i)=>({id:'p'+i,name:'사람'+i}))});
 assert.equal(many.characters.length,30);assert.equal(many.ignored,40-(30-CHARACTERS.length));
 assert.deepEqual(mergeCanon(DEFAULT_CANON,null),{places:PLACES,characters:CHARACTERS,ignored:0});
});

test('old world ids keep their lot and canon names; without canon nothing disappears', ()=>{
 const days=[{date:'2026-11-07',data:day(
  [{id:'old-friend-house',name:'AI가 붙인 이름',kind:'home',note:''}],
  [{id:'old-friend',name:'AI가 붙인 사람',kind:'person',role:''}],
  [{time:'evening',place:'old-friend-house',cast:['me','old-friend'],emoji:'🍕',caption:'저녁',lines:[{who:'old-friend',text:'안녕'}]}])}];
 const canon=mergeCanon(DEFAULT_CANON,{places:[{id:'old-friend-house',lot:1,name:'가상 친구 집',kind:'home'}],characters:[{id:'old-friend',name:'가상친구',role:'가상의 친구.',look}]});
 const withCanon=buildWorld(days,canon);
 const house=withCanon.places.find(place=>place.id==='old-friend-house');
 assert.deepEqual([house.lot,house.name],[1,'가상 친구 집']);
 const friend=withCanon.characters.find(c=>c.id==='old-friend');
 assert.deepEqual([friend.name,friend.role,friend.look],['가상친구','가상의 친구.',look]);
 const plain=buildWorld(days);
 const fallback=plain.places.find(place=>place.id==='old-friend-house');
 assert.equal(fallback.name,'AI가 붙인 이름');assert.equal(fallback.lot,SPARE_LOTS[0]);
 assert.equal(plain.days[0].scenes.length,1);
 assert.equal(plain.characters.find(c=>c.id==='old-friend').name,'AI가 붙인 사람');
});

test('loadCanon: missing file, broken JSON and oversize file fall back with one content-free warning', async()=>{
 const root=await mkdtemp(join(tmpdir(),'canon-'));
 try{
  assert.equal(await loadCanon(root),DEFAULT_CANON);
  await mkdir(join(root,'.smallville'));
  await writeFile(join(root,'.smallville','canon.json'),'{"places":[SECRET-CONTENT');
  const [broken,warnings]=await withWarnings(async()=>[await loadCanon(root),await loadCanon(root)]);
  assert.equal(broken[0],DEFAULT_CANON);assert.equal(broken[1],DEFAULT_CANON);
  assert.deepEqual(warnings,['canon.json invalid']);
  const big=await mkdtemp(join(tmpdir(),'canon-big-'));await mkdir(join(big,'.smallville'));
  await writeFile(join(big,'.smallville','canon.json'),JSON.stringify({places:[],pad:'x'.repeat(70000)}));
  const [large,bigWarnings]=await withWarnings(()=>loadCanon(big));
  assert.equal(large,DEFAULT_CANON);assert.deepEqual(bigWarnings,['canon.json invalid']);
  await rm(big,{recursive:true,force:true});
  await writeFile(join(root,'.smallville','canon.json'),JSON.stringify({version:1,places:[{id:'office',name:'가상 회사'}],characters:[{id:'zz',name:'가상인물',kind:'robot'}]}));
  const [valid,validWarnings]=await withWarnings(()=>loadCanon(root));
  assert.equal(valid.places.find(place=>place.id==='office').name,'가상 회사');
  assert.deepEqual(validWarnings,['canon.json entries ignored: 1']);
  for(const message of [...warnings,...bigWarnings,...validWarnings])assert.ok(!message.includes(root)&&!message.includes('SECRET'));
 }finally{await rm(root,{recursive:true,force:true});}
});

test('repository defaults are generic: me plus four AIs, places exactly the generic lot list', ()=>{
 assert.deepEqual(CHARACTERS.map(c=>[c.id,c.kind]),[['me','person'],['pickle','ai'],['claude','ai'],['codex','ai'],['hermes','ai']]);
 assert.deepEqual(PLACES.map(p=>[p.id,p.lot]),[['home',0],['friend-house',1],['school',2],['study',3],['office',4],['cafe',5],['park',6],['agent-lab',7],['restaurant',8],['concert-hall',9],['wedding-hall',10],['leisure',11],['mall',12],['arena',13],['station',14],['sevit',15]]);
 assert.ok(PLACES.every(place=>LOTS[place.lot]&&!SPARE_LOTS.includes(place.lot)));
 assert.equal(CHARACTERS.find(c=>c.id==='me').role,'이 일기를 쓰는 사람.');
});

test('the sample vault canon is fictional and fully covers the default ids the demo uses', async()=>{
 const raw=JSON.parse(await readFile(join(DEMO_VAULT,'.smallville','canon.json'),'utf8'));
 const [canon,warnings]=await withWarnings(()=>loadCanon(DEMO_VAULT));
 assert.deepEqual(warnings,[]);
 for(const entry of [...raw.places,...raw.characters]){
  const merged=[...canon.places,...canon.characters].find(item=>item.id===entry.id);
  for(const key of ['name','note','role'])if(entry[key])assert.equal(merged[key],entry[key]);
 }
});

test('townPrompt and the build use the vault canon; the sample vault yields only sample values', async()=>{
 const root=await mkdtemp(join(tmpdir(),'canon-build-')),previous=process.env.OBSIDIAN_VAULT_PATH;
 process.env.OBSIDIAN_VAULT_PATH=root;
 try{
  await mkdir(join(root,'Diary'));await mkdir(join(root,'.smallville'));
  await writeFile(join(root,'Diary','2026-11-07.md'),'## 한 줄 요약\n\n가상 하루\n');
  await writeFile(join(root,'.smallville','canon.json'),JSON.stringify({places:[{id:'office',name:'가상 볼트 회사'}],characters:[{id:'vault-friend',name:'볼트친구',role:'볼트에만 있는 친구.'}]}));
  const prompts=[];
  await startTownBuild({ask:async(system,schema,prompt)=>{prompts.push(prompt);return {places:[],characters:[],scenes:[]};}});
  assert.equal(prompts.length,1);
  assert.match(prompts[0],/office: 가상 볼트 회사/);assert.match(prompts[0],/vault-friend: 볼트친구/);
  const sample=townPrompt({date:'2026-11-28',text:'샘플'},{places:[],characters:[]},await loadCanon(DEMO_VAULT));
  assert.match(sample,/me: 윤서/);assert.doesNotMatch(sample,/가상 볼트 회사|볼트친구/);
  assert.doesNotMatch(townPrompt({date:'2026-11-28',text:'x'},{places:[],characters:[]}),/가상 볼트 회사/);
 }finally{
  if(previous===undefined)delete process.env.OBSIDIAN_VAULT_PATH;else process.env.OBSIDIAN_VAULT_PATH=previous;
  await rm(root,{recursive:true,force:true});
 }
});
