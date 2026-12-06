import test from 'node:test';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {openDatabase} from '../server/node/storage.mjs';
import {managementAPI,verifyManagement} from '../server/subscription-management.mjs';
import {signManagement} from '../server/subscriptions.mjs';
const c={GMAIL_MODE:'live',SUBSCRIPTIONS_ENABLED:'true',SUBSCRIPTION_SECRET:'secret'.repeat(8),SITE_ORIGIN:'https://example.com'};
const id='12345678-1234-1234-1234-123456789abc';
function request(body,cookie='',origin=c.SITE_ORIGIN){return new Request(c.SITE_ORIGIN+'/api/subscription-management',{method:'POST',headers:{origin,cookie,'content-type':'application/json'},body:JSON.stringify(body)});}
async function setup(){const db=openDatabase(':memory:',resolve('drizzle'));await db.prepare('INSERT INTO email_subscriptions VALUES (?,?,?,?,?)').bind(id,'person@example.com','["뮤지컬"]',new Date().toISOString(),'test').run();return db;}
test('signed management tokens expire, resist tampering and separate link/session scopes',async()=>{
 const now=Date.now(),t=await signManagement(c,id,'link',now);
 assert.equal(await verifyManagement(c,t,'link',now),id);assert.equal(await verifyManagement(c,t,'session',now),null);assert.equal(await verifyManagement(c,t,'link',now+86400000),null);assert.equal(await verifyManagement(c,t.slice(0,-1)+(t.endsWith('0')?'1':'0'),'link',now),null);
});
test('management requires authentication, edits only own data, invalidates pending edits and revokes access after deletion',async()=>{
 const db=await setup();try{
 const api=managementAPI(db,c,async()=>{throw Error('No mail expected');});
 assert.equal((await api(request({action:'read'}))).status,401);
 const token=await signManagement(c,id);assert.equal((await api(request({action:'exchange',token},'','https://evil.example'))).status,403);
 const exchange=await api(request({action:'exchange',token}));assert.equal(exchange.status,200);const cookie=exchange.headers.get('set-cookie');assert.match(cookie,/HttpOnly/);assert.match(cookie,/Secure/);assert.match(cookie,/SameSite=Strict/);
 await db.prepare('INSERT INTO email_pending VALUES (?,?,?,?,?,?)').bind('person@example.com','["old"]','oldhash','2099-01-01','2026-01-01','test').run();
 const changed=await api(request({action:'update',keywords:['콘서트','뮤지컬','콘서트'],email:'attacker@example.com'},cookie));assert.deepEqual((await changed.json()).keywords,['콘서트','뮤지컬']);assert.equal(await db.prepare('SELECT * FROM email_pending').first(),null);
 assert.equal((await api(request({action:'update',keywords:[]},cookie))).status,400);
 assert.equal((await api(request({action:'read'},cookie))).status,200);
 assert.equal((await api(request({action:'delete'},cookie))).status,400);
 assert.equal((await api(request({action:'delete',confirm:true},cookie))).status,200);
 assert.equal(await db.prepare('SELECT * FROM email_subscriptions').first(),null);
 assert.equal((await api(request({action:'read'},cookie))).status,401);assert.equal((await api(request({action:'exchange',token}))).status,401);
 }finally{db.close();}
});
test('management email requests do not disclose subscriber existence; throttle duplicate sends and respect shared budget',async()=>{
 const db=await setup();try{const mails=[];const api=managementAPI(db,c,async m=>mails.push(m));
 const known=await(await api(request({action:'request',email:'person@example.com'}))).json();const unknown=await(await api(request({action:'request',email:'unknown@example.com'}))).json();assert.deepEqual(known,unknown);assert.equal(mails.length,1);assert.match(mails[0].text,/\/email\/manage#token=/);
 await api(request({action:'request',email:'person@example.com'}));assert.equal(mails.length,1);
 await db.prepare('DELETE FROM email_limits').run();await db.prepare('INSERT INTO email_limits VALUES (?,200,?)').bind('daily:'+new Date().toISOString().slice(0,10),'2099-01-01').run();
 assert.deepEqual(await(await api(request({action:'request',email:'person@example.com'}))).json(),known);assert.equal(mails.length,1);
 }finally{db.close();}
});
