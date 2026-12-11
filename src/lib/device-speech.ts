'use client';
let active: (()=>void)|null=null;
export function cancelDeviceSpeech(){
 const cancel=active;active=null;cancel?.();
 if(typeof window!=='undefined')window.speechSynthesis?.cancel();
}
export function speakOnDevice(text:string,profile:string):Promise<void>{
 if(typeof window==='undefined'||!window.speechSynthesis||typeof SpeechSynthesisUtterance==='undefined')return Promise.reject(new Error('Device speech is unavailable in this browser.'));
 if(!text.trim())return Promise.resolve();
 cancelDeviceSpeech();
 return new Promise((resolve,reject)=>{
 const synth=window.speechSynthesis;
 const u=new SpeechSynthesisUtterance(text);
 const lang=profile.match(/^[a-z]{2}-[A-Z]{2}/)?.[0]||'en-IN';
 u.lang=lang;u.rate=0.96;
 const voices=synth.getVoices().filter(v=>v.localService);
 const voice=voices.find(v=>v.lang===lang)||voices.find(v=>v.lang.startsWith(lang.slice(0,2)));
 if(!voice){reject(new Error('No local speech voice for '+lang+'. Install a device voice or configure cloud speech.'));return;}
 u.voice=voice;
 let done=false;
 let timer:ReturnType<typeof setTimeout>;
 const finish=(error?:Error)=>{if(done)return;done=true;clearTimeout(timer);if(active===cancel)active=null;u.onend=null;u.onerror=null;error?reject(error):resolve();};
 const cancel=()=>finish(new DOMException('Speech cancelled','AbortError'));
 active=cancel;
 timer=setTimeout(()=>{finish(new Error('Device speech timed out'));synth.cancel()},Math.max(15000,Math.min(180000,text.length*150)));
 u.onend=()=>finish();u.onerror=e=>finish(new Error('Device speech failed: '+e.error));
 try{synth.resume();synth.speak(u)}catch(e){finish(e instanceof Error?e:new Error('Device speech failed'));}
 });
}
export async function synthesizeOrSpeak(request:{text:string;voice:string},synthesize:(r:{text:string;voice:string})=>Promise<{audioDataUri:string}>):Promise<{audioDataUri:string}|null>{
 try{return await synthesize(request)}catch(e){if(e instanceof Error&&(e.name==='AbortError'||/cancel/i.test(e.message)))throw e;await speakOnDevice(request.text,request.voice);return null}
}
