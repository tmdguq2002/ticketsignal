import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,readdir,writeFile,stat,rm,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash,scryptSync} from 'node:crypto';
import {build} from 'esbuild';
import {DEMO_VAULT,demoDiaryPage,demoGraphPage,demoSmallvillePage} from '../server/node/diary-demo.mjs';
import {diaryHtml,graphHtml,smallvilleHtml} from '../server/node/diary-html.mjs';
import {diaryDays,loadStore,state} from '../server/node/smallville-build.mjs';
import {cleanDay,PLACES,CHARACTERS} from '../public/smallville-world.mjs';

const handlers=[demoDiaryPage,demoGraphPage,demoSmallvillePage];
const paths=['','/graph','/smallville'];
const request=(i,query='',cookie='')=>handlers[i](new Request('http://localhost/diary/demo'+paths[i]+query,{headers:{cookie}}));
async function snapshot(root){
 const out=[];
 async function visit(path){const s=await stat(path);out.push([path.slice(root.length),s.mtimeMs,s.size]);if(s.isDirectory())for(const name of (await readdir(path)).sort())await visit(join(path,name));}
 await visit(root);return out;
}
async function responses(cookie=''){
 const out=[];
 for(let i=0;i<3;i++)for(const query of ['', '?format=json',...(i===0?['?format=md','?format=json&date=2026-11-03']:i===1?['?format=note&id=Diary/2026-11-28.md']:[])])out.push(await (await request(i,query,cookie)).text());
 return out;
}

