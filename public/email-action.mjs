const token=new URLSearchParams(location.hash.slice(1)).get('token');

const action=location.pathname.endsWith('/confirm')?'confirm':'unsubscribe';
const button=document.querySelector('#action'),result=document.querySelector('#result');
button.disabled=!token;
if(token)result.textContent='아래 버튼을 눌러 완료해 주세요.';
if(!token){button.disabled=true;result.textContent='메일에 있는 링크를 다시 열어 주세요.';}
button.addEventListener('click',async()=>{
 button.disabled=true;
 result.textContent='처리 중입니다. 잠시 기다려 주세요.';
 try{const r=await fetch('/api/subscriptions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,token}),signal:AbortSignal.timeout(15000)});const data=await r.json();if(!r.ok)throw Error(data.error);
 if(action==='confirm'){
  result.textContent=data.active?'구독이 활성화됐어요. 오픈 24시간 전부터 매시간 일정을 확인해 알려드립니다.':'이미 확인한 링크이거나 유효기간이 지난 링크입니다. 앞서 확인 버튼을 눌렀다면 구독은 유지되며 다시 신청할 필요가 없습니다.';
  if(data.active){const manage=document.createElement('a');manage.href='/email/manage';manage.textContent='내 알림 관리';result.after(manage);const link=document.createElement('a');link.href='/email/unsubscribe#token='+data.unsubscribeToken;link.textContent='구독 해지';result.after(link);}
 }else{result.textContent=data.removed?'구독을 해지하고 저장 정보를 삭제했어요.':'유효하지 않은 링크입니다. 메일의 해지 링크를 다시 열어 주세요.';}
 }catch(e){result.textContent=e.name==='TimeoutError'?'응답이 늦어지고 있습니다. 다시 시도해 주세요.':(e.message||'처리하지 못했습니다. 다시 시도해 주세요.');button.disabled=false;}
});
