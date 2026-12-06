import test from 'node:test';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {openDatabase} from '../server/node/storage.mjs';
import {businessAnalytics,businessSummary,safeKeyword,kstDay} from '../server/node/business.mjs';
import {requestSubscription,confirmSubscription,unsubscribe} from '../server/subscriptions.mjs';
const fixture=()=>openDatabase(':memory:',resolve('drizzle'));
const groups=[{id:'show',title:'공연 <테스트>',schedules:[{id:'show',platform:'nol'}]}];
const req=(data,origin='https://example.com')=>new Request('https://example.com/api/analytics',{method:'POST',headers:{origin,'content-type':'application/json','cf-connecting-ip':'192.0.2.1','user-agent':'Test browser'},body:JSON.stringify(data)});
test('collector validates origins/types/events, filters personal-looking searches, and uses trusted catalog labels',async()=>{
 const db=fixture();try{const a=businessAnalytics(db,'secret');
 assert.equal((await a.receive(req({kind:'search',query:'뮤지컬',count:0},'https://evil.example'),groups)).status,403);
 for(const query of ['person@example.com','010-1234-5678','https://example.com','a'.repeat(64)])assert.equal(safeKeyword(query),'');
 assert.equal((await a.receive(req({kind:'subscription_confirmed'}),groups)).status,400);
 assert.equal((await a.receive(req({kind:'detail',id:'missing'}),groups)).status,400);
 assert.equal((await a.receive(req({kind:'search',query:'뮤지컬',count:-1}),groups)).status,400);
 await a.receive(req({kind:'search',query:'person@example.com',count:0}),groups);
 await a.receive(req({kind:'search',query:'  뮤지컬  ',count:0}),groups);
 await a.receive(req({kind:'detail',id:'show',label:'forged'}),groups);
 await a.receive(req({kind:'outbound',id:'show',platform:'forged'}),groups);
 const rows=(await db.prepare('SELECT * FROM business_events').all()).results;
 assert.equal(rows.length,3);assert.equal(rows[1].label,'공연 <테스트>');assert.equal(rows[2].platform,'nol');
 assert.ok(!JSON.stringify(rows).includes('192.0.2.1'));
 const summary=await businessSummary(db,'2000-01-01');assert.equal(summary.empty[0].n,1);assert.equal(summary.performances[0].clicks,1);
 }finally{db.close();}
});
test('subscription cohort links cross-day confirmations, deduplicates replays and keeps old cohorts out of denominator',async()=>{
 const db=fixture();try{const a=businessAnalytics(db,'secret');const start=Date.parse('2026-11-01T14:00:00Z');
 await a.record({kind:'subscription_requested',flow:'old'},start-86400000);
 await a.record({kind:'subscription_confirmed',flow:'old'},start);
 await a.record({kind:'subscription_requested',flow:'new'},start);
 await a.record({kind:'subscription_requested',flow:'pending'},start);
 await a.record({kind:'subscription_confirmed',flow:'new'},start+7200000);
 await a.record({kind:'subscription_confirmed',flow:'new'},start+7200001);
 const s=await businessSummary(db,'2026-11-01');assert.equal(s.cohort.requested,2);assert.equal(s.cohort.confirmed,1);assert.equal(s.counts.subscription_confirmed,2);
 assert.equal(kstDay(start+7200000),'2026-11-02');
 await a.record({kind:'subscribe_open'},start+32*86400000);
 assert.equal((await db.prepare('SELECT count(*) n FROM business_events').first()).n,1);
 }finally{db.close();}
});
test('real subscription lifecycle counts sent confirmations only, ignores replayed unsubscribe and does not store tokens/email',async()=>{
 const db=fixture();try{const a=businessAnalytics(db,'secret');const c={GMAIL_MODE:'live',SUBSCRIPTIONS_ENABLED:'true',SUBSCRIPTION_SECRET:'x'.repeat(40),SITE_ORIGIN:'https://example.com',onSubscriptionEvent:a.subscription};
 const body={email:'person@example.com',keywords:['뮤지컬'],consent:true};let token;
 const send=async m=>{token=m.text.match(/#token=([^\s]+)/)[1];};
 await requestSubscription(db,c,body,'ip',send);await requestSubscription(db,c,body,'ip',send);
 const confirmed=await confirmSubscription(db,c,token);assert.equal(confirmed.active,true);
 await confirmSubscription(db,c,token);await unsubscribe(db,c,confirmed.unsubscribeToken);await unsubscribe(db,c,confirmed.unsubscribeToken);
 const s=await businessSummary(db,'2000-01-01');assert.equal(s.cohort.requested,1);assert.equal(s.cohort.confirmed,1);assert.equal(s.counts.unsubscribed,1);
 const stored=JSON.stringify((await db.prepare('SELECT * FROM business_events').all()).results);assert.ok(!stored.includes(token));assert.ok(!stored.includes(body.email));
 await assert.rejects(requestSubscription(db,c,{...body,email:'other@example.com'},'other',async()=>{throw Error('send failed');}));
 assert.equal((await businessSummary(db,'2000-01-01')).cohort.requested,1);
 // An analytics failure cannot break a successful subscription request.
 await requestSubscription(db,{...c,onSubscriptionEvent:()=>{throw Error('analytics failed');}},{...body,email:'third@example.com'},'third',send);
 }finally{db.close();}
});
