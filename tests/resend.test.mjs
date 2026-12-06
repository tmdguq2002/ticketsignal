import test from 'node:test';
import assert from 'node:assert/strict';
import {sendEmail,sendTestEmail} from '../server/mail.mjs';
const config={MAIL_PROVIDER:'resend',MAIL_MODE:'test',RESEND_API_KEY:'re_fake',MAIL_FROM:'notify@example.com',MAIL_TEST_TO:'test@example.com'};
test('Resend test is restricted to configured recipient and live entry rejects test mode',async()=>{
 let calls=0;const fetcher=async(url,options)=>{calls++;assert.equal(url,'https://api.resend.com/emails');assert.deepEqual(JSON.parse(options.body).to,['test@example.com']);return {ok:true,json:async()=>({id:'test-id'})};};
 assert.equal((await sendTestEmail(config,fetcher)).status,'accepted');
 await assert.rejects(sendEmail(config,{},fetcher),/NOT_LIVE/);assert.equal(calls,1);
});
test('Resend unknown delivery and rejection do not expose response or retry',async()=>{
 await assert.rejects(sendTestEmail(config,async()=>{throw Error('secret');}),/RESEND_DELIVERY_UNKNOWN/);
 await assert.rejects(sendTestEmail(config,async()=>({ok:false,status:401})),/RESEND_REJECTED_401/);
});
