import {businessSummary} from './business.mjs';
import {publicSnapshot} from '../store';
import {groupEvents} from '../../public/grouping.mjs';
import {readInterests} from '../interest-store.mjs';
import {randomBytes,scryptSync,timingSafeEqual,createHmac} from 'node:crypto';
import {env} from './runtime.mjs';
const sessions=new Map(),attempts=new Map();
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const reply=(body,status=200,headers={})=>new Response(body,{status,headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-robots-tag':'noindex, nofollow','referrer-policy':'same-origin',...headers}});
const shell=body=>`<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>티켓시그널 · 관리자</title><style>body{background:#f5f4fa;color:#242037;font:16px/1.6 system-ui;margin:0}main{max-width:1120px;margin:40px auto;padding:24px}h1{font-size:30px}section,.card{background:white;border:1px solid #e4e0f1;border-radius:16px;padding:22px;margin:16px 0}.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:14px}.card strong{display:block;font-size:30px;color:#6044ce}table{width:100%;border-collapse:collapse}td,th{text-align:left;padding:10px;border-bottom:1px solid #eee}section{overflow:auto}button,a.button{background:#6044ce;color:white;padding:10px 16px;border:0;border-radius:8px;cursor:pointer;text-decoration:none}input{padding:12px;border:1px solid #bbb;border-radius:8px}small{color:#655f75}nav{display:flex;gap:12px;align-items:center;flex-wrap:wrap}nav form{margin-left:auto}meter{width:100%;height:18px}</style><main><small>TICKET SIGNAL / ADMIN</small><h1>수요 · 구독 · 사용 분석</h1>${body}</main></html>`;
const table=(heads,rows)=>`<table><thead><tr>${heads.map(x=>`<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${rows.length?rows.map(row=>`<tr>${row.map(x=>`<td>${esc(x)}</td>`).join('')}</tr>`).join(''):`<tr><td colspan="${heads.length}">수집된 데이터가 없습니다.</td></tr>`}</tbody></table>`;
// A browser can still hold an older Path=/admin cookie next to the Path=/ one and sends the more specific first, so check them all.
function session(r){const now=Date.now();for(const [,token]of (r.headers.get('cookie')||'').matchAll(/(?:^|;\s*)ts_admin=([a-f0-9]{64})(?=;|$)/g)){const expires=sessions.get(token);if(expires&&expires>=now)return token;if(expires)sessions.delete(token);}return null;}
export const isAdmin=r=>Boolean(session(r));
function cookie(r,value,age){return `ts_admin=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${new URL(r.url).protocol==='https:'?'; Secure':''}`;}
const afterLogin=value=>['/diary','/diary/graph','/diary/smallville'].includes(value)?value:'/admin';
function passwordOK(value){try{const [salt,hash]=env.ADMIN_PASSWORD_HASH.split(':');const actual=scryptSync(value,salt,64);const expected=Buffer.from(hash,'hex');return expected.length===actual.length&&timingSafeEqual(actual,expected);}catch{return false;}}
export async function adminPage(r){
 if(!env.ADMIN_PASSWORD_HASH)return reply(shell('<p>관리자 설정이 필요합니다.</p>'),503);
 const token=session(r);
 if(r.method==='POST'){
  if(r.headers.get('origin')!==new URL(r.url).origin)return reply('허용되지 않은 요청',403);
  const form=new URLSearchParams(await r.text());
  if(form.get('action')==='logout'){if(token)sessions.delete(token);return reply('',303,{location:'/admin','set-cookie':cookie(r,'',0)});}
  const ip=r.headers.get('cf-connecting-ip')||'unknown',now=Date.now();
  for(const [key,v]of attempts)if(v.until<now)attempts.delete(key);
  if(attempts.size>=10000&&!attempts.has(ip))return reply('잠시 후 다시 시도해 주세요.',429);
  const rate=attempts.get(ip)||{count:0,until:now+900000};rate.count++;attempts.set(ip,rate);
  if(rate.count>5)return reply(shell('<p>로그인 시도가 많습니다. 15분 후 다시 시도해 주세요.</p>'),429);
  const password=form.get('password')||'';
  if(password.length>128||!passwordOK(password))return reply(shell('<p>비밀번호가 일치하지 않습니다.</p><a href="/admin">다시 로그인</a>'),401);
  for(const [key,until]of sessions)if(until<now)sessions.delete(key);
  if(sessions.size>=1000)return reply('잠시 후 다시 시도해 주세요.',429);
  const next=randomBytes(32).toString('hex');sessions.set(next,now+8*3600000);attempts.delete(ip);
  return reply('',303,{location:afterLogin(form.get('next')),'set-cookie':cookie(r,next,28800)});
 }
 if(!token)return reply(shell(`<section><h2>관리자 로그인</h2><form method="post" action="/admin"><input type="hidden" name="next" value="${afterLogin(new URL(r.url).searchParams.get('next'))}"><label for="password">비밀번호</label><p><input id="password" type="password" name="password" autocomplete="current-password" maxlength="128" required autofocus></p><button>로그인</button></form></section>`));
 const days=[1,7,30].includes(Number(new URL(r.url).searchParams.get('days')))?Number(new URL(r.url).searchParams.get('days')):7;
 const since=new Date(Date.now()+9*3600000-(days-1)*86400000).toISOString().slice(0,10);
 const all=async(sql,...args)=>(await env.DB.prepare(sql).bind(...args).all()).results;
 const summary=(await all("SELECT COUNT(*) requests, SUM(CASE WHEN path='/' AND method='GET' AND status=200 THEN 1 ELSE 0 END) views, COUNT(DISTINCT CASE WHEN path='/' AND method='GET' AND status=200 THEN visitor END) visitors, SUM(CASE WHEN status>=400 THEN 1 ELSE 0 END) errors, ROUND(AVG(duration_ms)) latency FROM traffic_events WHERE day>=?",since))[0];
 const daily=await all("SELECT day,COUNT(*) requests,SUM(CASE WHEN path='/' AND method='GET' AND status=200 THEN 1 ELSE 0 END) views FROM traffic_events WHERE day>=? GROUP BY day ORDER BY day",since);
 const paths=await all('SELECT path,method,COUNT(*) n FROM traffic_events WHERE day>=? GROUP BY path,method ORDER BY n DESC LIMIT 20',since);
 const devices=await all("SELECT device,COUNT(*) n FROM traffic_events WHERE day>=? AND path='/' AND method='GET' GROUP BY device ORDER BY n DESC",since);
 const recent=await all('SELECT created_at,path,method,status,duration_ms,device FROM traffic_events ORDER BY id DESC LIMIT 50');
 const stats=(await all('SELECT COUNT(*) n FROM email_subscriptions'))[0];
 const business=await businessSummary(env.DB,since);
 const groups=groupEvents((await publicSnapshot()).events);
 const interests=await readInterests(env.DB,groups,'');
 const favorites=groups.filter(g=>interests.counts[g.id]>0).sort((a,b)=>interests.counts[b.id]-interests.counts[a.id]).slice(0,20);
 const count=kind=>business.counts[kind]||0;
 const cohort=business.cohort;
 const conversion=cohort.requested?((cohort.confirmed||0)/cohort.requested*100).toFixed(1)+'%':'—';
 const businessHTML=`<section><h2>비즈니스 지표 · 최근 ${days}일</h2><p>행동 수집 시작: ${esc(new Date(business.started).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}))} KST</p><div class="cards">${[['검색',count('search')],['공연 상세 조회',count('detail')],['예매처 이동',count('outbound')],['알림 설정 열기',count('subscribe_open')],['확인 메일 발송',cohort.requested],['신청 건 인증 완료율',conversion]].map(([k,v])=>`<div class="card">${k}<strong>${v}</strong></div>`).join('')}</div><p>선택 기간에 확인 메일 발송이 성공한 ${cohort.requested}건 중 ${cohort.confirmed||0}건이 현재까지 인증을 완료했습니다. 설정 변경·재신청을 포함하며 사람 수가 아닙니다. 최근 신청은 아직 인증 대기 중일 수 있습니다.</p><small>설정 열기는 브라우저 행동 횟수이며 메일 발송·인증과 동일 사용자를 연결하지 않습니다. 확인 메일 발송은 발송 서비스 접수 기준입니다. 클릭은 구매 완료가 아니며, 반복 행동·차단된 수집·알려지지 않은 봇에 의해 실제 사용자 행동과 차이가 있습니다.</small></section>
 <section><h2>검색 수요</h2><p>2~40자 검색어 · 입력을 멈춘 뒤 수집 · 당시 적용된 필터를 포함한 결과 수</p>${table(['검색어','검색 횟수','결과 없음'],business.searches.map(x=>[x.label,x.n,x.empty]))}<h3>찾았지만 결과가 없던 키워드</h3><small>수집 누락뿐 아니라 필터·현재 오픈 일정 범위 때문일 수도 있습니다.</small>${table(['검색어','결과 없음 횟수'],business.empty.map(x=>[x.label,x.n]))}</section>
 <section><h2>공연별 상세 조회 · 예매처 이동</h2>${table(['공연','상세 조회','예매처 이동','이동 방문 추정 합계'],business.performances.map(x=>[x.label,x.details,x.clicks,x.visitors]))}<small>방문 추정은 일별 식별자 기준으로 여러 날 방문하면 중복됩니다.</small><h3>예매처별 이동</h3>${table(['예매처','이동 횟수'],business.sellers.map(x=>[x.platform,x.n]))}</section>
 <section><h2>현재 관심 공연 순위</h2><p>현재 서비스 목록의 누적 관심 등록 상태 · 선택 기간과 무관 · 같은 브라우저 중복 제외</p>${table(['공연','현재 관심 수'],favorites.map(g=>[g.title,interests.counts[g.id]]))}</section>
 <section><h2>현재 구독 키워드 순위</h2><p>현재 인증된 구독 기준 · 선택 기간과 무관 · 개인정보로 보이는 키워드 제외</p>${table(['키워드','구독 수'],business.keywords)}</section>
 <section><h2>일별 구독 · 해지 · 예매처 이동</h2>${table(['날짜 (KST)','확인 메일 발송','인증 완료','해지 완료','예매처 이동'],business.daily.map(x=>[x.day,x.requested,x.confirmed,x.removed,x.clicks]))}<small>인증 완료에는 이전 날짜 신청이 포함됩니다. 해지는 실제 삭제된 구독만 집계합니다. 신청 건 인증 완료율은 위의 연결된 신청 기준을 사용합니다.</small></section>
 <section><h2>공연 알림 발송 상태</h2>${table(['상태','건수'],business.deliveries.map(x=>[({accepted:'발송 서비스 접수 완료',failed:'실패 / 발송 결과 확인 필요',claimed:'처리 중 / 결과 미확인'})[x.status]||x.status,x.n]))}<small>선택 기간에 생성된 보관 중인 발송 이력 기준입니다. 실제 메일함 도착·열람을 뜻하지 않습니다. 해지 시 해당 발송 이력이 삭제되므로 과거 수치가 줄어들 수 있습니다. 발송 제한으로 다음 실행을 기다리는 건은 포함되지 않습니다.</small></section>`;
 const max=Math.max(1,...daily.map(x=>x.requests));
 return reply(shell(`<nav>${[1,7,30].map(n=>`<a class="button" href="/admin?days=${n}">${n===1?'오늘':n+'일'}</a>`).join('')}<form method="post" action="/admin"><input type="hidden" name="action" value="logout"><button>로그아웃</button></form></nav><p>최근 ${days}일 · 한국시간 기준 · 새로고침 시 갱신</p>${businessHTML}<h2>접속 · 운영 상태</h2><div class="cards">${[['페이지 조회',summary.views||0],['방문 추정 합계',summary.visitors||0],['API 포함 요청',summary.requests],['오류 응답',summary.errors||0],['평균 응답 시간',(summary.latency||0)+' ms'],['현재 확인된 구독',stats.n]].map(([k,v])=>`<div class="card">${k}<strong>${v}</strong></div>`).join('')}</div><small>통계는 설치 이후부터 수집합니다. 방문 추정은 IP·브라우저 정보를 일별 비가역 식별자로 집계한 값으로, 실제 사람 수가 아닙니다. 여러 날 방문하면 중복 계산됩니다. 봇 방문이 포함될 수 있습니다. 원본 IP·이메일·인증 토큰은 분석 로그에 기록하지 않습니다. 검색어는 개인정보로 보이는 값을 제외하고 집계합니다. 보관 기간은 30일입니다.</small><section><h2>일별 요청</h2>${daily.map(d=>`<div>${esc(d.day)} · ${d.requests}건 <meter min="0" max="${max}" value="${d.requests}"></meter></div>`).join('')||'<p>수집된 데이터가 없습니다.</p>'}</section><section><h2>사용 경로</h2>${table(['경로','방식','요청 수'],paths.map(x=>[x.path,x.method,x.n]))}</section><section><h2>접속 기기 · 페이지 요청 기준</h2>${table(['기기','요청 수'],devices.map(x=>[x.device,x.n]))}</section><section><h2>최근 요청 50건 · 전체 기간</h2>${table(['시각 (KST)','경로','방식','상태','응답 ms','기기'],recent.map(x=>[new Date(x.created_at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}),x.path,x.method,x.status,x.duration_ms,x.device]))}</section>`));
}
let cleaned=0;
export async function recordTraffic({path,method,status,duration,ip,ua}){
 if(!env.ANALYTICS_SECRET||['127.0.0.1','::1','::ffff:127.0.0.1'].includes(ip))return;
 const now=new Date(),day=new Date(now.getTime()+9*3600000).toISOString().slice(0,10);
 const visitor=createHmac('sha256',env.ANALYTICS_SECRET).update(day+'|'+ip+'|'+ua.slice(0,512)).digest('hex');
 const device=/bot|crawler|spider/i.test(ua)?'Bot':/mobile|android|iphone|ipad/i.test(ua)?'Mobile':'Desktop / 기타';
 await env.DB.prepare('INSERT INTO traffic_events(created_at,day,path,method,status,duration_ms,visitor,device) VALUES (?,?,?,?,?,?,?,?)').bind(now.toISOString(),day,path,method,status,duration,visitor,device).run();
 if(Date.now()-cleaned>3600000){await env.DB.prepare('DELETE FROM traffic_events WHERE created_at<?').bind(new Date(Date.now()-30*86400000).toISOString()).run();cleaned=Date.now();}
}
