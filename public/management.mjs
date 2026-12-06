const $=s=>document.querySelector(s),status=$('#status');
let token=new URLSearchParams(location.hash.slice(1)).get('token');
function screen(id){for(const name of ['authenticate','link-confirm','subscription'])$('#'+name).hidden=name!==id;}
async function api(action,data={}){const r=await fetch('/api/subscription-management',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...data}),signal:AbortSignal.timeout(15000)});const body=await r.json();if(!r.ok){if(r.status===401)screen('authenticate');throw Error(body.error||'처리하지 못했습니다.');}return body;}
function show(data){screen('subscription');$('#address').textContent=data.email;$('#keywords').value=data.keywords.join(', ');status.textContent=data.message||'등록된 알림을 확인하고 관리하세요.';}
async function action(button,fn){button.disabled=true;status.textContent='처리 중입니다…';try{await fn();}catch(e){status.textContent=e.name==='TimeoutError'?'응답이 늦어지고 있습니다. 다시 시도해 주세요.':e.message;}finally{button.disabled=false;}}
$('#request-form').onsubmit=e=>{e.preventDefault();action(e.submitter||e.target.querySelector('button'),async()=>{const data=await api('request',{email:$('#email').value.trim()});status.textContent=data.message;});};
$('#exchange').onclick=e=>action(e.target,async()=>{show(await api('exchange',{token}));token=null;history.replaceState(null,'',location.pathname);});
$('#edit-form').onsubmit=e=>{e.preventDefault();action(e.submitter||e.target.querySelector('button'),async()=>{show(await api('update',{keywords:$('#keywords').value.split(',').map(k=>k.trim()).filter(Boolean)}));});};
$('#logout').onclick=e=>action(e.target,async()=>{await api('logout');screen('authenticate');$('#address').textContent='';$('#keywords').value='';status.textContent='로그아웃했습니다.';});
$('#delete-consent').onchange=e=>{$('#delete').disabled=!e.target.checked;};
$('#delete').onclick=e=>{if(!$('#delete-consent').checked)return;action(e.target,async()=>{await api('delete',{confirm:true});try{const key='ticket-signal-demo-v1',value=JSON.parse(localStorage.getItem(key));if(value&&typeof value==='object'&&'subscription' in value){value.subscription=null;localStorage.setItem(key,JSON.stringify(value));}}catch{}screen('authenticate');$('#address').textContent='';$('#keywords').value='';status.textContent='구독을 해지하고 저장 정보를 삭제했습니다.';});};
if(token){screen('link-confirm');status.textContent='메일 링크를 확인했습니다. 아래 버튼을 눌러 주세요.';}else{try{show(await api('read'));}catch{screen('authenticate');status.textContent='본인 확인 후 구독 내용을 관리할 수 있습니다.';}}
