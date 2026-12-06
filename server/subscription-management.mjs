import {hash,hmac,limit,budget,mailEnabled,signManagement,signUnsubscribe,unsubscribe} from './subscriptions.mjs';
import {normalizeKeywords,validateSubscription} from '../public/core.mjs';
const iso=n=>new Date(n).toISOString();
export async function verifyManagement(c,token,scope,now=Date.now()){
 if(!c.SUBSCRIPTION_SECRET||typeof token!=='string'||!/^[-a-f0-9]{36}\.\d{13}\.[a-f0-9]{64}$/.test(token))return null;
 const [id,expiry,sig]=token.split('.');if(Number(expiry)<=now)return null;
 const expected=await hmac(c,'management:'+scope+':'+id+'.'+expiry);let diff=0;for(let i=0;i<64;i++)diff|=sig.charCodeAt(i)^expected.charCodeAt(i);
 return diff?null:id;
}
export function managementAPI(db,c,send){
 const reply=(data,status=200,headers={})=>Response.json(data,{status,headers:{'cache-control':'no-store','referrer-policy':'no-referrer','x-robots-tag':'noindex',...headers}});
 const cookie=(r,value,age)=>`ts_subscription=${value}; Path=/api/subscription-management; HttpOnly; SameSite=Strict; Max-Age=${age}${new URL(r.url).protocol==='https:'?'; Secure':''}`;
 return async r=>{
  if(r.method!=='POST')return reply({error:'허용되지 않은 요청입니다.'},405);
  if(r.headers.get('origin')!==new URL(r.url).origin)return reply({error:'허용되지 않은 요청입니다.'},403);
  if(!r.headers.get('content-type')?.startsWith('application/json'))return reply({error:'JSON 요청이 필요합니다.'},415);
  try{
   let b;try{const raw=await r.text();if(raw.length>4096)return reply({error:'요청이 너무 큽니다.'},413);b=JSON.parse(raw);}catch{return reply({error:'잘못된 요청입니다.'},400);}
   const now=Date.now();
   if(b?.action==='request'){
    if(typeof b.email!=='string'||b.email.length>254||! /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email.trim()))return reply({error:'올바른 이메일 주소를 입력해 주세요.'},400);
    if(!mailEnabled(c))return reply({error:'메일 발송을 이용할 수 없습니다. 잠시 후 다시 시도해 주세요.'},503);
    const email=b.email.trim().toLowerCase(),ip=r.headers.get('cf-connecting-ip')||'unknown';
    const generic={message:'활성 구독이 있는 주소라면 관리 링크를 보내드립니다. 스팸함도 확인해 주세요. 재요청은 10분 뒤 가능합니다.'};
    if(!await limit(db,'manage-ip:'+await hash(ip)+':'+Math.floor(now/3600000),5,iso(now+7200000)))return reply(generic);
    const cooldown=await db.prepare('INSERT INTO email_limits(key,count,expires_at) VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET expires_at=excluded.expires_at WHERE email_limits.expires_at<=? RETURNING key').bind('manage-email:'+await hash(email),iso(now+600000),iso(now)).first();
    if(!cooldown)return reply(generic);
    const sub=await db.prepare('SELECT id FROM email_subscriptions WHERE email=?').bind(email).first();
    if(sub&&await budget(db,now,c)){
     try{await send({to:email,subject:'[티켓시그널] 내 알림 관리 링크',text:`아래 링크에서 등록된 키워드를 확인·수정하거나 구독을 해지할 수 있습니다.\n\n${c.SITE_ORIGIN}/email/manage#token=${await signManagement(c,sub.id)}\n\n링크는 24시간 유효하며, 관리 화면에서 인증하면 1시간 동안 이용할 수 있습니다. 다른 사람에게 공유하지 마세요. 직접 요청하지 않았다면 이 메일을 무시하세요.`});}catch{console.error('Management email send failed');}
    }
    return reply(generic);
   }
   if(b?.action==='logout')return reply({ok:true},200,{'set-cookie':cookie(r,'',0)});
   const token=b?.action==='exchange'?b.token:r.headers.get('cookie')?.match(/(?:^|;\s*)ts_subscription=([^;]+)/)?.[1];
   const id=await verifyManagement(c,token,b?.action==='exchange'?'link':'session');
   const sub=id?await db.prepare('SELECT id,email,keywords,verified_at FROM email_subscriptions WHERE id=?').bind(id).first():null;
   if(!sub)return reply({error:'인증이 만료되었거나 활성 구독이 없습니다. 관리 링크를 다시 받아 주세요.'},401,{'set-cookie':cookie(r,'',0)});
   const view=()=>({email:sub.email,keywords:JSON.parse(sub.keywords),verifiedAt:sub.verified_at,active:true});
   if(b.action==='exchange')return reply(view(),200,{'set-cookie':cookie(r,await signManagement(c,id,'session'),3600)});
   if(b.action==='read')return reply(view());
   if(b.action==='update'){
    if(!Array.isArray(b.keywords)||b.keywords.some(k=>typeof k!=='string'))return reply({error:'키워드를 확인해 주세요.'},400);
    const keywords=normalizeKeywords(b.keywords.join(','));
    if(validateSubscription({email:sub.email,keywords,consent:true})||keywords.some(k=>k.length<2))return reply({error:'키워드는 각 2~40자, 1~10개 입력해 주세요.'},400);
    // Invalidate any older pending revision so its confirmation cannot overwrite this edit.
    await db.batch([db.prepare('UPDATE email_subscriptions SET keywords=? WHERE id=?').bind(JSON.stringify(keywords),id),db.prepare('DELETE FROM email_pending WHERE email=?').bind(sub.email)]);
    sub.keywords=JSON.stringify(keywords);return reply({...view(),message:'키워드를 저장했습니다. 다음 알림 확인부터 적용됩니다.'});
   }
   if(b.action==='delete'){
    if(b.confirm!==true)return reply({error:'삭제 확인이 필요합니다.'},400);
    await unsubscribe(db,c,await signUnsubscribe(c,id));return reply({removed:true},200,{'set-cookie':cookie(r,'',0)});
   }
   return reply({error:'잘못된 요청입니다.'},400);
  }catch{return reply({error:'처리하지 못했습니다. 잠시 후 다시 시도해 주세요.'},503);}
 };
}
