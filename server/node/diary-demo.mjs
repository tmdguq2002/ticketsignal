// Public fixtures only. The configured private root is used solely for the overlap guard.
import {readFile,realpath} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {dirname,join,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseDiary,SECTIONS,TEXT_BYTE_LIMIT,validDate} from '../diary-format.mjs';
import {vaultGraph,readNote,vaultPath} from './vault-graph.mjs';
import {diaryDays,townOf,loadStore,loadCanon} from './smallville-build.mjs';
import {diaryHtml,graphHtml,smallvilleHtml} from './diary-html.mjs';

// Fixed to the repository root, independent of cwd: walk up from this module (server/node/ or the dist/node/ bundle)
// to the first folder holding package.json and examples/sample-vault. Deliberately not configurable by environment.
function findDemoVault(){
 for(let dir=dirname(fileURLToPath(import.meta.url));;dir=dirname(dir)){
  const vault=join(dir,'examples','sample-vault');
  if(existsSync(join(dir,'package.json'))&&existsSync(join(vault,'Diary')))return vault;
  if(dirname(dir)===dir)return null;
 }
}
const FOUND=findDemoVault();
export const DEMO_VAULT=FOUND??resolve('examples/sample-vault');
const headers={'cache-control':'public, max-age=300','x-robots-tag':'noindex','referrer-policy':'same-origin'};
const reply=(body,type,status=200)=>new Response(body,{status,headers:{...headers,'content-type':type+'; charset=utf-8'}});
const json=(body,status=200)=>reply(JSON.stringify(body),'application/json',status);
const unavailable=()=>json({error:'체험 모드를 사용할 수 없습니다.'},503);
const unsupported=()=>json({error:'지원하지 않는 형식입니다.'},400);
const canonical=async path=>realpath(path).catch(()=>resolve(path));
const within=(a,b)=>a===b||a.startsWith(b.endsWith(sep)?b:b+sep);
// Lazy, once per module instance; never enumerate or read the private vault.
let guard;
const safe=()=>guard??=(async()=>{if(!FOUND)return false;const [demo,privateRoot]=await Promise.all([canonical(DEMO_VAULT),canonical(vaultPath())]);return !within(demo,privateRoot)&&!within(privateRoot,demo);})();
const readOrNull=path=>readFile(path,'utf8').catch(error=>{if(error.code==='ENOENT')return null;throw error;});
const days=()=>diaryDays(join(DEMO_VAULT,'Diary'));

export async function demoDiaryPage(request){
 if(!await safe())return unavailable();
 const url=new URL(request.url),format=url.searchParams.get('format');
 if(!format)return reply(diaryHtml({demo:true}),'text/html');
 if(!['json','md'].includes(format))return unsupported();
 const sample=await days(),today=sample.at(-1)?.date;
 if(!today)return unavailable();
 const date=url.searchParams.get('date')??today;
 if(!validDate(date))return json({error:'날짜가 올바르지 않습니다.'},400);
 const markdown=await readNote('Diary/'+date+'.md',DEMO_VAULT);
 if(format==='md')return markdown===null?json({error:'노트를 찾을 수 없어요.'},404):reply(markdown,'text/markdown');
 const messages=JSON.parse(await readOrNull(join(DEMO_VAULT,'.diary-chat',date+'.json'))||'[]');
 return json({demo:true,date,today,exists:markdown!==null,markdown,...(markdown===null?{meta:{mood:null,energy:null,people:[],tags:[],updated:null},sections:{}}:parseDiary(markdown)),fields:SECTIONS,limit:TEXT_BYTE_LIMIT,messages,entries:sample.toReversed().map(day=>({date:day.date,summary:day.summary.slice(0,120)}))});
}

export async function demoGraphPage(request){
 if(!await safe())return unavailable();
 const format=new URL(request.url).searchParams.get('format');
 if(!format)return reply(graphHtml({demo:true}),'text/html');
 if(format==='json')return json(await vaultGraph(DEMO_VAULT));
 if(format==='note'){
  const text=await readNote(new URL(request.url).searchParams.get('id')||'',DEMO_VAULT);
  return text===null?json({error:'노트를 찾을 수 없어요.'},404):json({text});
 }
 return unsupported();
}

export async function demoSmallvillePage(request){
 if(!await safe())return unavailable();
 const format=new URL(request.url).searchParams.get('format');
 if(!format)return reply(smallvilleHtml({demo:true}),'text/html');
 if(format!=='json')return unsupported();
 // Fictional canon from the sample vault replaces every default name/note/role the town uses.
 const sample=await days(),store=await loadStore(DEMO_VAULT),town=townOf(store,sample,await loadCanon(DEMO_VAULT));
 return json({town,pending:[],building:null,failed:[]});
}
