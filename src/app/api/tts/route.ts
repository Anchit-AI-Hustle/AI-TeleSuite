import {NextRequest} from 'next/server';
import {SESSION_COOKIE,sessionSecret,verifySessionToken} from '@/lib/auth/session';
import {rateLimiter,RATE_LIMITS} from '@/lib/rate-limiter';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const fail=(message:string,status:number)=>new Response('TTS_ERROR: '+message,{status,headers:{'Cache-Control':'no-store','Content-Type':'text/plain'}});
export async function POST(req:NextRequest){
 const owner=await verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value,sessionSecret());
 if(!owner)return fail('Sign in required',401);
 if(req.headers.get('origin')!==req.nextUrl.origin)return fail('Invalid origin',403);
 const b = (await req.json().catch(() => null)) as { text?: unknown; voiceName?: unknown; speakingRate?: unknown; pitch?: unknown } | null;
 const text = typeof b?.text === 'string' ? b.text : '';
 if(!text.trim()||new TextEncoder().encode(text).length>5000)return fail('Speech text must contain 1–5000 UTF-8 bytes',400);
 const voice=typeof b?.voiceName==='string'?b.voiceName:'en-IN-Wavenet-A';
 if(!/^[a-z]{2,3}-[A-Z]{2}-(?:Wavenet|Neural2|Standard|Chirp3-HD|Polyglot)-[A-Za-z0-9-]+$/.test(voice))return fail('Unsupported voice profile',400);
 const languageCode=voice.split('-').slice(0,2).join('-');
 const rate=Number(b?.speakingRate??1),pitch=Number(b?.pitch??0);
 if(!Number.isFinite(rate)||rate<0.25||rate>4||!Number.isFinite(pitch)||Math.abs(pitch)>20)return fail('Invalid speech rate or pitch',400);
 if(process.env.TTS_GOOGLE_ENABLED!=='true'||!process.env.GOOGLE_TTS_API_KEY)return fail('Cloud speech is not configured; use device speech in browser sessions.',503);
 if(!(await rateLimiter.checkDistributed({identifier:'tts:'+owner,...RATE_LIMITS.MODERATE})).allowed)return fail('Speech generation rate limit reached',429);
 try{
 const response=await fetch('https://texttospeech.googleapis.com/v1/text:synthesize',{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':process.env.GOOGLE_TTS_API_KEY},body:JSON.stringify({input:{text},voice:{languageCode,name:voice},audioConfig:{audioEncoding:'MP3',speakingRate:rate,pitch}}),signal:AbortSignal.timeout(15000)});
 if(!response.ok)return fail('Cloud speech provider rejected request ('+response.status+')',502);
 const data=await response.json() as {audioContent?:string};
 if(!data.audioContent)return fail('Speech provider returned empty audio',502);
 return new Response(Uint8Array.from(atob(data.audioContent),c=>c.charCodeAt(0)),{headers:{'Content-Type':'audio/mpeg','Cache-Control':'no-store','X-TTS-Provider':'google-cloud'}});
 }catch{return fail('Cloud speech provider unavailable',503)}
}
export async function GET(req:NextRequest){
 const owner=await verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value,sessionSecret());
 if(!owner)return fail('Sign in required',401);
 return Response.json({configured:process.env.TTS_GOOGLE_ENABLED==='true'&&!!process.env.GOOGLE_TTS_API_KEY,mode:'google-cloud-http',inferenceVerified:false});
}
