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

const page=`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>일기 · 티켓시그널</title><link rel="stylesheet" href="/diary-book.css?v=1"></head><body>
<div class="wrap">
<header class="topbar"><div class="brand"><small>MY PERSONAL JOURNAL</small><strong>나의 하루, 한 페이지</strong></div>
<nav class="daynav" aria-label="날짜 이동"><button class="icon" id="prev" type="button" aria-label="전날">‹</button><button class="current" id="current" type="button" aria-label="날짜 직접 고르기">—</button><button class="icon" id="next" type="button" aria-label="다음 날">›</button><button id="go-today" type="button" hidden>오늘</button><input type="date" id="date" class="sr" aria-label="페이지 날짜" tabindex="-1"></nav>
<div class="toplinks"><a href="/diary/smallville">스몰빌</a><a href="/diary/graph">노트 우주</a><a href="https://kwon-mini-server.tailfefd8b.ts.net:8443/" target="_blank" rel="noopener" title="Tailscale 필요">옵시디언</a><form method="post" action="/admin"><input type="hidden" name="action" value="logout"><button>로그아웃</button></form></div></header>
<section class="strip" aria-label="이번 달 기록"><div class="strip-meta"><strong id="strip-month">—</strong><span id="strip-count">—</span></div><div class="cells" id="cells"></div><div class="streak"><strong id="streak">0일</strong><span>연속 기록</span></div></section>
<div class="tabs" role="tablist" aria-label="화면 전환"><button role="tab" id="tab-chat" aria-selected="true" aria-controls="left-page" type="button">대화</button><button role="tab" id="tab-page" aria-selected="false" aria-controls="right-page" type="button">오늘의 페이지 <span class="dot" id="tab-dot" hidden></span></button></div>
<main class="spread" id="spread" data-tab="chat">
<section class="page left" id="left-page" aria-labelledby="chat-heading"><div class="page-head"><span class="page-label">01 · DEAR DIARY</span></div><h2 id="chat-heading">어떤 하루를 보냈나요?</h2><p class="page-sub">이야기하면 오른쪽 페이지에 초안이 채워져요. 언제든 직접 고쳐 써도 됩니다.</p>
<div class="start" id="intro"><p class="prompt">작은 일도 좋아요. 오늘 마음에 남은 장면 하나부터 시작해 볼까요?</p><div class="context-peek"><strong>질문을 만들 때 참고하는 것</strong><ul><li>이날 일기와 최근 7일 일기</li><li>이날의 git 커밋 제목 · CLI 세션 제목</li></ul></div><div class="start-actions"><button class="btn primary" id="start" type="button">이야기 시작하기</button><button class="btn" type="button" data-manual>직접 쓰기 →</button></div></div>
<div class="chat" id="conversation" hidden><div class="log" id="log" role="log" aria-live="polite"></div><div class="composer"><label for="input" class="sr">답변이나 궁금한 점</label><textarea id="input" placeholder="오늘 마음에 남은 순간을 들려주세요…"></textarea><div class="composer-row"><span class="hint"><kbd>Ctrl</kbd>+<kbd>Enter</kbd> 보내기</span><span class="count" id="input-count"></span><span class="spacer"></span><button class="btn ai small" id="draft" type="button">✦ 페이지로 정리</button><button class="btn primary small" id="send" type="button">보내기</button></div></div></div>
<div class="status-row"><p class="status" id="chat-status" role="status"></p><button class="btn small" id="retry" type="button" hidden>다시 시도</button></div>
<details class="privacy"><summary>대화에 활용되는 정보</summary><p>시작하면 답변, 이날 일기와 최근 7일 일기, 이날의 git 커밋 제목과 CLI 세션 제목이 Claude(Anthropic)로 전송되어 질문을 만듭니다. 코드 변경 내용과 세션 본문은 보내지 않아요.</p></details></section>
<section class="page right" id="right-page" aria-labelledby="page-heading"><div class="dateline"><span class="num" id="day-number">—</span><div class="meta"><div id="date-month">MY JOURNAL</div><div id="date-weekday">오늘의 기록</div></div></div><h2 id="page-heading" class="sr">오늘의 페이지</h2>
<div class="page-state"><span class="pill empty" id="page-pill">빈 페이지</span><span id="page-hint">불러오는 중…</span></div>
<div class="tags" id="tags" aria-label="태그"><input class="tag-input" id="tag-input" placeholder="+ 태그 (Enter)" aria-label="태그 추가" autocomplete="off"></div>
<div class="sections" id="sections"></div>
<div class="savebar" id="savebar" hidden><div class="progress"><div id="save-text" role="status">저장되지 않은 변경</div><div class="bar" id="save-bar-wrap" hidden><i id="save-bar"></i></div></div><button class="btn ghost small" id="discard" type="button">되돌리기</button><button class="btn primary small" id="save" type="button">Obsidian에 저장</button></div></section>
</main>
<section class="archive" aria-labelledby="archive-heading"><div class="archive-head"><div><span class="page-label">THE ARCHIVE</span><h2 id="archive-heading">차곡차곡 쌓인 날들</h2></div><div class="search"><input type="search" id="q" placeholder="요약·날짜 검색" aria-label="지난 일기 검색"></div></div><div id="archive"></div></section>
<footer class="footer">One day, one page.</footer></div>
<dialog id="reader" aria-labelledby="reader-title"><div class="reader" id="reader-body"></div></dialog><div class="toast" id="toast" role="status"></div>
<script type="module" src="/diary-book.mjs?v=1"></script></body></html>`;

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
 if(!format)return new Response(page,{headers:{'content-type':'text/html; charset=utf-8',...privateHeaders}});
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
