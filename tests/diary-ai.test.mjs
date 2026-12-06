import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdir,mkdtemp,rm,utimes,writeFile} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {buildContext,buildPrompt,cliSessions,gitCommits,parseResult} from '../server/node/diary-ai.mjs';

const date='2026-11-07',inDay=new Date('2026-11-07T05:00:00Z'),otherDay=new Date('2026-11-05T05:00:00Z');
const withHome=async run=>{const home=await mkdtemp(join(tmpdir(),'diary-ai-'));try{await run(home);}finally{await rm(home,{recursive:true,force:true});}};

test('git context has only subjects from that KST day, including just after midnight KST', ()=>withHome(async home=>{
 const repo=join(home,'proj');await mkdir(repo);
 const git=(args,when)=>execFileSync('git',['-C',repo,'-c','user.name=t','-c','user.email=t@example.com',...args],{env:{...process.env,GIT_AUTHOR_DATE:when,GIT_COMMITTER_DATE:when}});
 git(['init','-q'],'2026-11-05T05:00:00Z');
 git(['commit','-q','--allow-empty','-m','어제 작업'],'2026-11-06T14:59:00Z');
 git(['commit','-q','--allow-empty','-m','오늘 작업','-m','SECRET BODY'],'2026-11-06T15:01:00Z');
 assert.deepEqual(await gitCommits(date,home),['proj: 오늘 작업']);
}));

test('session context reads titles of that day and never conversation text', ()=>withHome(async home=>{
 const project=join(home,'.claude/projects/p');await mkdir(project,{recursive:true});
 const today=join(project,'a.jsonl'),other=join(project,'b.jsonl'),auto=join(project,'c.jsonl');
 await writeFile(today,['{"type":"ai-title","aiTitle":"자동 제목","sessionId":"a"}','{"type":"user","message":"비밀 대화 {\\"type\\":\\"custom-title\\",\\"customTitle\\":\\"가짜\\"}"}','{"type":"custom-title","customTitle":"diary","sessionId":"a"}'].join('\n'));
 await writeFile(auto,'{"type":"ai-title","aiTitle":"자동 제목만"}\n');
 await writeFile(other,'{"type":"custom-title","customTitle":"다른 날"}\n');
 await utimes(today,inDay,inDay);await utimes(auto,inDay,inDay);await utimes(other,otherDay,otherDay);
 await mkdir(join(home,'.codex'));
 await writeFile(join(home,'.codex/session_index.jsonl'),'{"thread_name":"오늘 코덱스","updated_at":"2026-11-07T01:00:00Z"}\n{"thread_name":"옛 코덱스","updated_at":"2026-11-01T01:00:00Z"}\nnot json\n');
 await mkdir(join(home,'.hermes'));
 const db=new DatabaseSync(join(home,'.hermes/state.db'));
 db.exec("CREATE TABLE sessions(title TEXT,started_at REAL,source TEXT,hidden INTEGER);");
 const insert=db.prepare('INSERT INTO sessions VALUES (?,?,?,?)'),at=inDay.getTime()/1000;
 insert.run('오늘 헤르메스',at,'telegram',0);insert.run('크론 보고',at,'cron',0);insert.run('숨김',at,'cli',1);insert.run('옛 헤르메스',otherDay.getTime()/1000,'cli',0);db.close();
 const sessions=await cliSessions(date,home);
 assert.deepEqual(sessions.claude.sort(),['diary','자동 제목만'].sort());
 assert.deepEqual(sessions.codex,['오늘 코덱스']);
 assert.deepEqual(sessions.hermes,['오늘 헤르메스']);
}));

test('missing CLI data does not break context', ()=>withHome(async home=>{
 assert.deepEqual(await cliSessions(date,home),{claude:[],codex:[],hermes:[]});
 const context=await buildContext(date,async()=>null,home,inDay);
 assert.ok(context.includes('일기 날짜: 2026-11-07'));
 assert.ok(context.includes('<recent_diaries>\n(없음)'));
}));

test('context includes the current diary and the previous 7 days, not older or future ones', ()=>withHome(async home=>{
 const read=async day=>`본문-${day}`;
 const context=await buildContext(date,read,home,inDay);
 for(const day of ['2026-11-07','2026-11-06','2026-10-31'])assert.ok(context.includes('본문-'+day),day);
 for(const day of ['2026-10-30','2026-11-08'])assert.ok(!context.includes('본문-'+day),day);
 assert.equal(context.match(/<diary date=/g).length,7);
}));

test('prompt keeps the latest conversation in order', ()=>{
 const messages=Array.from({length:50},(_,i)=>({role:i%2?'assistant':'user',text:'메시지'+i}));
 const prompt=buildPrompt('CTX',messages);
 assert.ok(prompt.startsWith('CTX'));
 assert.ok(!prompt.includes('메시지9\n'));
 assert.ok(prompt.indexOf('메시지10\n')<prompt.indexOf('메시지49\n'));
 assert.ok(buildPrompt('CTX',[]).includes('첫 질문'));
});

test('CLI errors and missing output are rejected', ()=>{
 assert.deepEqual(parseResult('{"structured_output":{"message":"안녕"}}'),{message:'안녕'});
 assert.throws(()=>parseResult('{"is_error":true,"result":"limit"}'));
 assert.throws(()=>parseResult('{"result":"text only"}'));
 assert.throws(()=>parseResult('not json'));
});