test('diary demo isolation and fixture contract',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'diary-demo-test-')),vault=join(dir,'private');
 const previous={OBSIDIAN_VAULT_PATH:process.env.OBSIDIAN_VAULT_PATH,TICKETSIGNAL_DATA_DIR:process.env.TICKETSIGNAL_DATA_DIR,ADMIN_PASSWORD_HASH:process.env.ADMIN_PASSWORD_HASH};
 await mkdir(join(vault,'Diary'),{recursive:true});
 await writeFile(join(vault,'Diary/2026-11-28.md'),'REAL-SECRET');
 process.env.OBSIDIAN_VAULT_PATH=vault;process.env.TICKETSIGNAL_DATA_DIR=join(dir,'data');
 const sample=await diaryDays(join(DEMO_VAULT,'Diary')),store=await loadStore(DEMO_VAULT),before=await snapshot(vault),sampleBefore=await snapshot(DEMO_VAULT);
 try{
  await t.test('anonymous HTML, headers and safe navigation',async()=>{
   for(let i=0;i<3;i++){
    const r=await request(i),html=await r.text();assert.equal(r.status,200);assert.match(r.headers.get('content-type'),/text\/html/);
    assert.match(html,/체험 모드 · 가상의 인물 ‘윤서’/);assert.match(html,/<body data-base="\/diary\/demo" data-demo>/);
    assert.doesNotMatch(html,/href="\/admin|action="\/admin|로그아웃|tailfefd8b/);
    for(const [,href]of html.matchAll(/<a[^>]+href="([^"]+)"/g))assert.ok(href==='/'||href.startsWith('/diary/demo'));
    assert.equal(r.headers.get('cache-control'),'public, max-age=300');assert.equal(r.headers.get('x-robots-tag'),'noindex');assert.equal(r.headers.get('referrer-policy'),'same-origin');assert.equal(r.headers.get('set-cookie'),null);
   }
  });
  await t.test('latest fixture date and missing date behavior',async()=>{
   const json=await (await request(0,'?format=json')).json();assert.equal(json.demo,true);assert.equal(json.today,sample.at(-1).date);assert.equal(json.exists,true);assert.equal(json.entries.length,18);assert.equal(json.entries.length,sample.length);assert.equal(json.messages.length,4);
   assert.equal((await (await request(0,'?format=json&date=2026-11-03')).json()).exists,false);assert.equal((await request(0,'?format=md&date=2026-11-03')).status,404);
  });
  await t.test('configured private vault never appears or changes',async()=>{for(const body of await responses())assert.ok(!body.includes('REAL-SECRET'));assert.deepEqual(await snapshot(vault),before);});
  await t.test('a valid administrator session does not affect demo responses',async()=>{
   const password='fixture-password';process.env.ADMIN_PASSWORD_HASH='demo-salt:'+scryptSync(password,'demo-salt',64).toString('hex');
   const outfile=join(dir,'admin.mjs');
   await build({entryPoints:[resolve('server/node/dashboard.mjs')],outfile,bundle:true,platform:'node',format:'esm',target:'node22',alias:{'cloudflare:workers':resolve('server/node/runtime.mjs')}});
   const {adminPage,isAdmin}=await import(pathToFileURL(outfile));
   const login=await adminPage(new Request('http://localhost/admin',{method:'POST',headers:{origin:'http://localhost'},body:new URLSearchParams({password})}));
   assert.equal(login.status,303);const cookie=login.headers.get('set-cookie').split(';')[0];assert.equal(isAdmin(new Request('http://localhost/diary',{headers:{cookie}})),true);
   assert.deepEqual(await responses(cookie),await responses());assert.deepEqual(await snapshot(vault),before);
  });
  await t.test('connected note and tag graph',async()=>{
   const graph=await (await request(1,'?format=json')).json();assert.ok(graph.nodes.length>=30);assert.ok(graph.nodes.filter(n=>n.type==='tag').length>=5);
   for(const type of ['wikilink','tag','sequence'])assert.ok(graph.links.some(l=>l.type===type),type);
  });
  await t.test('note path traversal and hidden files are rejected',async()=>{
   for(const id of ['../../package.json','%2e%2e/x','.smallville/world.json','.diary-chat/2026-11-28.json',resolve('package.json')])assert.equal((await request(1,'?format=note&id='+encodeURIComponent(id))).status,404,id);
   assert.equal((await request(1,'?format=note&id=%2e%2e%2fpackage.json')).status,404);
  });
  await t.test('invalid dates and unsupported formats',async()=>{
   for(const date of ['../x','2026-02-30',''])assert.equal((await request(0,'?format=json&date='+encodeURIComponent(date))).status,400);
   for(let i=0;i<3;i++)for(const format of ['job','xml'])assert.equal((await request(i,'?format='+format)).status,400);
  });
  await t.test('prebuilt town without background work',async()=>{
   assert.equal(state.running,null);const json=await (await request(2,'?format=json')).json();assert.equal(json.town.days.length,Object.keys(store.days).length);assert.deepEqual(json.pending,[]);assert.equal(json.building,null);assert.deepEqual(json.failed,[]);assert.equal(state.running,null);
  });
  await t.test('every prebuilt day is valid and matches source hash',()=>{
   assert.deepEqual(Object.keys(store.days).sort(),sample.map(d=>d.date));
   for(const day of sample){assert.deepEqual(cleanDay(store.days[day.date].data),store.days[day.date].data);assert.equal(store.days[day.date].hash,day.hash);assert.ok(store.days[day.date].data.scenes.length>=2);}
  });
  await t.test('forbidden direct imports and operations',async()=>{
   const source=await readFile('server/node/diary-demo.mjs','utf8');assert.doesNotMatch(source,/diary-ai|dashboard|child_process|writeFile|mkdir|rename|startTownBuild|scheduleTownBuild|process\.env/);
  });
  await t.test('equal, parent, child and symlink private roots fail closed',async()=>{
   const alias=join(dir,'alias');await symlink(DEMO_VAULT,alias);
   for(const [i,path]of [DEMO_VAULT,resolve('examples'),join(DEMO_VAULT,'Diary'),alias].entries()){
    process.env.OBSIDIAN_VAULT_PATH=path;const module=await import('../server/node/diary-demo.mjs?guard='+i);
    for(const handler of [module.demoDiaryPage,module.demoGraphPage,module.demoSmallvillePage])assert.equal((await handler(new Request('http://localhost/diary/demo'))).status,503);
   }
   process.env.OBSIDIAN_VAULT_PATH=vault;
  });
  await t.test('all fixtures are free of email, phone and URL patterns',async()=>{
   for(const [path]of sampleBefore){const file=join(DEMO_VAULT,path);if(!(await stat(file)).isFile())continue;const text=await readFile(file,'utf8');assert.doesNotMatch(text,/[\w.+-]+@[\w.-]+\.[a-z]{2,}|01[016789]-?\d{3,4}-?\d{4}|https?:\/\//i,path);}
  });
  await t.test('private diary HTML remains byte-identical except data-base',()=>{
   // SHA-256 of the original page at d452fa6, before renderer extraction.
   assert.equal(createHash('sha256').update(diaryHtml().replace(' data-base="/diary"','')).digest('hex'),'0554bbdbf60c33b1354ce01ded79daaa0a103a4df656e80efdf05f44cda941e0');
   assert.equal(createHash('sha256').update(graphHtml().replace(' data-base="/diary"','')).digest('hex'),'bbf582f81eb3d8904e29c90c778f17a7efddac2018e1b1d354cad5782d3f316a');
   assert.equal(createHash('sha256').update(smallvilleHtml().replace(' data-base="/diary"','')).digest('hex'),'a12069fdf1ffa524df6413af871da4166128637d490115f17cff4325997e5602');
  });
  await t.test('demo vault resolves from the repository root even when cwd is elsewhere',async()=>{
   assert.equal(DEMO_VAULT,resolve(import.meta.dirname,'..','examples','sample-vault'));
   const outside=await mkdtemp(join(tmpdir(),'diary-demo-cwd-'));
   try{
    const bundle=join(dir,'bundle','node','demo.mjs');
    await build({entryPoints:[resolve('server/node/diary-demo.mjs')],outfile:join(resolve('dist-test-'+process.pid),'node','demo.mjs'),bundle:true,platform:'node',format:'esm',target:'node22',write:false}).then(async r=>{await mkdir(dirname(bundle),{recursive:true});await writeFile(bundle,r.outputFiles[0].contents);});
    const script=`const m=await import(${JSON.stringify(pathToFileURL(resolve('server/node/diary-demo.mjs')).href)});const r=await m.demoDiaryPage(new Request('http://x/diary/demo?format=json'));console.log(m.DEMO_VAULT,r.status);`;
    const out=execFileSync(process.execPath,['--input-type=module','-e',script],{cwd:outside,env:{...process.env,OBSIDIAN_VAULT_PATH:vault}}).toString().trim().split('\n').at(-1);
    assert.equal(out,DEMO_VAULT+' 200');
    // A bundle outside the repository finds no sample vault and fails closed (503), never a cwd-relative folder.
    const lone=execFileSync(process.execPath,['--input-type=module','-e',`const m=await import(${JSON.stringify(pathToFileURL(bundle).href)});console.log((await m.demoDiaryPage(new Request('http://x/diary/demo'))).status);`],{cwd:outside,env:{...process.env,OBSIDIAN_VAULT_PATH:vault}}).toString().trim().split('\n').at(-1);
    assert.equal(lone,'503');
   }finally{await rm(outside,{recursive:true,force:true});}
  });
  await t.test('page renderer module is import-free',async()=>{
   const source=await readFile('server/node/diary-html.mjs','utf8');assert.doesNotMatch(source,/^\s*import\b|\bimport\s*\(|\brequire\s*\(/m);
  });
  await t.test('default canon text never enters demo HTML or JSON',async()=>{
   // Every town text must come from the fictional fixture (world.json days or sample canon.json).
   const declared=new Set(Object.values(store.days).flatMap(day=>[...day.data.places,...day.data.characters]).flatMap(item=>[item.name,item.note,item.role]));
   const {town}=await (await request(2,'?format=json')).json();
   for(const item of [...town.places,...town.characters])for(const key of ['name','note','role'])if(item[key])assert.ok(declared.has(item[key]),'undeclared town text: '+item.id+'.'+key);
   // Default sentences are read from public/smallville-world.mjs (no values hardcoded here).
   const forbidden=[...PLACES.map(p=>p.note),...CHARACTERS.map(c=>c.role)].filter(value=>value&&!declared.has(value));
   for(const body of await responses())for(const value of forbidden)assert.ok(!body.includes(value),'default canon text leaked');
   assert.deepEqual(await snapshot(DEMO_VAULT),sampleBefore);
  });
 }finally{
  for(const [key,value]of Object.entries(previous))if(value===undefined)delete process.env[key];else process.env[key]=value;
  await rm(dir,{recursive:true,force:true});
 }
});
