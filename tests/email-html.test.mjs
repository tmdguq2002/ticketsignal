import test from 'node:test';
import assert from 'node:assert/strict';
import {emailHtml} from '../server/email-html.mjs';
test('HTML email supplies explicit action and preserves full fragment token',()=>{
 const url='https://ticket-signal.co.kr/email/confirm#token='+'a'.repeat(64);
 const html=emailHtml({subject:'확인',text:'확인 링크\n'+url});
 assert.ok(html.includes('href="'+url+'"'));assert.match(html,/구독 확인 페이지 열기/);assert.match(html,/viewport/);
});
test('HTML email escapes untrusted text and attribute quotes',()=>{
 const html=emailHtml({subject:'<script>x</script>',text:'<img src=x> https://example.com/"onclick="x'});
 assert.ok(!html.includes('<script>'));assert.ok(!html.includes('<img'));assert.ok(html.includes('&quot;'));
});
