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
test('all supported channels have distinct creation briefs',()=>{assert.ok(Object.keys(CHANNEL_BRIEFS).length>=18);assert.equal(new Set(Object.values(CHANNEL_BRIEFS)).size,Object.keys(CHANNEL_BRIEFS).length);});
test('blocks unapproved links but accepts supplied destination',()=>{
 assert.equal(reviewChannelAsset({channel:'whatsapp',body:'Visit https://example.com',destination:'https://example.com'}).blocking.length,0);
 assert.equal(reviewChannelAsset({channel:'whatsapp',body:'Visit https://example.net',destination:'https://example.com'}).blocking.length,1);
});
test('email contract catches invalid layout and missing alternative text',()=>{
 const r=reviewChannelAsset({channel:'email',body:'Details',subject:'Subject',preheader:'Subject',html:'<div><script></script><img src="x"></div>'});
 assert.ok(r.blocking.length>=2);assert.ok(r.warnings.length>=1);
});
test('SMS length guidance warns without truncating text',()=>{
 const r=reviewChannelAsset({channel:'sms',body:'a'.repeat(400)});
 assert.equal(r.blocking.length,0);assert.equal(r.warnings.length,1);assert.equal(r.sms?.segments,3);
});

test('email contract canonicalizes approved root URLs and responsive table mailers',()=>{
 const html='<html><head><meta name="viewport" content="width=device-width"><style>@media(max-width:600px){.x{width:100%}}</style></head><body><table role="presentation"><tr><td><a href="https://example.com/">Continue</a></td></tr></table></body></html>';
 const r=reviewChannelAsset({channel:'email',subject:'Your requested information',preheader:'A concise summary and next step',body:'Here is the information you requested. Please review the details and use the verified destination to continue.',html,destination:'https://example.com',allowedUrls:['https://example.com']});
 assert.deepEqual(r.blocking,[]);
});

test('email contract blocks an unapproved HTML CTA destination',()=>{
 const r=reviewChannelAsset({channel:'email',subject:'Your information',preheader:'The details you requested',body:'A useful plain text message.',html:'<table role="presentation"><tr><td><a href="https://evil.example">Continue</a></td></tr></table>',destination:'https://approved.example',allowedUrls:['https://approved.example']});
 assert.ok(r.blocking.some(message=>message.includes('destination not supplied')));
});


test('email contract rejects unsafe CTA protocols',()=>{
 const r=reviewChannelAsset({channel:'email',subject:'Your information',preheader:'The details you requested',body:'A useful plain text message.',html:'<table role="presentation"><tr><td><a href="javascript:alert(1)">Continue</a></td></tr></table>',destination:'https://approved.example',allowedUrls:['https://approved.example']});
 assert.ok(r.blocking.some(message=>message.includes('destination not supplied or approved')));
});

test('WhatsApp review distinguishes internal approval from provider template approval',()=>{
 const r=reviewChannelAsset({channel:'whatsapp',body:'Here is the information you requested about the product and the next step. Please review the verified benefits and reply if you would like assistance.',destination:'https://example.com',allowedUrls:['https://example.com']});
 assert.ok(r.warnings.some(message=>message.includes('template has been approved')));
});

test('organic, web, video, print and internal assets receive channel-specific quality briefs',()=>{
 for(const channel of ['instagram','linkedin','youtube','website','blog','video','print','sales_call','internal'] as const){
  assert.ok(CHANNEL_BRIEFS[channel].length>100);
  const result=reviewChannelAsset({channel,body:'A useful asset grounded in approved product facts.'});
  assert.deepEqual(result.blocking,[]);
 }
});

test('platform copy checks flag overlong social, search ad and push assets',()=>{
 assert.ok(reviewChannelAsset({channel:'x',body:'x'.repeat(281)}).warnings.some(x=>x.includes('280 characters')));
 assert.ok(reviewChannelAsset({channel:'google_ads',body:'A short description',subject:'H'.repeat(31)}).warnings.some(x=>x.includes('30-character')));
 assert.ok(reviewChannelAsset({channel:'push',body:'P'.repeat(181)}).warnings.some(x=>x.includes('Push notification body')));
});

test('email drafts without a destination URL remain generatable but carry a review warning', () => {
  const review = reviewChannelAsset({
    channel: 'email',
    subject: 'Your next step',
    preheader: 'A useful update',
    body: 'Here is the information you asked for.',
    html: '<html><body><table role="presentation"><tr><td>Here is the information you asked for.</td></tr></table></body></html>',
    destination: '',
  } as any);
  assert.equal(review.blocking.length, 0);
  assert.ok(review.warnings.some((warning) => warning.toLowerCase().includes('destination')));
});
