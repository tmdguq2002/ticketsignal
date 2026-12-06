import {emailHtml} from './email-html.mjs';
import {sendEmail as gmailSend,gmailStatus} from './gmail.mjs';
const valid=value=>typeof value==='string'&&/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(value)&&value.length<=254;
export function mailStatus(c){
 if(c.MAIL_PROVIDER!=='resend')return gmailStatus(c);
 const missing=['RESEND_API_KEY','MAIL_FROM'].filter(k=>!c[k]);
 const mode=['test','live'].includes(c.MAIL_MODE)?c.MAIL_MODE:'disabled';
 return {provider:'resend',mode,ready:!missing.length&&valid(c.MAIL_FROM)&&mode!=='disabled',missing,publicSubscriptionsEnabled:mode==='live'&&c.SUBSCRIPTIONS_ENABLED==='true'};
}
export async function sendEmail(c,message,fetcher=fetch){
 if(c.MAIL_PROVIDER!=='resend')return gmailSend(c,message,fetcher);
 if(c.MAIL_MODE!=='live')throw Error('RESEND_NOT_LIVE');
 return transport(c,message,fetcher);
}
export async function sendTestEmail(c,fetcher=fetch){
 if(c.MAIL_PROVIDER!=='resend'||c.MAIL_MODE!=='test'||!valid(c.MAIL_TEST_TO))throw Error('RESEND_TEST_NOT_READY');
 return transport(c,{to:c.MAIL_TEST_TO,subject:'[티켓시그널] 이메일 연결 테스트',text:'티켓시그널의 Resend 발송 연결 테스트입니다. 이 메일은 구독 신청이나 공연 알림이 아닙니다.\nhttps://ticket-signal.co.kr'},fetcher);
}
async function transport(c,m,fetcher){
 if(!mailStatus(c).ready)throw Error('RESEND_NOT_READY');
 if(!valid(m.to)||typeof m.subject!=='string'||/[\r\n]/.test(m.subject)||m.subject.length>200||typeof m.text!=='string'||m.text.length>50000)throw Error('INVALID_MESSAGE');
 await new Promise(resolve=>setTimeout(resolve,600));
 let r;
 try{r=await fetcher('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${c.RESEND_API_KEY}`,'Content-Type':'application/json'},body:JSON.stringify({from:`티켓시그널 <${c.MAIL_FROM}>`,to:[m.to],subject:m.subject,text:m.text,html:emailHtml(m)}),signal:AbortSignal.timeout(20000)});}catch{throw Error('RESEND_DELIVERY_UNKNOWN');}
 if(!r.ok)throw Error(r.status>=500?'RESEND_DELIVERY_UNKNOWN':`RESEND_REJECTED_${r.status}`);
 let data;try{data=await r.json();}catch{throw Error('RESEND_DELIVERY_UNKNOWN');}
 if(typeof data.id!=='string'||!data.id)throw Error('RESEND_DELIVERY_UNKNOWN');
 return {messageId:data.id,status:'accepted'};
}
