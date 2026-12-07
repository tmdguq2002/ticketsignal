import {demoDiaryPage,demoGraphPage,demoSmallvillePage} from './diary-demo.mjs';
import {managementPage} from '../management-page.mjs';
import {managementAPI} from '../subscription-management.mjs';
import {sendEmail} from '../mail.mjs';
import {adminPage,recordTraffic} from './dashboard.mjs';
import {diaryPage} from './diary.mjs';
import {graphPage} from './diary-graph.mjs';
import {smallvillePage} from './smallville.mjs';
import {createServer} from 'node:http';
import {readFile,realpath} from 'node:fs/promises';
import {clientAddress,createRateLimiter,isLoopback,securityHeaders} from './security.mjs';
import {resolve,extname,sep} from 'node:path';
import {env,analytics} from './runtime.mjs';
import {publicSnapshot} from '../store';
import {groupEvents} from '../../public/grouping.mjs';
import * as home from '../../app/route';
import * as events from '../../app/api/events/route';
import * as interests from '../../app/api/interests/route';
import * as subscriptions from '../../app/api/subscriptions/route';
import * as confirm from '../../app/email/confirm/route';
import * as unsubscribe from '../../app/email/unsubscribe/route';
const host=process.env.HOST||'127.0.0.1',port=Number(process.env.PORT||4174);
const origin=new URL(process.env.SITE_ORIGIN||`http://127.0.0.1:${port}`).origin;
const trustProxy=process.env.TRUST_PROXY_LOOPBACK==='true';
if(trustProxy&&!isLoopback(host))throw Error('Trusted proxy mode requires a loopback listener');
const rateLimit=createRateLimiter();
const analyticsLimit=createRateLimiter({writeLimit:60});
const allowedHost=new URL(origin).host;
const PRIVATE_PATHS=new Set(['/admin','/diary','/diary/graph','/diary/smallville','/api/analytics']);
const routes=new Map([['/diary/demo',{GET:demoDiaryPage}],['/diary/demo/graph',{GET:demoGraphPage}],['/diary/demo/smallville',{GET:demoSmallvillePage}],['/email/manage',{GET:managementPage}],['/api/subscription-management',{POST:managementAPI(env.DB,env,m=>sendEmail(env,m))}],['/api/analytics',{POST:async r=>analytics.receive(r,groupEvents((await publicSnapshot()).events))}],['/admin',{GET:adminPage,POST:adminPage}],['/diary',{GET:diaryPage,POST:diaryPage}],['/diary/graph',{GET:graphPage}],['/diary/smallville',{GET:smallvillePage}],['/',home],['/api/events',events],['/api/interests',interests],['/api/subscriptions',subscriptions],['/email/confirm',confirm],['/email/unsubscribe',unsubscribe]]);
const publicDir=resolve('public');
const mime={'.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.html':'text/html; charset=utf-8'};
const server=createServer(async(req,res)=>{
 securityHeaders(res);
 req.setTimeout(15000,()=>req.destroy());
 try{
  const localHost=isLoopback(req.socket.remoteAddress)&&['127.0.0.1:'+port,'localhost:'+port,'[::1]:'+port].includes(req.headers.host);
  if(req.headers.host!==allowedHost&&!localHost){res.writeHead(421);res.end('Misdirected request');return;}
  const client=clientAddress(req,trustProxy);
  const limit=(req.url==='/api/analytics'?analyticsLimit:rateLimit)(client,req.method);
  if(!limit.allowed){res.writeHead(429,{'content-type':'application/json','cache-control':'no-store','retry-after':String(limit.retryAfter)});res.end(JSON.stringify({error:'요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.'}));return;}
  let path;try{path=new URL(req.url,'http://localhost').pathname;decodeURIComponent(path);}catch{res.writeHead(400);res.end('Bad request');return;}
  const method=req.method||'GET',handlers=routes.get(path);
  if(handlers&&!PRIVATE_PATHS.has(path)){const started=Date.now();res.once('finish',()=>{recordTraffic({path,method,status:res.statusCode,duration:Date.now()-started,ip:client,ua:String(req.headers['user-agent']||'')}).catch(()=>console.error('Analytics write failed'));});}
  let response;
  if(handlers){
   const handler=handlers[method==='HEAD'?'GET':method];
   if(!handler)response=new Response('Method not allowed',{status:405,headers:{allow:Object.keys(handlers).join(', ')}});
   else{
    const chunks=[];let size=0;
    for await(const chunk of req){size+=chunk.length;if(size>8192){res.writeHead(413);res.end('Request too large');return;}chunks.push(chunk);}
    const headers=new Headers();for(const [key,value]of Object.entries(req.headers)){if(value!==undefined)headers.set(key,Array.isArray(value)?value.join(', '):value);}
    // Never trust client-supplied hosting identity or IP headers.
    headers.delete('oai-authenticated-user-email');headers.set('cf-connecting-ip',client);
    const request=new Request(origin+path+new URL(req.url,origin).search,{method:method==='HEAD'?'GET':method,headers,...(!['GET','HEAD'].includes(method)?{body:Buffer.concat(chunks)}:{})});
    response=await handler(request);
   }
  }else if(['GET','HEAD'].includes(method)){
   const file=resolve(publicDir,'.'+decodeURIComponent(path));
   if(!file.startsWith(publicDir+sep)||!mime[extname(file)])response=new Response('Not found',{status:404});
   else try{const actual=await realpath(file);if(!actual.startsWith(publicDir+sep)){res.writeHead(404);res.end('Not found');return;}response=new Response(await readFile(actual),{headers:{'content-type':mime[extname(file)],'cache-control':'public, max-age=300'}});}catch(e){if(['ENOENT','EISDIR','ENOTDIR'].includes(e.code))response=new Response('Not found',{status:404});else throw e;}
  }else response=new Response('Not found',{status:404});
  res.statusCode=response.status;for(const [key,value]of response.headers)res.setHeader(key,value);
  res.setHeader('X-Content-Type-Options','nosniff');if(!res.hasHeader('Referrer-Policy'))res.setHeader('Referrer-Policy','no-referrer');
  res.end(method==='HEAD'?undefined:Buffer.from(await response.arrayBuffer()));
 }catch(e){console.error('Request failed:',e.name);if(!res.headersSent)res.writeHead(500);res.end('Internal server error');}
});
server.requestTimeout=15000;server.headersTimeout=10000;server.maxConnections=512;
server.listen(port,host,()=>console.log(`TicketSignal listening on ${host}:${port}`));
for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>{server.close(()=>{env.DB.close();process.exit(0);});setTimeout(()=>process.exit(1),10000).unref();});
