import {isAdmin} from './dashboard.mjs';
import {readNote,vaultGraph} from './vault-graph.mjs';

const privateHeaders={'cache-control':'no-store','x-robots-tag':'noindex, nofollow','referrer-policy':'same-origin'};
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8',...privateHeaders}});

const page=`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>노트 우주 · 티켓시그널</title><style>
:root{color-scheme:dark;--bg:#07060f;--panel:#15131f;--ink:#eeecf6;--muted:#a9a4bb;--line:#363247;--accent:#a893f5;--tag:#f2c572}
*{box-sizing:border-box}html,body{height:100%}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.7 system-ui,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;overflow:hidden}
#sky{position:fixed;inset:0;width:100%;height:100%;display:block;touch-action:none;cursor:grab}#sky.grabbing{cursor:grabbing}#sky.over{cursor:pointer}
.top{position:fixed;top:0;left:0;right:0;display:flex;gap:12px;align-items:baseline;flex-wrap:wrap;padding:14px 16px;pointer-events:none}.top>*{pointer-events:auto}h1{font-size:20px;margin:0}a{color:var(--accent)}.muted{color:var(--muted);font-size:14px}
.legend{position:fixed;left:16px;bottom:14px;display:flex;gap:14px;flex-wrap:wrap;font-size:13px;color:var(--muted);pointer-events:none}.dot{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:5px}
#list-box{position:fixed;left:16px;top:58px;max-width:min(300px,calc(100vw - 32px));max-height:calc(100vh - 120px);overflow:auto;background:color-mix(in srgb,var(--panel) 88%,transparent);border:1px solid var(--line);border-radius:10px;padding:4px 12px;font-size:14px}#list-box summary{cursor:pointer;padding:4px 0}
button{font:inherit;color:inherit;background:transparent;border:0;padding:4px 0;text-align:left;cursor:pointer}button:hover{color:var(--accent)}:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
#list{list-style:none;margin:0;padding:0}
#panel{position:fixed;top:0;right:0;bottom:0;width:min(420px,100vw);background:var(--panel);border-left:1px solid var(--line);padding:18px 20px 32px;overflow:auto}#panel[hidden],[hidden]{display:none!important}
#panel h2{font-size:20px;margin:0;overflow-wrap:anywhere}.panel-head{display:flex;justify-content:space-between;gap:12px;align-items:flex-start}#close{color:var(--muted);padding:0 6px;font-size:22px;line-height:1.2}
#content{overflow-wrap:anywhere}#content h3{font-size:18px;margin:20px 0 6px}#content h4,#content h5,#content h6{font-size:16px;margin:16px 0 4px}#content p{margin:6px 0}#content ul{padding-left:20px;margin:6px 0}#content li.task{list-style:none;margin-left:-20px}#content blockquote{margin:8px 0;padding-left:12px;border-left:3px solid var(--line);color:var(--muted)}#content pre,#content code{font:14px ui-monospace,Menlo,Consolas,monospace}#content pre{white-space:pre-wrap;background:#0d0b16;padding:10px;border-radius:8px}#content .wikilink{color:var(--accent);text-decoration:underline;padding:0}
.panel-links{display:flex;gap:14px;font-size:14px;margin-top:18px}
@media (max-width:700px){#panel{top:auto;left:0;width:100%;height:58vh;border-left:0;border-top:1px solid var(--line);border-radius:16px 16px 0 0}.legend{display:none}}
</style></head><body><canvas id="sky" aria-label="노트 연결 그래프. 같은 내용은 노트 목록에서도 열 수 있습니다." role="img"></canvas>
<div class="top"><h1>노트 우주</h1><span class="muted" id="counts">불러오는 중…</span><a href="/diary">일기로 돌아가기</a></div>
<details id="list-box"><summary>노트 목록</summary><ul id="list"></ul></details>
<div class="legend"><span><span class="dot" style="background:var(--accent)"></span>노트</span><span><span class="dot" style="background:var(--tag)"></span>태그</span></div>
<aside id="panel" aria-labelledby="panel-title" hidden><div class="panel-head"><h2 id="panel-title" tabindex="-1"></h2><button id="close" type="button" aria-label="닫기">×</button></div><div id="content"></div><div class="panel-links" id="panel-links"></div></aside>
<script type="module" src="/diary-graph.mjs?v=1"></script></body></html>`;

export async function graphPage(r){
 const url=new URL(r.url),format=url.searchParams.get('format');
 if(!isAdmin(r))return format?json({error:'로그인이 필요합니다.'},401):new Response('',{status:303,headers:{location:'/admin?next=/diary/graph',...privateHeaders}});
 if(!format)return new Response(page,{headers:{'content-type':'text/html; charset=utf-8',...privateHeaders}});
 if(format==='json')return json(await vaultGraph());
 if(format==='note'){
  const text=await readNote(url.searchParams.get('id')||'');
  return text===null?json({error:'노트를 찾을 수 없어요.'},404):json({text});
 }
 return json({error:'지원하지 않는 형식입니다.'},400);
}
