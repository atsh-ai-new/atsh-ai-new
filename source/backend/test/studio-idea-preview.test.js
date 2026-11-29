import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {z} from "zod";
import {defaultStudioVoices} from "../src/studio-sound-policy.js";
import {characterAnimationSchema,refineCharacterPlan,LEGACY_SCENE_LIMIT,LAYERED_SCENE_LIMIT} from "../src/character-studio.js";

const code=readFileSync(new URL("../src/server.js",import.meta.url),"utf8");
const warmupStart=code.indexOf("const sceneSchema=");
const warmupEnd=code.indexOf("const contentStudioId=",warmupStart);
assert.ok(warmupStart>=0&&warmupEnd>warmupStart,"Find only the Studio schema declarations");
const warmup=code.slice(warmupStart,warmupEnd);
const marker='app.post("/api/admin/content-studio/analyze"';
const start=code.indexOf("route(async(req,res)=>{",code.indexOf(marker))+"route(async(req,res)=>{".length;
const handler=code.slice(start,code.indexOf('\n}));',start));
const fixture={version:1,approved:false,title:"اختبار",campaign:{objective:"تعريف",audience:"عملاء",keyMessage:"حجز",tone:"هادئ",format:"9:16",totalDurationSeconds:6},brand:{palette:"",logoPlacement:"",logoRules:""},
 concept:"عرض للبطل في عيادة",voiceover:"",musicAndSound:"",cta:"جرب",scenes:[{seconds:6,visual:"عرض المنتج",characters:"نور",lighting:"",script:"جرب",caption:"",motion:"static",camera:"wide:left",props:"",sound:""}],postProduction:"",openQuestions:[],productionChecklist:[],
 animation:{version:1,mode:"cartoon",cast:[{id:"c",name:"نور",skin:"#ffffff",shirt:"#ffffff",hairColor:"#000000",hair:"short",glasses:false,beard:false,voice:{engine:"tiny-ar-msa",pitch:0,speed:1,intonation:1}}],shots:[{sceneIndex:0,background:"office",placements:[{characterId:"c",position:"center",expression:"neutral",gesture:"idle",pose:"stand"}],dialogue:[{id:"l",speakerId:"c",text:"جرب دلوقتي",pronunciation:"",start:.3}]}],subtitles:true,music:false,musicVolume:0,speechVolume:1,mouthIntensity:1}};

function verifyStrict(schema){
 if(schema.type==="object"){
  assert.equal(schema.additionalProperties,false);
  assert.deepEqual([...schema.required].sort(),Object.keys(schema.properties).sort());
 }
 for(const value of Object.values(schema.properties||{}))verifyStrict(value);
 if(schema.items)verifyStrict(schema.items);
}
for(const mode of ["ok","refusal","offline"])test("cartoon idea preview does not save: "+mode,async()=>{
 const headers={"x-analysis-consent":"openai-cartoon","x-file-name":"idea.txt","content-type":"text/plain"};
 const req={get:k=>headers[k],body:Buffer.from("اقتراح إعلان للعيادة"),admin:{email:"qa@example.invalid"}};
 const res={code:200,status(n){this.code=n;return this;},json(body){this.body=body;return this;}};
 const deps={z,characterAnimationSchema,refineCharacterPlan,LEGACY_SCENE_LIMIT,LAYERED_SCENE_LIMIT,defaultStudioVoices,req,res,
  process:{env:{OPENAI_API_KEY:"mock",OPENAI_MODEL:"mock"}},
  pool:{query(){assert.fail("preview must never write a draft or audit row");}},
  safeContentFilename:s=>s,detectSourceFile:()=>"text/plain",decodeBase64Header:()=>"",decodeContentText:b=>b.toString(),
  openAiResponseText:data=>data.output_text,
  fetch:async(_url,options)=>{
   const schema=JSON.parse(options.body).text.format.schema;
   verifyStrict(schema);
   const shots=schema.properties.productionPlan.properties.animation.properties.shots;
   assert.equal(shots.maxItems,4);
   assert.equal(shots.items.properties.sceneIndex.maximum,3);
   assert.equal(shots.items.properties.placements.minItems,1);
   assert.equal(shots.items.properties.dialogue.minItems,1);
   // Mouth timings are defined only after audio exists, not during idea planning.
   assert.ok(!Object.hasOwn(schema.properties.productionPlan.properties.animation.properties.shots.items.properties.dialogue.items.properties,"mouthCues"));
   if(mode==="offline")throw Error("offline");
   return {ok:true,json:async()=>({output_text:mode==="refusal"?"":JSON.stringify({title:"اختبار",briefMarkdown:"ملخص الإعلان المقترح قبل القبول والحفظ.",productionPlan:fixture})})};
  }};
 const run=new (Object.getPrototypeOf(async function(){}).constructor)(...Object.keys(deps),warmup+"\n"+handler);
 await run(...Object.values(deps));
 if(mode==="ok"){
  assert.equal(res.code,200);
  assert.equal(res.body.suggestion.productionPlan.scenes[0].camera,"wide:left");
  assert.equal(res.body.suggestion.productionPlan.animation.cast[0].voice.voiceId,"egyptian-female");
  assert.equal(res.body.suggestion.id,undefined);
  assert.equal(res.body.draft,undefined);
 }else assert.equal(res.code,502);
});
