import {graphHtml} from './diary-html.mjs';
export {graphHtml} from './diary-html.mjs';
import {isAdmin} from './dashboard.mjs';
import {readNote,vaultGraph} from './vault-graph.mjs';

const privateHeaders={'cache-control':'no-store','x-robots-tag':'noindex, nofollow','referrer-policy':'same-origin'};
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8',...privateHeaders}});



export async function graphPage(r){
 const url=new URL(r.url),format=url.searchParams.get('format');
 if(!isAdmin(r))return format?json({error:'로그인이 필요합니다.'},401):new Response('',{status:303,headers:{location:'/admin?next=/diary/graph',...privateHeaders}});
 if(!format)return new Response(graphHtml(),{headers:{'content-type':'text/html; charset=utf-8',...privateHeaders}});
 if(format==='json')return json(await vaultGraph());
 if(format==='note'){
  const text=await readNote(url.searchParams.get('id')||'');
  return text===null?json({error:'노트를 찾을 수 없어요.'},404):json({text});
 }
 return json({error:'지원하지 않는 형식입니다.'},400);
}
