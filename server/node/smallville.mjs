// Smallville page: /diary/smallville. The town is built in smallville-build.mjs.
import {isAdmin} from './dashboard.mjs';
import {diaryDays,isPending,loadStore,startTownBuild,state,townOf} from './smallville-build.mjs';

const privateHeaders={'cache-control':'no-store','x-robots-tag':'noindex, nofollow','referrer-policy':'same-origin'};
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8',...privateHeaders}});

const page=`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>스몰빌 · 티켓시그널</title><link rel="stylesheet" href="/smallville.css?v=1"></head><body>
<canvas id="town" role="img" aria-label="일기로 만든 픽셀 마을. 같은 내용은 오른쪽 장면 목록에서도 볼 수 있습니다."></canvas>
<header class="bar"><div class="title"><h1>스몰빌</h1><span class="muted" id="status">마을을 불러오는 중…</span></div>
<nav class="days" aria-label="날짜"><button id="prev" type="button" aria-label="전날">‹</button><select id="day" aria-label="날짜 고르기"></select><button id="next" type="button" aria-label="다음 날">›</button></nav>
<div class="clock"><span id="clock">07:00</span><button id="play" type="button" aria-label="일시정지">❚❚</button><button id="speed" type="button" aria-label="재생 속도">1×</button><button id="restart" type="button" aria-label="처음부터">↺</button></div>
<a class="back" href="/diary">일기로 돌아가기</a></header>
<div class="building" id="building" hidden></div>
<aside class="side" id="side"><button class="fold" id="fold" type="button" aria-expanded="true">장면 목록</button><div class="side-body" id="side-body"><p class="summary" id="summary"></p><div id="news"></div><h2>오늘의 장면</h2><ol class="scenes" id="scenes"></ol><details><summary>주민 <span id="people-count"></span></summary><ul class="people" id="people"></ul></details><details class="privacy"><summary>마을은 어떻게 생기나요?</summary><p>일기를 저장하면 다음에 이 페이지를 열 때 그날 일기(태그와 다섯 섹션)가 Claude(Anthropic)로 전송되어 장소, 주민, 장면이 만들어집니다. 처음 나온 장소는 새 건물로, 처음 나온 사람은 마을로 걸어 들어오는 새 주민으로 생깁니다. 일기를 고치면 그날 장면만 다시 만듭니다.</p></details></div></aside>
<div class="card" id="card" hidden><button class="close" id="close" type="button" aria-label="닫기">×</button><div id="card-body"></div></div>
<script type="module" src="/smallville.mjs?v=1"></script></body></html>`;

export async function smallvillePage(r){
 const url=new URL(r.url),format=url.searchParams.get('format');
 if(!isAdmin(r))return format?json({error:'로그인이 필요합니다.'},401):new Response('',{status:303,headers:{location:'/admin?next=/diary/smallville',...privateHeaders}});
 if(!format)return new Response(page,{headers:{'content-type':'text/html; charset=utf-8',...privateHeaders}});
 if(format!=='json')return json({error:'지원하지 않는 형식입니다.'},400);
 const days=await diaryDays(),store=await loadStore();
 const pending=days.filter(day=>isPending(store,day)).map(day=>day.date);
 if(pending.length)startTownBuild();
 const failed=days.filter(day=>!store.days[day.date]&&state.failed.has(day.date)).map(day=>day.date);
 return json({town:townOf(store,days),pending,building:state.current,failed});
}
