import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync,existsSync} from "node:fs";
import {resolve} from "node:path";
import {studioCairoVoiceIds,isStudioCairoVoice,studioAudioAllowed,requireCurrentStudioSound,defaultStudioVoices} from "../src/studio-sound-policy.js";
import {onlineStudioCairoCatalog,studioCairoVoiceSchema,synthesizeStudioCairoVoice,voiceIdSchema} from "../src/studio-voices.js";
const ids=["egyptian-male","egyptian-male-2","egyptian-female","egyptian-female-2","egyptian-child-male","egyptian-child-female"];
const audio=(filename)=>readFileSync(new URL(filename,import.meta.url)).toString("base64");
const embedded=new URL("../../src/app/admin/studio-sfx-audio.json",import.meta.url);
const horse=existsSync(embedded)?JSON.parse(readFileSync(embedded,"utf8")).horse:audio("../../../studio-editorial-audio/recorded-cc0/horse.mp3");
const optionalMusic=process.env.STUDIO_EDITORIAL_AUDIO_DIR?resolve(process.env.STUDIO_EDITORIAL_AUDIO_DIR,"worker/music-calm-focus-16k.wav"):new URL("../../../studio-editorial-audio/worker/music-calm-focus-16k.wav",import.meta.url);
const calm=existsSync(optionalMusic)?readFileSync(optionalMusic).toString("base64"):undefined;
const mk=(voice,a={})=>({cast:[{id:"one",voice:{voiceId:voice}}],shots:[{dialogue:[{speakerId:"one"}]}],music:false,...a});
test("six Cairo identities exact; old saved schema readable and no mutation to old data",()=>{
 assert.deepEqual(studioCairoVoiceIds,ids);
 for(const id of ids){assert(isStudioCairoVoice(id));assert(studioCairoVoiceSchema.safeParse(id).success);assert.doesNotThrow(()=>requireCurrentStudioSound(mk(id)));}
 for(const obsolete of [undefined,"local-msa","egyptian-teen-male","saudi-female"]){assert(!isStudioCairoVoice(obsolete));assert.throws(()=>requireCurrentStudioSound(mk(obsolete)),/القديم/);}
 assert(voiceIdSchema.safeParse("local-msa").success);
 const old=mk("local-msa",{music:true});
 assert.equal(defaultStudioVoices(old).cast[0].voice.voiceId,"egyptian-female");
 assert.equal(defaultStudioVoices(old).music,false);
 assert.equal(old.cast[0].voice.voiceId,"local-msa");assert(old.music);
 assert.doesNotThrow(()=>requireCurrentStudioSound({cast:old.cast,shots:[{dialogue:[]}],music:false}));
});
test("approved cinema files require exact bytes and correct category; no fallback music",()=>{
 assert(studioAudioAllowed(horse,"effect"));assert(!studioAudioAllowed(horse,"music"));
 if(calm){assert(studioAudioAllowed(calm,"music"));assert(!studioAudioAllowed(calm,"effect"));}
 assert(!studioAudioAllowed("A"+horse.slice(1),"effect"));
 assert.throws(()=>requireCurrentStudioSound(mk(ids[0],{music:true})),/مكتبة السينما/);
 if(calm)assert.doesNotThrow(()=>requireCurrentStudioSound(mk(ids[0],{music:true,musicTrack:{audio:calm}})));
 assert.throws(()=>requireCurrentStudioSound(mk(ids[0],{shots:[{dialogue:[],effect:{audio:calm}}]})),/مكتبة السينما/);
 assert.doesNotThrow(()=>requireCurrentStudioSound(mk(ids[0],{shots:[{dialogue:[],effect:{audio:horse}}]})));
});
test("Studio roster uses provider verification without exposing legacy voices or calling local-MSA",async()=>{
 const names=["CHARACTER_SERVICE_URL","CHARACTER_SERVICE_TOKEN","CHARACTER_DIALECT_SERVICE_URL","CHARACTER_DIALECT_SERVICE_TOKEN","CHARACTER_DIALECT_VOICES"];
 const values=["http://never-local-msa","token","http://voice-test","token",JSON.stringify([...ids,"saudi-female"])];
 const prev=new Map(names.map(n=>[n,process.env[n]]));
 const fetch0=globalThis.fetch,calls=[];
 names.forEach((n,i)=>process.env[n]=values[i]);
 try{
  globalThis.fetch=async(url,cfg)=>{calls.push([url.hostname,url.pathname,cfg]);if(url.pathname==="/voices")return Response.json({voices:[...ids,"saudi-female"]});
   const b=Buffer.alloc(44);b.write("RIFF",0);b.write("WAVE",8);return new Response(b);
  };
  const r=await onlineStudioCairoCatalog();
  assert.deepEqual(r.map(v=>v.id),ids);assert(r.every(v=>v.available&&v.verified));
  for(const v of [undefined,"local-msa","saudi-female"])await assert.rejects(synthesizeStudioCairoVoice({voiceId:v,text:"هنا"}),/القديم/);
  for(const v of ids)assert.equal((await synthesizeStudioCairoVoice({voiceId:v,text:"هنا"})).length,44);
  assert.equal(calls.length,7);assert(calls.every(([host])=>host==="voice-test"));
  globalThis.fetch=async()=>{throw Error("unreachable");};
  assert((await onlineStudioCairoCatalog()).every(v=>!v.available&&v.verified===false));
 }finally{globalThis.fetch=fetch0;for(const [n,v] of prev)if(v===undefined)delete process.env[n];else process.env[n]=v;}
});

test("studio asset API hides only unapproved audio and guards mutation without deletion",async()=>{
 const {registerStudioAssetRoutes}=await import("../src/content-studio-assets.js");
 const map=new Map(), q=[];
 const app=Object.fromEntries(["get","post","patch","delete"].map(m=>[m,(p,...h)=>map.set(m+" "+p,h.at(-1))]));
 const asset={kind:"music",name:"test",category:"music",audio:horse,images:[]}; // real clip in the wrong category
 const id="00000000-0000-4000-8000-000000000001",path="/api/admin/content-studio/assets";
 const pool={query:async(sql,args)=>{q.push([sql,args]);
  if(sql.startsWith("SELECT id,kind,name,payload"))return {rowCount:1,rows:[{kind:"music",payload:asset}]};
  return {rowCount:0,rows:[]};
 }};
 const f=()=>()=>{};
 registerStudioAssetRoutes(app,{pool,requireAdmin:()=>{},requirePermission:f,requireRole:f,roles:["owner"],route:x=>x});
 const call=async(m,tail,req)=>{const res={code:200,status(n){this.code=n;return this;},end(){return this;},json(x){this.body=x;return this;}};
  await map.get(m+" "+path+tail)({params:{id},...req},res);return res;};
 assert.equal((await call("get","",{})).code,200);assert.match(q[0][0],/kind<>'music'/);assert(q[0][1][0].some(x=>x.startsWith("effect:")));
 assert.equal((await call("get","/:id",{})).code,404);
 assert.equal((await call("post","",{body:asset})).code,400);
 assert.equal((await call("patch","/:id",{body:asset})).code,400);
 assert.equal((await call("post","/:id/archive",{body:{archived:false}})).code,404);assert.match(q.at(-1)[0],/ANY\(\$3::text\[\]\)/);
 assert(q.every(([sql])=>!sql.startsWith("DELETE")));
});
