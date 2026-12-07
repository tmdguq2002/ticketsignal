import {diaryHtml} from './diary-html.mjs';
export {diaryHtml} from './diary-html.mjs';
import {randomBytes} from 'node:crypto';
import {mkdir,readFile,readdir,rename,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {vaultPath} from './vault-graph.mjs';
import {SECTIONS,TEXT_BYTE_LIMIT,applyUpdate,kstDate,parseDiary,validDate,validateUpdate} from '../diary-format.mjs';
import {CHAT_SCHEMA,CHAT_SYSTEM,DRAFT_SCHEMA,DRAFT_SYSTEM,buildContext,buildPrompt,callClaude} from './diary-ai.mjs';
import {isAdmin} from './dashboard.mjs';
import {scheduleTownBuild} from './smallville-build.mjs';

const vault=vaultPath;
const directory=()=>join(vault(),'Diary');
// Obsidian hides dot folders, so the raw conversation stays out of the note list.
const chatDirectory=()=>join(vault(),'.diary-chat');
const MAX_MESSAGES=80,JOB_TTL=600000;
const privateHeaders={'cache-control':'no-store','x-robots-tag':'noindex, nofollow','referrer-policy':'same-origin'};
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8',...privateHeaders}});

const readOrNull=path=>readFile(path,'utf8').catch(e=>{if(e.code==='ENOENT')return null;throw e;});
const read=date=>readOrNull(join(directory(),date+'.md'));
async function dates(){try{return (await readdir(directory())).filter(name=>/^\d{4}-\d{2}-\d{2}\.md$/.test(name)).map(name=>name.slice(0,10)).sort().reverse().slice(0,366);}catch(e){if(e.code==='ENOENT')return [];throw e;}}
const summaryLine=markdown=>parseDiary(markdown).sections.summary.split('\n').find(line=>line.trim())?.trim().slice(0,120)||'';
const entries=async()=>Promise.all((await dates()).map(async date=>({date,summary:summaryLine(await read(date)||'')})));

async function atomicWrite(folder,name,content){
 await mkdir(folder,{recursive:true,mode:0o700});
 const temporary=join(folder,'.'+name+'.tmp');
 await writeFile(temporary,content,{mode:0o600});
 await rename(temporary,join(folder,name));
}
// Saves are read-modify-write, so they run one at a time to keep concurrent section saves.
let queue=Promise.resolve();
const serialized=task=>{const run=queue.then(task,task);queue=run.catch(()=>{});return run;};
const save=(date,update)=>serialized(async()=>atomicWrite(directory(),date+'.md',applyUpdate(await read(date),date,update)));

const readChat=async date=>JSON.parse(await readOrNull(join(chatDirectory(),date+'.json'))||'[]');
const appendChat=(date,role,text)=>serialized(async()=>{
 const messages=await readChat(date);
 messages.push({role,text,at:new Date().toISOString()});
 await atomicWrite(chatDirectory(),date+'.json',JSON.stringify(messages,null,1));
});

// The HTTP adapter drops idle requests after 15s, so AI work runs as a job the page polls.
const jobs=new Map();
function startJob(date,kind,work){
 const now=Date.now();
 for(const [id,job]of jobs)if(job.status!=='running'&&now-job.created>JOB_TTL)jobs.delete(id);
 for(const [id,job]of jobs)if(job.status==='running')return job.date===date&&job.kind===kind?{id}:{busy:true};
 const id=randomBytes(16).toString('hex'),job={date,kind,status:'running',created:now};
 jobs.set(id,job);
 work().then(result=>{job.status='done';job.result=result;},error=>{console.error('Diary AI failed:',error.message);job.status='failed';});
 return {id};
}
const replyToJob=started=>started.busy?json({error:'AI가 다른 작업을 처리하고 있어요. 잠시 후 다시 시도해 주세요.'},409):json({job:started.id},202);

async function nextMessage(date){
 const result=await callClaude(CHAT_SYSTEM,CHAT_SCHEMA,buildPrompt(await buildContext(date,read),await readChat(date)));
 await appendChat(date,'assistant',result.message);
 return result;
}
async function makeDraft(date){
 return callClaude(DRAFT_SYSTEM,DRAFT_SCHEMA,buildPrompt(await buildContext(date,read),await readChat(date)));
}



export async function diaryPage(r){
 const url=new URL(r.url),admin=isAdmin(r);
 if(r.method==='POST'){
  if(r.headers.get('origin')!==url.origin)return json({error:'허용되지 않은 요청입니다.'},403);
  if(!admin)return json({error:'로그인이 필요합니다.'},401);
  if(!(r.headers.get('content-type')||'').startsWith('application/json'))return json({error:'JSON 요청만 받습니다.'},415);
  let input;try{input=JSON.parse(await r.text());}catch{return json({error:'잘못된 요청입니다.'},400);}
  if(!validDate(input?.date))return json({error:'날짜가 올바르지 않습니다.'},400);
  const date=input.date;
  if(input.action==='chat'){
   if(input.text!==undefined){
    if(typeof input.text!=='string'||!input.text.trim())return json({error:'내용을 입력해 주세요.'},400);
    if(Buffer.byteLength(input.text)>TEXT_BYTE_LIMIT)return json({error:'메시지가 너무 깁니다. 약 2,300자까지 보낼 수 있습니다.'},400);
    if((await readChat(date)).length>=MAX_MESSAGES)return json({error:'대화가 길어졌어요. 일기로 정리해 주세요.'},409);
    await appendChat(date,'user',input.text.trim());
   }
   return replyToJob(startJob(date,'chat',()=>nextMessage(date)));
  }
  if(input.action==='draft')return replyToJob(startJob(date,'draft',()=>makeDraft(date)));
  const {update,error}=validateUpdate(input);
  if(error)return json({error},400);
  await save(date,update);
  scheduleTownBuild();
  return json({ok:true});
 }
 const format=url.searchParams.get('format');
 if(!admin)return format?json({error:'로그인이 필요합니다.'},401):new Response('',{status:303,headers:{location:'/admin?next=/diary',...privateHeaders}});
 if(!format)return new Response(diaryHtml(),{headers:{'content-type':'text/html; charset=utf-8',...privateHeaders}});
 if(format==='job'){
  const job=jobs.get(url.searchParams.get('id'));
  if(!job)return json({error:'작업을 찾을 수 없어요.'},404);
  return json({status:job.status,kind:job.kind,result:job.result});
 }
 const today=kstDate(),date=url.searchParams.get('date')||today;
 if(!validDate(date))return json({error:'날짜가 올바르지 않습니다.'},400);
 const markdown=await read(date);
 if(format==='md')return markdown===null?new Response('Not found',{status:404,headers:privateHeaders}):new Response(markdown,{headers:{'content-type':'text/markdown; charset=utf-8',...privateHeaders}});
 if(format!=='json')return json({error:'지원하지 않는 형식입니다.'},400);
 return json({date,today,exists:markdown!==null,markdown,...(markdown===null?{meta:{mood:null,energy:null,people:[],tags:[],updated:null},sections:{}}:parseDiary(markdown)),fields:SECTIONS,limit:TEXT_BYTE_LIMIT,messages:await readChat(date),entries:await entries()});
}
