import {request as httpRequest} from 'node:http';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {scryptSync} from 'node:crypto';
import {mkdtemp,rm,mkdir,readFile,writeFile,readdir,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:net';
import {setTimeout as delay} from 'node:timers/promises';
const dir=await mkdtemp(join(tmpdir(),'ticketsignal-http-'));
const adminPassword='node-check-password',vault=join(dir,'vault');
process.env.ADMIN_PASSWORD_HASH='c2FsdA:'+scryptSync(adminPassword,'c2FsdA',64).toString('hex');process.env.OBSIDIAN_VAULT_PATH=vault;
process.env.CLAUDE_BIN=join(dir,'claude-stub.mjs');process.env.HOME=join(dir,'home');
await mkdir(process.env.HOME);
await writeFile(process.env.CLAUDE_BIN,`#!${process.execPath}
import {readFileSync,writeFileSync} from 'node:fs';
if(process.env.STUB_FAIL)process.exit(1);
const args=process.argv.slice(2),stdin=readFileSync(0,'utf8');
writeFileSync(${JSON.stringify(join(dir,'stub-call.json'))},JSON.stringify({args,stdin,secretLeaked:Boolean(process.env.ADMIN_PASSWORD_HASH)}));
const draft=args[args.indexOf('--json-schema')+1].includes('sections');
console.log(JSON.stringify({structured_output:draft?{tags:[],sections:{summary:'',events:'공연을 봤다',feelings:'',lessons:'',tomorrow:''}}:{message:'무슨 일이 있었나요?',readyForDraft:false}}));
`,{mode:0o755});
const probe=createServer();probe.listen(0,'127.0.0.1');await once(probe,'listening');const port=probe.address().port;await new Promise(r=>probe.close(r));
const base=`http://127.0.0.1:${port}`;let child,logs='';
async function start(){
 child=spawn(process.execPath,['dist/node/http.js'],{env:{...process.env,PORT:String(port),HOST:'127.0.0.1',SITE_ORIGIN:base,TICKETSIGNAL_DATA_DIR:dir,GMAIL_MODE:'disabled',SUBSCRIPTIONS_ENABLED:'false',ANALYTICS_SECRET:'node-check-analytics',TRUST_PROXY_LOOPBACK:'true'},stdio:['ignore','pipe','pipe']});
 child.stdout.on('data',x=>logs+=x);child.stderr.on('data',x=>logs+=x);
 for(let i=0;i<100;i++){if(child.exitCode!==null)throw Error(logs);try{if((await fetch(base)).ok)return;}catch{}await delay(50);}throw Error('Server startup timeout: '+logs);
}
async function sampleSnapshot(){
 const root='examples/sample-vault',out=[];
 async function walk(path){const info=await stat(path);out.push([path,info.mtimeMs,info.size]);if(info.isDirectory())for(const name of (await readdir(path)).sort())await walk(join(path,name));}
 await walk(root);return out;
}
async function stop(){if(child&&child.exitCode===null){const done=once(child,'exit');child.kill('SIGTERM');await done;}}
try{
 // A current fixture makes persistence checks independent of the old bundled seed.
 const key=join(dir,'objects/ticket-openings/v1');await mkdir(key,{recursive:true});
 await writeFile(join(key,'snapshot.json'),JSON.stringify({updatedAt:new Date().toISOString(),sources:{},events:[{id:'node-check',platform:'nol',title:'노드 검증 공연',artist:'검증',url:'https://example.com/ticket',opensAt:new Date(Date.now()+3600000).toISOString(),sale:'일반예매'}]}));
 await start();
 for(const path of ['/','/styles.css','/app.mjs','/email/confirm','/email/unsubscribe'])assert.equal((await fetch(base+path)).status,200,path);
 assert.deepEqual(await (await fetch(base+'/api/subscriptions')).json(),{enabled:false});
 assert.equal((await fetch(base+'/mcp',{method:'POST',headers:{'oai-authenticated-user-email':'owner@example.com'},body:'{}'})).status,404);
 assert.equal((await fetch(base+'/.env.local')).status,404);
 assert.equal((await fetch(base+'/api/events',{method:'POST'})).status,405);
 const blockedHost=await new Promise((resolve,reject)=>{const r=httpRequest(base,{headers:{host:'attacker.example'}},response=>{response.resume();resolve(response.statusCode);});r.on('error',reject);r.end();});assert.equal(blockedHost,421);
 const malformed=await fetch(base+'/%ZZ');assert.equal(malformed.status,400);
 const page=await fetch(base);assert.match(page.headers.get('content-security-policy'),/frame-ancestors 'none'/);assert.equal(page.headers.get('x-frame-options'),'DENY');
 const initial=await fetch(base+'/api/interests');const cookie=initial.headers.get('set-cookie').split(';')[0];
 const post=(body,origin=base)=>fetch(base+'/api/interests',{method:'POST',headers:{cookie,origin,'content-type':'application/json'},body});
 assert.equal((await post(JSON.stringify({eventId:'node-check',saved:true}),'https://attacker.example')).status,403);
 assert.equal((await post(JSON.stringify({eventId:'node-check',saved:true}))).status,200);
 assert.equal((await post('x'.repeat(9000))).status,413);
 await stop();await start();
 const saved=await (await fetch(base+'/api/interests',{headers:{cookie}})).json();assert.ok(saved.favorites.includes('node-check'));
 const events=await (await fetch(base+'/api/events')).json();assert.equal(events.events[0].id,'node-check');assert.equal(events.firstSeenAvailable,true);
 const diaryPost=(body,headers={},from=base)=>fetch(base+'/diary',{method:'POST',headers:{origin:from,'content-type':'application/json',...headers},body:JSON.stringify(body)});
 const anonymous=await fetch(base+'/diary',{redirect:'manual'});assert.equal(anonymous.status,303);assert.equal(anonymous.headers.get('location'),'/admin?next=/diary');
 for(const format of ['md','json'])assert.equal((await fetch(base+'/diary?date=2026-11-07&format='+format)).status,401);
 assert.equal((await diaryPost({date:'2026-11-07',section:'summary',text:'침입'})).status,401);
 // Analytics skips loopback clients, so demo visits arrive as a proxied documentation address.
 const remote={'x-ticketsignal-client-ip':'203.0.113.7'};
 assert.equal((await fetch(base+'/diary',{redirect:'manual',headers:remote})).status,303);
 // Public read-only routes leave both fixtures and the CLI untouched.
 const sampleBefore=await sampleSnapshot();
 for(const path of ['/diary/demo','/diary/demo/graph','/diary/demo/smallville']){
  assert.equal((await fetch(base+path,{headers:remote})).status,200,path);
  const blocked=await fetch(base+path,{method:'POST',headers:{origin:base,'content-type':'application/json'},body:'{}'});
  assert.equal(blocked.status,405);assert.equal(blocked.headers.get('allow'),'GET');
 }
 assert.deepEqual(await sampleSnapshot(),sampleBefore);
 await assert.rejects(readFile(join(dir,'stub-call.json')),error=>error.code==='ENOENT');
 const login=await fetch(base+'/admin',{method:'POST',redirect:'manual',headers:{origin:base,'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({password:adminPassword,next:'/diary'})});
 assert.equal(login.status,303);assert.equal(login.headers.get('location'),'/diary');assert.match(login.headers.get('set-cookie'),/Path=\/;.*HttpOnly.*SameSite=Strict/);
 const adminCookie=login.headers.get('set-cookie').split(';')[0];
 // The public demo is counted, while private diary paths stay excluded.
 let traffic='';for(let i=0;i<40&&!traffic.includes('<td>/diary/demo</td>');i++){if(i)await delay(50);traffic=await (await fetch(base+'/admin',{headers:{cookie:adminCookie}})).text();}
 assert.match(traffic,/<td>\/diary\/demo<\/td>/);
 assert.doesNotMatch(traffic,/<td>\/diary(?:\/graph|\/smallville)?<\/td>/);
 const offsite=await fetch(base+'/admin',{method:'POST',redirect:'manual',headers:{origin:base,'content-type':'application/x-www-form-urlencoded',cookie:adminCookie},body:new URLSearchParams({password:adminPassword,next:'https://attacker.example'})});assert.equal(offsite.headers.get('location'),'/admin');
 // A stale Path=/admin cookie is sent first by browsers and must not hide the live session.
 const both={cookie:'ts_admin='+'0'.repeat(64)+'; '+adminCookie};
 assert.equal((await fetch(base+'/admin',{headers:both})).status,200);
 assert.equal((await diaryPost({date:'2026-11-07',section:'summary',text:'침입'},both,'https://attacker.example')).status,403);
 for(const bad of [{date:'../../etc/passwd',section:'summary',text:'x'},{date:'2026-11-07',section:'nope',text:'x'}])assert.equal((await diaryPost(bad,both)).status,400);
 assert.equal((await fetch(base+'/diary?date=..%2F..%2Fetc%2Fpasswd&format=md',{headers:both})).status,400);
 const diaryHtml=await fetch(base+'/diary',{headers:both});assert.equal(diaryHtml.status,200);assert.equal(diaryHtml.headers.get('cache-control'),'no-store');assert.match(diaryHtml.headers.get('x-robots-tag'),/noindex/);assert.equal(diaryHtml.headers.get('referrer-policy'),'same-origin');
 assert.equal((await fetch(base+'/diary.mjs')).status,200);
 assert.equal((await diaryPost({date:'2026-11-07',section:'summary',text:'가'.repeat(2300)},both)).status,200);
 assert.equal((await diaryPost({date:'2026-11-07',mood:7,people:['민수']},both)).status,200);
 const stored=await readFile(join(vault,'Diary/2026-11-07.md'),'utf8');assert.match(stored,/schema: diary\/v1/);assert.match(stored,/mood: 7/);assert.ok(stored.includes('가'.repeat(2300)));
 const raw=await fetch(base+'/diary?date=2026-11-07&format=md',{headers:both});assert.equal(await raw.text(),stored);assert.match(raw.headers.get('content-type'),/markdown/);
 const loaded=await (await fetch(base+'/diary?date=2026-11-07&format=json',{headers:both})).json();assert.equal(loaded.meta.mood,7);assert.deepEqual(loaded.entries,[{date:'2026-11-07',summary:'가'.repeat(120)}]);
 assert.equal((await fetch(base+'/diary?date=2026-11-08&format=md',{headers:both})).status,404);
 const anonymousGraph=await fetch(base+'/diary/graph',{redirect:'manual'});assert.equal(anonymousGraph.status,303);assert.equal(anonymousGraph.headers.get('location'),'/admin?next=/diary/graph');
 for(const query of ['format=json','format=note&id=Diary/2026-11-07.md'])assert.equal((await fetch(base+'/diary/graph?'+query)).status,401);
 assert.equal((await fetch(base+'/diary/graph',{method:'POST',headers:{...both,origin:base},body:'{}'})).status,405);
 const graphHtml=await fetch(base+'/diary/graph',{headers:both});assert.equal(graphHtml.status,200);assert.match(graphHtml.headers.get('x-robots-tag'),/noindex/);
 assert.equal((await fetch(base+'/diary-graph.mjs')).status,200);
 const graph=await (await fetch(base+'/diary/graph?format=json',{headers:both})).json();assert.deepEqual(graph.nodes.map(n=>n.id),['Diary/2026-11-07.md']);
 assert.equal((await (await fetch(base+'/diary/graph?format=note&id='+encodeURIComponent('Diary/2026-11-07.md'),{headers:both})).json()).text,stored);
 for(const id of ['../../data/ticketsignal.sqlite','../.diary-chat/2026-11-07.json','Diary/../../x.md'])assert.equal((await fetch(base+'/diary/graph?format=note&id='+encodeURIComponent(id),{headers:both})).status,404,id);
 const toGraph=await fetch(base+'/admin',{method:'POST',redirect:'manual',headers:{origin:base,'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({password:adminPassword,next:'/diary/graph'})});assert.equal(toGraph.headers.get('location'),'/diary/graph');
 // Adaptive chat runs through a stub CLI: job polling, stored conversation, and the disabled-tools flags.
 const finish=async response=>{assert.equal(response.status,202);const {job}=await response.json();for(let i=0;i<60;i++){const state=await (await fetch(base+'/diary?format=job&id='+job,{headers:both})).json();if(state.status!=='running')return state;await delay(50);}throw Error('job timeout');};
 assert.equal((await fetch(base+'/diary?format=job&id=x')).status,401);
 assert.equal((await fetch(base+'/diary?format=job&id=x',{headers:both})).status,404);
 assert.equal((await diaryPost({date:'2026-11-08',action:'chat',text:'   '},both)).status,400);
 const first=await finish(await diaryPost({date:'2026-11-08',action:'chat'},both));assert.equal(first.status,'done');assert.equal(first.result.message,'무슨 일이 있었나요?');
 const second=await finish(await diaryPost({date:'2026-11-08',action:'chat',text:'공연을 봤어요'},both));assert.equal(second.status,'done');
 const invocation=JSON.parse(await readFile(join(dir,'stub-call.json'),'utf8'));
 assert.equal(invocation.args[invocation.args.indexOf('--tools')+1],'');assert.ok(invocation.args.includes('--strict-mcp-config')&&invocation.args.includes('--no-session-persistence'));
 assert.ok(invocation.stdin.includes('공연을 봤어요'));assert.ok(invocation.stdin.includes('<git_commits>'));assert.ok(invocation.stdin.includes('<diary date="2026-11-07">'));
 assert.equal(invocation.secretLeaked,false);
 const draft=await finish(await diaryPost({date:'2026-11-08',action:'draft'},both));assert.equal(draft.result.sections.events,'공연을 봤다');
 const chatState=await (await fetch(base+'/diary?date=2026-11-08&format=json',{headers:both})).json();assert.deepEqual(chatState.messages.map(m=>m.role),['assistant','user','assistant']);
 assert.equal(chatState.exists,false);
 process.env.STUB_FAIL='1';await stop();await start();
 const relogin=await fetch(base+'/admin',{method:'POST',redirect:'manual',headers:{origin:base,'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({password:adminPassword})});
 both.cookie=relogin.headers.get('set-cookie').split(';')[0];
 assert.equal((await finish(await diaryPost({date:'2026-11-08',action:'chat',text:'실패해도 남아야 함'},both))).status,'failed');
 assert.equal((await (await fetch(base+'/diary?date=2026-11-08&format=json',{headers:both})).json()).messages.at(-1).text,'실패해도 남아야 함');
 delete process.env.STUB_FAIL;
 let last;for(let i=0;i<31;i++)last=await post('{}');assert.equal(last.status,429);assert.ok(Number(last.headers.get('retry-after'))>0);
 console.log('Node HTTP checks passed: diary demo, pages/assets, mail disabled, admin unavailable, methods, origin/body limits, SQLite and snapshot restart persistence.');
}finally{await stop();await rm(dir,{recursive:true,force:true});}
