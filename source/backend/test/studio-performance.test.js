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
