// Shared editorial contracts for Creative Studio and post-call Message Studio.
// Editorial targets are not provider approval or guaranteed deliverability.
export type CreativeChannel = 'whatsapp' | 'email' | 'sms';
export const CHANNEL_BRIEFS: Record<CreativeChannel,string> = {
 whatsapp: 'Write a natural one-to-one follow-up, opening with the customer question or requested next step. Use short paragraphs, one action, no invented urgency. Aim for 40–90 words. The image is optional reinforcement, not a substitute for message text. Keep internal review notes out. Marketing/cross-sell requires appropriate consent and approved template where applicable.',
 email: 'Write a distinct inbox subject and complementary preheader, then an opening that addresses the requested information, at most three relevant benefits, and one clear next step. Aim for 80–130 words. The HTML must read with images disabled; use a single-column table, live text, high contrast and a descriptive CTA. Include preference/unsubscribe mechanism through the configured sender before dispatch where required.',
 sms: 'Write a standalone plain-text follow-up, no visual-dependent language, one action and only a supplied verified destination. Aim for one SMS segment where feasible, no more than two as an editorial target. Do not cut words, remove material terms or invent short links.'
};
export const CONTRACT_VERSION='post-call-2026-12-11';
export function smsMetrics(body:string){
 const basic=new Set(Array.from("@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà"));
 const extension=new Set(Array.from("^{}\\[~]|€\f"));
 let units=0;let gsm=true;
 for(const c of body){if(basic.has(c))units++;else if(extension.has(c))units+=2;else{gsm=false;break;}}
 if(!gsm)units=body.length;
 const single=gsm?160:70,multi=gsm?153:67;
 return {encoding:gsm?'gsm7':'ucs2',units,segments:units===0?0:units<=single?1:Math.ceil(units/multi)};
}
export function reviewChannelAsset(input:{channel:CreativeChannel;body:string;subject?:string;preheader?:string;html?:string;destination?:string;allowedUrls?:string[]}){
 const {channel,body,subject='',preheader='',html='',destination=''}=input;
 const blocking:string[]=[];const warnings:string[]=[];
 if(!body.trim())blocking.push('Customer message is empty.');
 const allowed=new Set([...(input.allowedUrls||[]),destination].filter(Boolean));
 const urls=body.match(/https?:\/\/[^\s<>]+/g)||[];
 if(urls.some(u=>!allowed.has(u)&&!allowed.has(u.replace(/[.,;!?]+$/,''))))blocking.push('Customer message contains a destination not supplied for this asset.');
 if(channel==='sms'&&smsMetrics(body).segments>2)warnings.push('SMS exceeds the two-segment editorial target; shorten without removing essential terms.');
 if(channel==='whatsapp'&&body.length>1024)warnings.push('WhatsApp copy exceeds the 1024-character template-body planning target; check actual template type.');
 if(channel==='email'){
  if(!subject.trim())blocking.push('Email subject is missing.');
  if(subject.trim().toLowerCase()===preheader.trim().toLowerCase())warnings.push('Preheader repeats the subject.');
  if(subject.length>60)warnings.push('Subject exceeds the 60-character editorial target.');
  if(preheader.length>90)warnings.push('Preheader exceeds the 90-character editorial target.');
  if(html&&(!/<table\b/i.test(html)||/<script\b/i.test(html)))blocking.push('Mailer must use a table layout and no scripts.');
  if(html&&/<img\b(?![^>]*\balt\s*=)[^>]*>/i.test(html))blocking.push('An email image is missing alternative text.');
 }
 return {version:CONTRACT_VERSION,channel,blocking,warnings,sms:channel==='sms'?smsMetrics(body):null};
}
