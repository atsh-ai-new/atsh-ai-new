import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {prepareVoicePerformance,synthesizeStudioVoice,voicePerformanceSchema} from "../src/studio-voices.js";
import {characterAnimationSchema} from "../src/character-studio.js";
import {localPlan} from "../../src/app/admin/cartoon-plan.ts";

const line={text:"ممكن نبدأ مع بعض؟",pronunciation:"",pitch:0,speed:1,intonation:1};
test("each line can keep a different performance without changing its words",()=>{
 const p=localPlan({product:"إعلان اختبار",audience:"",benefit:"",cta:"",style:"story",background:"office",seconds:16,castCount:1});
 p.animation.shots[0].dialogue[0].performance="horror";
 p.animation.shots[1].dialogue[0].performance="action";
 assert.deepEqual(characterAnimationSchema.parse(p.animation).shots.map(s=>s.dialogue[0].performance),["horror","action"]);
 assert.equal(voicePerformanceSchema.safeParse("whisper").success,false);
 assert.deepEqual(prepareVoicePerformance({...line,performance:"natural"}),line);
 const slowed=prepareVoicePerformance({...line,performance:"horror"});
 const fast=prepareVoicePerformance({...line,performance:"action"});
 assert.equal(slowed.text,line.text);
 assert.ok(slowed.pitch<0&&slowed.speed<1&&fast.pitch>0&&fast.speed>1);
 assert.ok(prepareVoicePerformance({...line,performance:"suspense"}).speed<1);
 assert.equal(prepareVoicePerformance({...line,performance:"action",speed:1.2,pitch:3,intonation:1.2}).speed,1.2);
});

test("preview and producer can pass the adjusted controls to canonical voice endpoints",async t=>{
 const inputs=[];
 const server=createServer(async (req,res)=>{
  assert.equal(req.url,"/voice-preview");
  assert.equal(req.headers.authorization,"Bearer test-only");
  let data="";
  for await(const c of req)data+=c;
  inputs.push(JSON.parse(data));
  const wav=Buffer.alloc(44);wav.write("RIFF");wav.write("WAVE",8);
  res.writeHead(200,{"Content-Type":"audio/wav"});res.end(wav);
 });
 await new Promise((resolve,reject)=>server.listen(0,"127.0.0.1",resolve).once("error",reject));
 t.after(()=>server.close());
 for(const [key,value] of Object.entries({CHARACTER_SERVICE_URL:`http://127.0.0.1:${server.address().port}`,CHARACTER_SERVICE_TOKEN:"test-only"})){
  const prev=process.env[key];process.env[key]=value;
  t.after(()=>{if(prev===undefined)delete process.env[key];else process.env[key]=prev;});
 }
 await synthesizeStudioVoice({...line,performance:"horror"});
 await synthesizeStudioVoice({...line,performance:"action"});
 assert.deepEqual(inputs,[prepareVoicePerformance({...line,performance:"horror"}),prepareVoicePerformance({...line,performance:"action"})]);
});

test("per-project policy preserves line preferences while applying global or no style", async ()=>{
 const {resolveVoicePerformance,voicePerformanceModes}=await import("../src/studio-voices.js");
 const {performanceNames,effectivePerformance}=await import("../../src/app/admin/cartoon-plan.ts");
 assert.equal(voicePerformanceModes.length,18);
 assert.deepEqual([...voicePerformanceModes].sort(),Object.keys(performanceNames).sort());
 for(const performance of voicePerformanceModes){
   const config=prepareVoicePerformance({...line,voiceId:"local-msa",performance});
   assert.equal(config.text,line.text);assert.equal(config.voiceId,"local-msa");
   if(performance!=="natural")assert.notDeepEqual(config,{...line,voiceId:"local-msa"});
 }
 const p=localPlan({product:"إعلان اختبار",audience:"",benefit:"",cta:"",style:"story",background:"office",seconds:16,castCount:1});
 p.animation.shots[0].dialogue[0].performance="light_comedy";
 p.animation.shots[1].dialogue[0].performance="news";
 for(const policy of [{mode:"none"},{mode:"line"},{mode:"global",performance:"friendly_marketing"}]){
   const parsed=characterAnimationSchema.parse({...p.animation,performancePolicy:policy});
   assert.deepEqual(parsed.shots.map(s=>s.dialogue[0].performance),["light_comedy","news"]);
   assert.deepEqual(parsed.shots.map(s=>resolveVoicePerformance(parsed.performancePolicy,s.dialogue[0].performance)||"natural"),
     parsed.shots.map(s=>effectivePerformance(policy,s.dialogue[0].performance)));
 }
 assert.equal(resolveVoicePerformance({mode:"none"},"sales"),undefined);
 assert.equal(resolveVoicePerformance({mode:"global",performance:"sales"},"light_comedy"),"sales");
 assert.equal(resolveVoicePerformance({mode:"line"},"light_comedy"),"light_comedy");
 assert.equal(characterAnimationSchema.safeParse({...p.animation,performancePolicy:{mode:"global"}}).success,false);
});

test("dialect roster distinguishes failed verification from missing models, preserving exact generation identity",async()=>{
 const {onlineVoiceCatalog,synthesizeStudioVoice}=await import("../src/studio-voices.js");
 const settings={CHARACTER_DIALECT_SERVICE_URL:"http://dialect-voice:8080",CHARACTER_DIALECT_SERVICE_TOKEN:"t",CHARACTER_DIALECT_VOICES:'["egyptian-child-female"]',CHARACTER_SERVICE_URL:"http://local-voice:8080",CHARACTER_SERVICE_TOKEN:"l"};
 const original=Object.fromEntries(Object.keys(settings).map(k=>[k,process.env[k]])), fetchWas=globalThis.fetch;
 Object.assign(process.env,settings);
 try{
  const id="egyptian-child-female", entry=async()=> (await onlineVoiceCatalog()).find(v=>v.id===id);
  globalThis.fetch=async()=>{throw Error("provider down")};
  assert.deepEqual(await entry(),{id,available:false,verified:false,provisional:false});
  globalThis.fetch=async()=>Response.json({voices:[]});
  assert.deepEqual(await entry(),{id,available:false,verified:true,provisional:false});
  globalThis.fetch=async()=>Response.json({voices:[id]});
  assert.deepEqual(await entry(),{id,available:true,verified:true,provisional:false});
  const calls=[];
  globalThis.fetch=async(url,options)=>{calls.push({url:String(url),body:JSON.parse(options.body)});return new Response(null,{status:503})};
  await assert.rejects(synthesizeStudioVoice({text:"أهلا",voiceId:id}),/Voice service failed/);
  assert.deepEqual(calls,[{url:"http://dialect-voice:8080/voice-preview",body:{text:"أهلا",pitch:0,intonation:1,voiceId:id}}]);
  await assert.rejects(synthesizeStudioVoice({text:"أهلا"}),/Voice service failed/);
  assert.equal(calls[1].url,"http://local-voice:8080/voice-preview");
  process.env.CHARACTER_DIALECT_VOICES="[]";
  await assert.rejects(synthesizeStudioVoice({text:"أهلا",voiceId:id}),/غير مجهز/);
  assert.equal(calls.length,2);
 }finally{
  globalThis.fetch=fetchWas;
  for(const [k,v] of Object.entries(original))if(v===undefined)delete process.env[k];else process.env[k]=v;
 }
});
