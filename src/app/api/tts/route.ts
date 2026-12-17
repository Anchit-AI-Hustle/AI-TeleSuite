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
   return new Response(Buffer.from(audioBytes),{headersexport async function POST(req:NextRequest){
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
 if(!canUseGoogleCloud)return fail('Cloud TTS is not configured for this voice. Select a browser voice for device speech.',503);
 try{
  const response=await fetch('https://texttospeech.googleapis.com/v1/text:synthesize',{
   method:'POST',
   headers:{'Content-Type':'application/json','x-goog-api-key':process.env.GOOGLE_TTS_API_KEY!},
   body:JSON.stringify({input:{text},voice:{languageCode,name:voice},audioConfig:{audioEncoding:'MP3',speakingRate:rate,pitch}}),
   signal:AbortSignal.timeout(15000)
  });
  if(!response.ok){
   console.error('Google Cloud TTS failed:',{status:response.status});
   return fail('Configured cloud voice could not synthesize audio. Check provider availability, permissions and quota.',502);
  }
  const data=await response.json() as {audioContent?:string};
  if(!data.audioContent)return fail('Cloud TTS returned no audio content.',502);
  return new Response(Uint8Array.from(atob(data.audioContent),c=>c.charCodeAt(0)),{
   headers:{'Content-Type':'audio/mpeg','Cache-Control':'no-store','X-TTS-Provider':'google-cloud'}
  });
 }catch{
  return fail('Cloud TTS request timed out or the provider is unavailable. Select a browser voice or retry.',503);
 }
}

export async function GET(req:NextRequest){
 const owner=await verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value,sessionSecret());
 if(!owner)return fail('Sign in required',401);
 const configured=process.env.TTS_GOOGLE_ENABLED==='true'&&!!process.env.GOOGLE_TTS_API_KEY;
 return Response.json({
  configured,
  recordableFallbackAvailable:configured,
  deviceSpeechFallbackAvailable:true,
  mode:configured?'google-cloud-http':'browser-device',
  inferenceVerified:false
 });
}
