// Best effort only: navigation and subscriptions must not depend on analytics.
const recent=new Map();
let windowStart=Date.now(),sent=0;
export function track(kind,data={}){
 const now=Date.now();if(now-windowStart>60000){windowStart=now;sent=0;recent.clear();}
 const key=JSON.stringify([kind,data]);if(sent>=40||now-(recent.get(key)||0)<1500)return;
 recent.set(key,now);sent++;
 fetch('/api/analytics',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind,...data}),keepalive:true}).catch(()=>{});
}
