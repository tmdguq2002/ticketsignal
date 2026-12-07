import {smallvilleHtml} from './diary-html.mjs';
export {smallvilleHtml} from './diary-html.mjs';
// Smallville page: /diary/smallville. The town is built in smallville-build.mjs.
import {isAdmin} from './dashboard.mjs';
import {diaryDays,isPending,loadCanon,loadStore,startTownBuild,state,townOf} from './smallville-build.mjs';

const privateHeaders={'cache-control':'no-store','x-robots-tag':'noindex, nofollow','referrer-policy':'same-origin'};
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8',...privateHeaders}});



export async function smallvillePage(r){
 const url=new URL(r.url),format=url.searchParams.get('format');
 if(!isAdmin(r))return format?json({error:'로그인이 필요합니다.'},401):new Response('',{status:303,headers:{location:'/admin?next=/diary/smallville',...privateHeaders}});
 if(!format)return new Response(smallvilleHtml(),{headers:{'content-type':'text/html; charset=utf-8',...privateHeaders}});
 if(format!=='json')return json({error:'지원하지 않는 형식입니다.'},400);
 const days=await diaryDays(),store=await loadStore();
 const pending=days.filter(day=>isPending(store,day)).map(day=>day.date);
 if(pending.length)startTownBuild();
 const failed=days.filter(day=>!store.days[day.date]&&state.failed.has(day.date)).map(day=>day.date);
 return json({town:townOf(store,days,await loadCanon()),pending,building:state.current,failed});
}
