import {createHash} from "node:crypto";
import {cinemaAudioHashes} from "./studio-cinema-audio-hashes.js";

export const studioCairoVoiceIds=Object.freeze(["egyptian-male","egyptian-male-2","egyptian-female","egyptian-female-2","egyptian-child-male","egyptian-child-female"]);
export const isStudioCairoVoice=id=>typeof id==="string"&&studioCairoVoiceIds.includes(id);
export const retiredStudioVoiceMessage="الصوت القديم خارج مكتبة الاستوديو. اختار واحد من الستة القاهريين قبل معاينة الصوت أو إنتاج الفيديو.";
export const retiredStudioAudioMessage="الصوت خارج مكتبة السينما المعتمدة. شيله من المشروع أو اختار ملف من المكتبة السينمائية.";
export const studioApprovedAudioHashes=Object.freeze({...cinemaAudioHashes});
export function studioAudioAllowed(audio,category){
 if(typeof audio!=="string"||audio.length<16||audio.length>1400000)return false;
 const entry=studioApprovedAudioHashes[createHash("sha256").update(audio,"utf8").digest("hex")];
 return Boolean(entry&&(category===undefined||entry.category===category));
}
export function requireCurrentStudioSound(a){
 if(!a)return;
 for(const shot of a.shots??[])for(const l of shot.dialogue??[]){
  if(!isStudioCairoVoice(a.cast?.find(c=>c.id===l.speakerId)?.voice?.voiceId))throw Error(retiredStudioVoiceMessage);
 }
 if((a.music&&!studioAudioAllowed(a.musicTrack?.audio,"music"))||a.shots?.some(s=>s.effect&&!studioAudioAllowed(s.effect.audio,"effect")))throw Error(retiredStudioAudioMessage);
}
export function defaultStudioVoices(a){
 if(!a)return a;
 const order=["egyptian-female","egyptian-male","egyptian-female-2","egyptian-male-2"];
 return {...a,music:false,cast:a.cast.map((c,i)=>({...c,voice:{...c.voice,voiceId:isStudioCairoVoice(c.voice?.voiceId)?c.voice.voiceId:order[i%order.length]}}))};
}
