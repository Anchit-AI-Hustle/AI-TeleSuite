import {NextRequest} from 'next/server';
import {SESSION_COOKIE,sessionSecret,verifySessionToken} from '@/lib/auth/session';
import {rateLimiter,RATE_LIMITS} from '@/lib/rate-limiter';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const fail=(message:string,status:number)=>new Response('TTS_ERROR: '+message,{status,headers:{'Cache-Control':'no-store','Content-Type':'text/plain'}});
const GOOGLE_CLOUD_VOICE_RE=/^[a-z]{2,3}-[A-Z]{2}-(?:Wavenet|Neural2|Standard|Chirp3-HD|Polyglot)-[A-Za-z0-9-]+$/;
const BCP47_RE=/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/i;

function resolveLocaleFromVoice(voice:string,explicitLanguageCode?:unknown):string|null{
 if(typeof explicitLanguageCode==='string'&&BCP47_RE.test(explicitLanguageCode.trim())){
  return explicitLanguageCode.trim().replace(/_/g,'-');
 }
 if(GOOGLE_CLOUD_VOICE_RE.test(voice)){
  return voice.split('-').slice(0,2).join('-');
 }
 if(voice.startsWith('locale:')){
  const loc=(voice.slice('locale:'.length).split(':')[0]||'').trim().replace(/_/g,'-');
  return BCP47_RE.test(loc)?loc:null;
 }
 if(voice.startsWith('browser:')){
  const loc=(voice.slice('browser:'.length).split(':')[0]||'').trim().replace(/_/g,'-');
  return BCP47_RE.test(loc)?loc:null;
 }
 return null;
}

function splitTtsChunks(text:string,maxLen=180):string[]{
 const cleaned=text.replace(/\s+/g,' ').trim();
 if(!cleaned)return[];
 if(cleaned.length<=maxLen)return[cleaned];
 const sentences=cleaned.match(/[^.!?\u0964\u0965\u3002\uff01\uff1f\n]+(?:[.!?\u0964\u0965\u3002\uff01\uff1f\n]+|$)/g)||[cleaned];
 const chunks:string[]=[];
 let current='';
 const pushLong=(part:string)=>{
  let line='';
  for(const word of part.trim().split(' ')){
   if(!line)line=word;
   else if(line.length+1+word.length<=maxLen)line+=' '+word;
   else{chunks.push(line);line=word;}
  }
  if(line)chunks.push(line);
 };
 for(const raw of sentences){
  const s=raw.trim();
  if(!s)continue;
  if(s.length>maxLen){if(current){chunks.push(current);current='';}pushLong(s);continue;}
  if(!current)current=s;
  else if(current.length+1+s.length<=maxLen)current+=' '+s;
  else{chunks.push(current);current=s;}
 }
 if(current)chunks.push(current);
 return chunks;
}

function toTranslateTtsLang(locale:string):string{
 const norm=locale.replace(/_/g,'-');
 const lower=norm.toLowerCase();
 if(lower==='en-in'||lower==='en-gb'||lower==='en-us'||lower==='en-au'||lower==='zh-cn'||lower==='zh-tw')return norm;
 return lower.split('-')[0]||'en';
}

async function synthesizeViaFreeFallback(text:string,locale:string):Promise<Uint8Array|null>{
 const tl=toTranslateTtsLang(locale);
 const chunks=splitTtsChunks(text,180);
 if(chunks.length===0)return null;
 const buffers:Uint8Array[]=[];
 let totalLength=0;
 for(const chunk of chunks){
  const url=`https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(chunk)}&tl=${encodeURIComponent(tl)}&client=tw-ob`;
  const res=await fetch(url,{
   headers:{'User-Agent':'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'},
   signal:AbortSignal.timeout(12000),
  });
  if(!res.ok)return null;
  const buf=new Uint8Array(await res.arrayBuffer());
  if(!buf.byteLength)return null;
  buffers.push(buf);
  totalLength+=buf.byteLength;
 }
 const combined=new Uint8Array(totalLength);
 let offset=0;
 for(const buf of buffers){
  combined.set(buf,offset);
  offset+=buf.byteLength;
 }
 return combined;
}

export async function POST(req:NextRequest){
 const owner=await verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value,sessionSecret());
 if(!owner)return fail('Sign in required',401);
 if(req.headers.get('origin')!==req.nextUrl.origin)return fail('Invalid origin',403);
 const b=(await req.json().catch(()=>null)) as {text?:unknown;voiceName?:unknown;languageCode?:unknown;speakingRate?:unknown;pitch?:unknown}|null;
 const text=typeof b?.text==='string'?b.text:'';
 if(!text.trim()||new TextEncoder().encode(text).length>5000)return fail('Speech text must contain 1–5000 UTF-8 bytes',400);
 const voice=typeof b?.voiceName==='string'?b.voiceName:'en-IN-Wavenet-A';
 const languageCode=resolveLocaleFromVoice(voice,b?.languageCode);
 if(!languageCode)return fail('Unsupported voice profile',400);
 const rate=Number(b?.speakingRate??1),pitch=Number(b?.pitch??0);
 if(!Number.isFinite(rate)||rate<0.25||rate>4||!Number.isFinite(pitch)||Math.abs(pitch)>20)return fail('Invalid speech rate or pitch',400);
 if(!(await rateLimiter.checkDistributed({identifier:'tts:'+owner,...RATE_LIMITS.MODERATE})).allowed)return fail('Speech generation rate limit reached',429);

 const canUseGoogleCloud=process.env.TTS_GOOGLE_ENABLED==='true'&&!!process.env.GOOGLE_TTS_API_KEY&&GOOGLE_CLOUD_VOICE_RE.test(voice);
 if(canUseGoogleCloud){
  try{
   const response=await fetch('https://texttospeech.googleapis.com/v1/text:synthesize',{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':process.env.GOOGLE_TTS_API_KEY!},body:JSON.stringify({input:{text},voice:{languageCode,name:voice},audioConfig:{audioEncoding:'MP3',speakingRate:rate,pitch}}),signal:AbortSignal.timeout(15000)});
   if(response.ok){
    const data=await response.json() as {audioContent?:string};
    if(data.audioContent){
     return new Response(Uint8Array.from(atob(data.audioContent),c=>c.charCodeAt(0)),{headers:{'Content-Type':'audio/mpeg','Cache-Control':'no-store','X-TTS-Provider':'google-cloud'}});
    }
   }
  }catch{/* Fall through to free TTS fallback */}
 }

 try{
  const audioBytes=await synthesizeViaFreeFallback(text,languageCode);
  if(audioBytes){
   return new Response(Buffer.from(audioBytes),{headers:{'Content-Type':'audio/mpeg','Cache-Control':'no-store','X-TTS-Provider':'google-translate-tts'}});
  }
 }catch{/* Fall through to 503 */}
 return fail('Cloud speech is unavailable; use device speech in browser sessions.',503);
}

export async function GET(req:NextRequest){
 const owner=await verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value,sessionSecret());
 if(!owner)return fail('Sign in required',401);
 return Response.json({configured:process.env.TTS_GOOGLE_ENABLED==='true'&&!!process.env.GOOGLE_TTS_API_KEY,recordableFallbackAvailable:true,mode:'google-cloud-http',inferenceVerified:false});
}
