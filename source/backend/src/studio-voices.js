import {isStudioCairoVoice,retiredStudioVoiceMessage,studioCairoVoiceIds} from "./studio-sound-policy.js";
import {z} from "zod";
export const voiceIds=["local-msa","egyptian-male","egyptian-male-2","egyptian-female","egyptian-female-2","egyptian-child-male","egyptian-child-female","egyptian-teen-male","egyptian-teen-female","alexandrian-male","alexandrian-female","alexandrian-child-male","alexandrian-child-female","alexandrian-teen-male","alexandrian-teen-female","saidi-male","saidi-female","saidi-child-male","saidi-child-female","saidi-teen-male","saidi-teen-female","saudi-male","saudi-female","gulf-male","gulf-female"];
export const voiceIdSchema=z.enum(voiceIds); // Stored project compatibility only.
export const studioCairoVoiceSchema=z.enum(studioCairoVoiceIds);
const delivery={
 horror:{speed:.88,pitch:-1.35,intonation:.90},
 action:{speed:1.12,pitch:.8,intonation:1.12},
 suspense:{speed:.94,pitch:-.55,intonation:1.05},
 sales:{speed:1.08,pitch:.40,intonation:1.16},
 friendly_marketing:{speed:1.02,pitch:.30,intonation:1.08},
 promotion:{speed:1.17,pitch:.62,intonation:1.15},
 luxury:{speed:.91,pitch:-.35,intonation:1.01},
 light_comedy:{speed:1.07,pitch:.70,intonation:1.18},
 deadpan:{speed:.97,pitch:-.45,intonation:.87},
 energetic:{speed:1.15,pitch:1.05,intonation:1.16},
 warm:{speed:.96,pitch:.25,intonation:1.07},
 sad:{speed:.85,pitch:-.80,intonation:.91},
 controlled_anger:{speed:1.04,pitch:-.20,intonation:1.16},
 storytelling:{speed:.99,pitch:.05,intonation:1.13},
 documentary:{speed:.95,pitch:-.48,intonation:.97},
 news:{speed:1.06,pitch:0,intonation:1.03},
 educational:{speed:.92,pitch:.12,intonation:1.10},
};
export const voicePerformanceModes=["natural",...Object.keys(delivery)];
export const voicePerformanceSchema=z.enum(voicePerformanceModes);
export const performancePolicySchema=z.discriminatedUnion("mode",[
 z.object({mode:z.literal("none")}).strict(),
 z.object({mode:z.literal("global"),performance:voicePerformanceSchema}).strict(),
 z.object({mode:z.literal("line")}).strict(),
]);
export function resolveVoicePerformance(policy,linePerformance){
 return policy?.mode==="none"?undefined:policy?.mode==="global"?policy.performance:linePerformance;
}
const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
// Keep stored dialogue and pronunciation intact, including the chosen voice identity.
export function prepareVoicePerformance({performance,...voice}){
 if(!performance||performance==="natural")return voice;
 if(!Object.hasOwn(delivery,performance))throw Error("Unknown voice performance");
 const p=delivery[performance];
 return {...voice,speed:clamp((voice.speed??1)*p.speed,.8,1.2),pitch:clamp((voice.pitch??0)+p.pitch,-3,3),intonation:clamp((voice.intonation??1)*p.intonation,.8,1.2)};
}
function configuredIds(){
 try{const ids=JSON.parse(process.env.CHARACTER_DIALECT_VOICES||"[]");return new Set(Array.isArray(ids)?ids.filter(id=>voiceIds.includes(id)&&id!=="local-msa"):[]);}catch{return new Set();}
}
export function voiceCatalog(){
 const local=Boolean(process.env.CHARACTER_SERVICE_URL&&process.env.CHARACTER_SERVICE_TOKEN);
 const external=Boolean(process.env.CHARACTER_DIALECT_SERVICE_URL&&process.env.CHARACTER_DIALECT_SERVICE_TOKEN);
 const ids=configuredIds();
 return voiceIds.map(id=>({id,available:id==="local-msa"?local:external&&ids.has(id)}));
}
export async function onlineVoiceCatalog(ids=voiceIds){
 const catalog=voiceCatalog().filter(v=>ids.includes(v.id));
 if(!catalog.some(v=>v.id!=="local-msa"&&v.available))return catalog;
 let installed=null,provisional=new Set();
 try{
  const url=new URL("/voices",process.env.CHARACTER_DIALECT_SERVICE_URL);
  if(!["http:","https:"].includes(url.protocol)||url.username||url.password)throw Error("Invalid voice provider");
  const r=await fetch(url,{headers:{Authorization:"Bearer "+process.env.CHARACTER_DIALECT_SERVICE_TOKEN},redirect:"error",signal:AbortSignal.timeout(3000)});
  if(r.ok){const data=await r.json();if(Array.isArray(data.voices))installed=new Set(data.voices);if(Array.isArray(data.provisional))provisional=new Set(data.provisional);}
 }catch{}
 return catalog.map(v=>v.id==="local-msa"||!v.available?v:{...v,available:installed?.has(v.id)===true,verified:installed!==null,provisional:provisional.has(v.id)});
}
export async function onlineStudioCairoCatalog(){return onlineVoiceCatalog(studioCairoVoiceIds);}
export function studioCairoVoiceAvailable(id){return isStudioCairoVoice(id)&&voiceAvailable(id);}
export async function synthesizeStudioCairoVoice(input){
 if(!isStudioCairoVoice(input?.voiceId))throw Error(retiredStudioVoiceMessage);
 return synthesizeStudioVoice(input);
}
export function voiceAvailable(id){return voiceCatalog().some(v=>v.id===(id||"local-msa")&&v.available);}
export async function synthesizeStudioVoice(input){
 const {voiceId="local-msa",...body}=prepareVoicePerformance(input);
 if(!voiceAvailable(voiceId))throw Error("الصوت المحدد غير مجهز؛ اختر صوتًا متاحًا.");
 const local=voiceId==="local-msa";
 const base=local?process.env.CHARACTER_SERVICE_URL:process.env.CHARACTER_DIALECT_SERVICE_URL;
 const token=local?process.env.CHARACTER_SERVICE_TOKEN:process.env.CHARACTER_DIALECT_SERVICE_TOKEN;
 const url=new URL("/voice-preview",base);
 if(!["http:","https:"].includes(url.protocol)||url.username||url.password)throw Error("Invalid voice service URL");
 const r=await fetch(url,{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(local?body:{...body,pitch:0,intonation:1,voiceId}),redirect:"error",signal:AbortSignal.timeout(local?30000:180000)});
 if(!r.ok||!r.body)throw Error("Voice service failed");
 const reader=r.body.getReader(),parts=[];let len=0;
 while(true){const {done,value}=await reader.read();if(done)break;len+=value.length;if(len>4*1024*1024){await reader.cancel();throw Error("Voice size");}parts.push(value);}
 const audio=Buffer.concat(parts);
 if(audio.length<44||audio.toString("ascii",0,4)!=="RIFF"||audio.toString("ascii",8,12)!=="WAVE")throw Error("Voice format");
 return audio;
}
