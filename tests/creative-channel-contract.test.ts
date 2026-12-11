import {test} from 'node:test';
import assert from 'node:assert/strict';
import {smsMetrics,reviewChannelAsset,CHANNEL_BRIEFS} from '../src/lib/creative-channel-contract.ts';
test('SMS respects GSM extension encoding and Unicode segments',()=>{
 assert.deepEqual(smsMetrics('a'.repeat(160)),{encoding:'gsm7',units:160,segments:1});
 assert.equal(smsMetrics('^'.repeat(81)).segments,2);
 assert.equal(smsMetrics('अ'.repeat(71)).segments,2);
 assert.equal(smsMetrics('€').units,2);
 assert.equal(smsMetrics('').segments,0);
});
test('each channel has its own creation brief',()=>assert.equal(new Set(Object.values(CHANNEL_BRIEFS)).size,3));
test('blocks unapproved links but accepts supplied destination',()=>{
 assert.equal(reviewChannelAsset({channel:'whatsapp',body:'Visit https://example.com',destination:'https://example.com'}).blocking.length,0);
 assert.equal(reviewChannelAsset({channel:'whatsapp',body:'Visit https://example.net',destination:'https://example.com'}).blocking.length,1);
});
test('email contract catches invalid layout and missing alternative text',()=>{
 const r=reviewChannelAsset({channel:'email',body:'Details',subject:'Subject',preheader:'Subject',html:'<div><script></script><img src="x"></div>'});
 assert.equal(r.blocking.length,2);assert.equal(r.warnings.length,1);
});
test('SMS length guidance warns without truncating text',()=>{
 const r=reviewChannelAsset({channel:'sms',body:'a'.repeat(400)});
 assert.equal(r.blocking.length,0);assert.equal(r.warnings.length,1);assert.equal(r.sms?.segments,3);
});
