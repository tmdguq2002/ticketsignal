import {createHmac} from 'node:crypto';
export const kstDay=now=>new Date(now+9*3600000).toISOString().slice(0,10);
// Do not retain likely contact information, URLs, tokens or long free-form text.
export function safeKeyword(value){
 if(typeof value!=='string')return '';
 const text=value.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
 if(text.length<2||text.length>40||/@|https?:|www\.|\d[\d\s()+.-]{6,}\d|[a-f0-9]{24,}|[\u0000-\u001f]/i.test(text))return '';
 return text;
}
export function businessAnalytics(db,secret){
 let cleaned=0;
 const digest=value=>createHmac('sha256',secret).update(value).digest('hex');
 async function record({kind,label='',entity='',platform='',resultCount=0,flow='',ip='',ua=''},now=Date.now()){
  if(!secret)return;
  if(now-cleaned>3600000){await db.prepare('DELETE FROM business_events WHERE created_at<?').bind(new Date(now-30*86400000).toISOString()).run();cleaned=now;}
  const day=kstDay(now),visitor=ip?digest(day+'|'+ip+'|'+ua.slice(0,512)):'';
  await db.prepare('INSERT OR IGNORE INTO business_events(created_at,day,kind,visitor,label,entity,platform,result_count,flow) VALUES (?,?,?,?,?,?,?,?,?)').bind(new Date(now).toISOString(),day,kind,visitor,label,entity,platform,resultCount,flow?digest('flow|'+flow):'').run();
 }
 async function subscription(kind,flow){try{await record({kind,flow});}catch{console.error('Subscription analytics write failed');}}
 async function receive(request,groups){
  const reply=(status)=>new Response(null,{status,headers:{'cache-control':'no-store'}});
  if(request.headers.get('origin')!==new URL(request.url).origin)return reply(403);
  if(!request.headers.get('content-type')?.startsWith('application/json'))return reply(415);
  let b;try{b=await request.json();}catch{return reply(400);}
  if(!b||!['search','detail','outbound','subscribe_open'].includes(b.kind))return reply(400);
  const ua=request.headers.get('user-agent')||'',ip=request.headers.get('cf-connecting-ip')||'';
  if(/bot|crawler|spider/i.test(ua))return reply(204);
  const data={kind:b.kind,ip,ua};
  if(b.kind==='search'){
   data.label=safeKeyword(b.query);if(!data.label)return reply(204);
   if(!Number.isInteger(b.count)||b.count<0||b.count>10000)return reply(400);
   data.resultCount=b.count;
  }else if(['detail','outbound'].includes(b.kind)){
   const group=groups.find(g=>g.id===b.id||g.schedules.some(e=>e.id===b.id));if(!group)return reply(400);
   data.entity=group.id;data.label=group.title.slice(0,200);
   if(b.kind==='outbound'){const event=group.schedules.find(e=>e.id===b.id);if(!event)return reply(400);data.platform=event.platform;}
  }
  await record(data);return reply(204);
 }
 return {record,subscription,receive};
}
export async function businessSummary(db,since){
 const all=async(sql,...args)=>(await db.prepare(sql).bind(...args).all()).results;
 const counts=await all('SELECT kind,COUNT(*) n FROM business_events WHERE day>=? GROUP BY kind',since);
 const searches=await all("SELECT label,COUNT(*) n,SUM(result_count=0) empty FROM business_events WHERE day>=? AND kind='search' GROUP BY label ORDER BY n DESC LIMIT 20",since);
 const empty=await all("SELECT label,COUNT(*) n FROM business_events WHERE day>=? AND kind='search' AND result_count=0 GROUP BY label ORDER BY n DESC LIMIT 20",since);
 const performances=await all("SELECT entity,MAX(label) label,SUM(kind='detail') details,SUM(kind='outbound') clicks,COUNT(DISTINCT CASE WHEN kind='outbound' THEN visitor END) visitors FROM business_events WHERE day>=? AND kind IN ('detail','outbound') GROUP BY entity ORDER BY clicks DESC,details DESC LIMIT 20",since);
 const sellers=await all("SELECT platform,COUNT(*) n FROM business_events WHERE day>=? AND kind='outbound' GROUP BY platform ORDER BY n DESC",since);
 const cohort=(await all("SELECT COUNT(*) requested,SUM(EXISTS(SELECT 1 FROM business_events c WHERE c.kind='subscription_confirmed' AND c.flow=r.flow)) confirmed FROM business_events r WHERE r.kind='subscription_requested' AND r.day>=?",since))[0];
 const daily=await all("SELECT day,SUM(kind='subscription_requested') requested,SUM(kind='subscription_confirmed') confirmed,SUM(kind='unsubscribed') removed,SUM(kind='outbound') clicks FROM business_events WHERE day>=? GROUP BY day ORDER BY day",since);
 const deliveries=await all("SELECT status,COUNT(*) n FROM email_deliveries WHERE status!='alias' AND date(created_at,'+9 hours')>=? GROUP BY status",since);
 const keywords=new Map();
 for(const row of await all('SELECT keywords FROM email_subscriptions')){try{for(const k of new Set(JSON.parse(row.keywords).map(safeKeyword).filter(Boolean)))keywords.set(k,(keywords.get(k)||0)+1);}catch{}}
 const started=(await all("SELECT value FROM analytics_metadata WHERE key='business_started_at'"))[0]?.value;
 return {counts:Object.fromEntries(counts.map(x=>[x.kind,x.n])),searches,empty,performances,sellers,cohort,daily,deliveries,keywords:[...keywords].sort((a,b)=>b[1]-a[1]).slice(0,20),started};
}
