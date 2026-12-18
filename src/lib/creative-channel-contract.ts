// Shared editorial contracts for Creative Studio and post-call Message Studio.
// Editorial targets are not provider approval or guaranteed deliverability.
export type CreativeChannel =
  | 'whatsapp' | 'email' | 'sms'
  | 'instagram' | 'facebook' | 'linkedin' | 'x' | 'youtube'
  | 'google_ads' | 'meta_ads'
  | 'website' | 'blog' | 'push' | 'in_app'
  | 'sales_call' | 'video' | 'print' | 'internal';

export const CHANNEL_BRIEFS: Record<CreativeChannel,string> = {
  whatsapp: 'Create a customer-ready WhatsApp message, campaign template or service update for the specified objective. Use natural conversational language, one clear action, approved claims and the supplied destination. Respect the selected template format and provider rules. Internal approval is not WhatsApp template approval.',
  email: 'Create the complete email asset: distinct subject, preheader, audience-relevant opening, useful body, scannable sections, one primary CTA and a plain-text equivalent. Use approved claims, accessible copy, responsive table-based HTML and a sender-managed preference/unsubscribe mechanism before dispatch.',
  sms: 'Create concise standalone SMS copy. Calculate GSM-7 versus UCS-2 units and segment count. Prefer one segment, target no more than two, never invent short links, and never remove material terms to meet a character target.',
  instagram: 'Create platform-native Instagram content for the selected format: strong first-line hook, concise caption, useful visual direction, relevant hashtags and CTA. Respect safe zones and do not fabricate engagement proof.',
  facebook: 'Create Facebook-native post, ad or community content with a clear hook, audience benefit, scannable copy, visual direction and one CTA. Avoid unsupported claims and engagement bait.',
  linkedin: 'Create credible LinkedIn thought leadership, B2B, employer-brand or demand-generation content. Use a strong opening, evidence-led narrative, useful takeaway and restrained CTA; avoid fabricated statistics or testimonials.',
  x: 'Create concise X posts or a coherent thread. Preserve context, strong opening, useful insight, platform-appropriate length and a clear thread sequence where selected.',
  youtube: 'Create YouTube titles, descriptions, thumbnail direction, chapter outline, tags and a spoken script when requested. Optimize for accurate discoverability, not misleading clickbait.',
  google_ads: 'Create Google Search/Display ad groups with keyword intent, headline and description variants, extensions/assets, landing-page alignment and character-limit warnings. Do not invent prices, ratings or offers.',
  meta_ads: 'Create Meta ad concepts with primary text, headline, description, CTA, audience angle and distinct visual directions. Keep claims substantiated and platform-safe.',
  website: 'Create conversion-focused website or landing-page copy with audience problem, value proposition, proof limited to approved facts, section hierarchy, FAQs, SEO metadata and a clear CTA.',
  blog: 'Create useful long-form editorial content with a specific search or reader intent, informative structure, factual caveats, descriptive headings, internal-link suggestions and SEO metadata. Never invent sources or data.',
  push: 'Create a short, timely, useful push notification with a concise title, body, deep-link destination and frequency-sensitive wording. Avoid false urgency.',
  in_app: 'Create contextual in-app banners, modals, tooltips, onboarding steps or empty-state content. Keep the action clear, non-disruptive and consistent with actual product functionality.',
  sales_call: 'Create a usable telecalling script with opening, permission, discovery questions, verified value proposition, objection responses, compliance language, branching paths and close/follow-up options.',
  video: 'Create a production-ready video script with hook, scene-by-scene visual direction, spoken lines, on-screen text, pacing, shot notes and CTA. Keep duration and platform constraints explicit.',
  print: 'Create print-ready copy and layout direction for brochures, flyers, posters, one-pagers or event collateral. Use clear hierarchy, concise copy, verified details, legible CTA and print-safe content notes.',
  internal: 'Create an internal business document, brief, presentation outline, enablement guide or announcement with clear audience, purpose, structure, decisions, owners and next steps. Distinguish facts from assumptions.'
};

export const CONTRACT_VERSION='omnichannel-creative-2026-12-18';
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
 const htmlUrls=[...html.matchAll(/href\s*=\s*["']([^"']+)["']/gi)].map(m=>m[1].replace(/&amp;/g,'&'));
 const urls=[...new Set([...bodyUrls,...htmlUrls].map(u=>normalizeUrl(u.replace(/[),.;!?]+$/,''))))];
 for(const url of urls){if(!allowed.has(url))blocking.push(`CTA destination not supplied or approved: ${url}`);}
 if(channel==='whatsapp'){
  const words=body.trim().split(/\s+/).filter(Boolean).length;
  if(words<40||words>90)warnings.push('WhatsApp copy is outside the 40–90 word editorial target; keep it natural and concise.');
  if(body.length>1024)warnings.push('WhatsApp copy exceeds the 1024-character template-body planning target; check the actual approved template type.');
  if(urls.length>1)warnings.push('WhatsApp copy contains multiple links; keep one primary customer action where possible.');
  warnings.push('Internal asset approval does not mean the WhatsApp template has been approved by the messaging provider.');
 }
 if(channel==='sms'&&smsMetrics(body).segments>2)warnings.push('SMS exceeds the two-segment editorial target; shorten without removing essential terms.');
 if(channel==='instagram'&&body.length>2200)warnings.push('Instagram caption exceeds the 2,200-character platform limit.');
 if(channel==='x'&&body.length>280)warnings.push('X copy exceeds 280 characters; split into a thread or shorten without losing context.');
 if(channel==='linkedin'&&body.length>3000)warnings.push('LinkedIn post is unusually long; verify the current platform limit and readability.');
 if(channel==='youtube'&&subject.length>100)warnings.push('YouTube title exceeds the 100-character platform limit.');
 if(channel==='push'&&body.length>180)warnings.push('Push notification body is long; verify device truncation and keep the action clear.');
 if(channel==='google_ads'&&subject.length>30)warnings.push('Google responsive search ad headlines generally have a 30-character limit; create shorter variants.');
 if(channel==='meta_ads'&&body.length>125)warnings.push('Meta primary text may truncate on some placements; keep the opening message meaningful.');
 if(channel==='email'){
  if(!destination)warnings.push('No destination URL was supplied. The email can still be generated; add and verify a link only if the CTA needs one.');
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
