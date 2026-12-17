// Shared editorial contracts for Creative Studio and post-call Message Studio.
// Editorial targets are not provider approval or guaranteed deliverability.
export type CreativeChannel = 'whatsapp' | 'email' | 'sms';
export const CHANNEL_BRIEFS: Record<CreativeChannel,string> = {
 whatsapp: 'Write a natural one-to-one follow-up that answers the customer question or agreed next step. Keep the body concise, use one clear action, and treat the image as optional reinforcement. Use only verified product claims and the supplied destination. Marketing or cross-sell communication requires appropriate consent and a provider-approved template where applicable; internal asset approval is not WhatsApp template approval.',
 email: 'Create a distinct subject and complementary preheader, then a customer-specific opening, up to three relevant benefits and one clear CTA. Use a fluid single-column, table-based layout with live text, inline styles, accessible contrast, descriptive image alt text, a plain-text equivalent and mobile/dark-mode fallbacks. The configured sender must inject the required preference/unsubscribe mechanism before dispatch.',
 sms: 'Write a standalone plain-text follow-up with one action and only a supplied verified destination. Calculate GSM-7 versus UCS-2 encoding and segment count. Aim for one segment where feasible, no more than two as an editorial target; never cut words, remove material terms or invent short links.'
};
export const CONTRACT_VERSION='post-call-2026-12-18';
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
 const normalizeUrl=(value:string)=>{
   try{
     const parsed=new URL(value);
     const canonical=parsed.toString();
     return parsed.pathname==='/'&&!parsed.search&&!parsed.hash?canonical.replace(/\/$/,''):canonical;
   }catch{return value.replace(/[),.;!?]+$/,'');}
 };
 const allowed=new Set([...(input.allowedUrls||[]),destination].filter(Boolean).map(normalizeUrl));
 const bodyUrls=body.match(/https?:\/\/[^\s<>]+/g)||[];
 const htmlUrls=[...html.matchAll(/href\s*=\s*["'](https?:\/\/[^"']+)["']/gi)].map(m=>m[1].replace(/&amp;/g,'&'));
 const urls=[...bodyUrls,...htmlUrls].map(u=>normalizeUrl(u.replace(/[),.;!?]+$/,'')));
 if(channel==='whatsapp'){
  const words=body.trim().split(/\s+/).filter(Boolean).length;
  if(words<40||words>90)warnings.push('WhatsApp copy is outside the 40–90 word editorial target; keep it natural and concise.');
  if(body.length>1024)warnings.push('WhatsApp copy exceeds the 1024-character template-body planning target; check the actual approved template type.');
  if(urls.length>1)warnings.push('WhatsApp copy contains multiple links; keep one primary customer action where possible.');
  warnings.push('Internal asset approval does not mean the WhatsApp template has been approved by the messaging provider.');
 }
 if(channel==='sms'&&smsMetrics(body).segments>2)warnings.push('SMS exceeds the two-segment editorial target; shorten without removing essential terms.');
 if(channel==='email'){
  if(!destination)blocking.push('Email CTA requires a verified destination URL.');
  if(!subject.trim())blocking.push('Email subject is missing.');
  if(subject.trim().toLowerCase()===preheader.trim().toLowerCase())warnings.push('Preheader repeats the subject.');
  if(subject.length>60)warnings.push('Subject exceeds the 60-character editorial target.');
  if(preheader.length>90)warnings.push('Preheader exceeds the 90-character editorial target.');
  if(html&&(!/<table\b/i.test(html)||/<script\b/i.test(html)))blocking.push('Mailer must use a table layout and no scripts.');
  if(html&&/<img\b(?![^>]*\balt\s*=)[^>]*>/i.test(html))blocking.push('An email image is missing alternative text.');
  if(html&&!/name=["']viewport["']/i.test(html))warnings.push('Add a viewport declaration and test mobile rendering.');
  if(html&&!/@media/i.test(html))warnings.push('No responsive media-query fallback was detected; test the fluid layout across target email clients.');
  if(html&&/data-requires-sender-unsubscribe=["']true["']/i.test(html))warnings.push('The configured sender must inject a working preference/unsubscribe link before dispatch.');
  else if(html&&!/href=["'][^"']*(unsubscribe|preferences|manage-preferences)[^"']*["']/i.test(html))warnings.push('No provider-managed preference/unsubscribe link was detected; configure one before dispatch.');
  if(html&&!/role=["']presentation["']/i.test(html))warnings.push('Mark layout tables as presentation-only for assistive technology.');
  if(html&&html.length>100000)warnings.push('HTML exceeds 100 KB; reduce markup and inline asset size.');
  if(body.trim().split(/\s+/).filter(Boolean).length<80||body.trim().split(/\s+/).filter(Boolean).length>130)warnings.push('Email plain-text copy is outside the 80–130 word editorial target.');
 }
 return {version:CONTRACT_VERSION,channel,blocking,warnings,sms:channel==='sms'?smsMetrics(body):null};
}
