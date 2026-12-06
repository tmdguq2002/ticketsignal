import test from 'node:test';
import assert from 'node:assert/strict';
import {clientAddress,createRateLimiter} from '../server/node/security.mjs';

test('only explicitly trusted loopback proxy can supply a single valid client IP',()=>{
 const request=(remote,ip)=>({socket:{remoteAddress:remote},headers:{'x-ticketsignal-client-ip':ip,'cf-connecting-ip':'1.1.1.1','x-forwarded-for':'1.1.1.1'}});
 assert.equal(clientAddress(request('127.0.0.1','203.0.113.10')),'127.0.0.1');
 assert.equal(clientAddress(request('203.0.113.20','203.0.113.10'),true),'203.0.113.20');
 assert.equal(clientAddress(request('127.0.0.1','203.0.113.10'),true),'203.0.113.10');
 assert.equal(clientAddress(request('127.0.0.1','203.0.113.10, 1.1.1.1'),true),'127.0.0.1');
 assert.equal(clientAddress(request('::1','2001:db8::1'),true),'2001:db8::1');
});
test('rate limiting separates read/write budgets, isolates clients, resets and bounds memory',()=>{
 const allow=createRateLimiter({readLimit:2,writeLimit:1,windowMs:1000,maxClients:2});
 assert.ok(allow('a','GET',0).allowed);assert.ok(allow('a','GET',0).allowed);
 assert.equal(allow('a','GET',0).allowed,false);
 assert.ok(allow('a','POST',0).allowed);assert.equal(allow('a','DELETE',0).allowed,false);
 assert.ok(allow('b','GET',0).allowed);assert.equal(allow('c','GET',0).allowed,false);
 assert.ok(allow('a','GET',1000).allowed);assert.ok(allow('c','GET',1000).allowed);
});
