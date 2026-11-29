import test from "node:test";
import assert from "node:assert/strict";
import {voiceCatalog,voiceAvailable} from "../src/studio-voices.js";
import {layeredAuthorized,layeredInput} from "../src/layered-worker.js";
import {assetSchema} from "../src/content-studio-assets.js";
test("voice identity catalogue requires distinct configured identities",()=>{
 const original={...process.env};
 try{
 delete process.env.CHARACTER_DIALECT_SERVICE_URL;delete process.env.CHARACTER_DIALECT_SERVICE_TOKEN;
 const ids=voiceCatalog().map(v=>v.id);
 assert.equal(new Set(ids).size,ids.length);
 for(const id of ["egyptian-male","egyptian-male-2","egyptian-female","egyptian-female-2","egyptian-child-male","egyptian-child-female"]){
  assert.equal(ids.includes(id),true,id+" absent from the catalog");assert.equal(voiceAvailable(id),false);
 }
 assert.equal(voiceAvailable("saidi-female"),false);
 process.env.CHARACTER_DIALECT_SERVICE_URL="http://dialect-voice:8080";process.env.CHARACTER_DIALECT_SERVICE_TOKEN="a".repeat(64);process.env.CHARACTER_DIALECT_VOICES='["egyptian-female"]';
 assert.equal(voiceAvailable("egyptian-female"),true);assert.equal(voiceAvailable("saidi-female"),false);assert.equal(voiceAvailable("egyptian-child-female"),false);
 process.env.CHARACTER_DIALECT_VOICES='["egyptian-male-2","egyptian-female-2"]';
 assert.equal(voiceAvailable("egyptian-male-2"),true);assert.equal(voiceAvailable("egyptian-female-2"),true);
 assert.equal(voiceAvailable("egyptian-male"),false);assert.equal(voiceAvailable("egyptian-female"),false);
 process.env.CHARACTER_DIALECT_VOICES='["saidi-teen-female","alexandrian-child-male"]';assert.equal(voiceAvailable("saidi-teen-female"),true);assert.equal(voiceAvailable("alexandrian-child-male"),true);assert.equal(voiceAvailable("egyptian-male"),false);
 }finally{for(const k of ["CHARACTER_DIALECT_SERVICE_URL","CHARACTER_DIALECT_SERVICE_TOKEN","CHARACTER_DIALECT_VOICES"]){if(original[k]===undefined)delete process.env[k];else process.env[k]=original[k];}}
});
test("worker authentication and missing artwork fail closed",()=>{
 assert.equal(layeredAuthorized("Bearer "+"a".repeat(64),"a".repeat(64)),true);
 assert.equal(layeredAuthorized("Bearer "+"b".repeat(64),"a".repeat(64)),false);
 assert.throws(()=>layeredInput({campaign:{format:"16:9"},animation:{renderer:"layers-v1",shots:[{dialogue:[],placements:[{characterId:"c",gesture:"idle"}]}],cast:[{id:"c"}]}}),/صورة وقوف/);
});
test("music library accepts bounded WAV metadata, rejects arbitrary payload",()=>{
 const a={kind:"music",name:"score",category:"music",images:[],audio:Buffer.from("RIFF0000WAVE").toString("base64")};
 assert.equal(assetSchema.safeParse(a).success,true);
 assert.equal(assetSchema.safeParse({...a,audio:"bm90LWF1ZGlv"}).success,false);
});

test("location classification is restricted to reusable backgrounds",()=>{
 const b=Buffer.alloc(30);b.write("RIFF");b.writeUInt32LE(22,4);b.write("WEBP",8);b.write("VP8X",12);const image=b.toString("base64");
 const a={kind:"background",name:"مطعم",category:"background",locationType:"restaurant",images:[{pose:"stand",image}]};
 assert.equal(assetSchema.safeParse(a).success,true);
 assert.equal(assetSchema.safeParse({...a,locationType:"invalid"}).success,false);
 assert.equal(assetSchema.safeParse({...a,kind:"prop",category:"object"}).success,false);
 const {locationType,...legacy}=a;assert.equal(assetSchema.safeParse(legacy).success,true);
});

test("directional walk is explicit, silent, complete and scene-specific",()=>{
 const images=[{pose:"stand",image:"test"}];
 const cycle={contactA:"a",passA:"b",contactB:"c",passB:"d"};
 const actor={characterId:"c",gesture:"idle",action:"walk",walkDirection:"left"};
 const shot={dialogue:[],placements:[actor]};
 const plan={campaign:{format:"16:9"},animation:{renderer:"layers-v1",shots:[shot],cast:[{id:"c",artwork:{images,walkCycles:{left:cycle}}}]}};
 assert.equal(layeredInput(plan),plan);
 actor.walkDirection="right";
 assert.throws(()=>layeredInput(plan),/أربع مراحل/);
 actor.walkDirection="left";
 cycle.passB=cycle.passA;
 assert.throws(()=>layeredInput(plan),/أربع مراحل/);
 cycle.passB="d";
 delete actor.walkDirection;
 assert.throws(()=>layeredInput(plan),/طبقات التحريك/);
 images.push({pose:"walk-a"},{pose:"walk-b"});
 assert.equal(layeredInput(plan),plan);
});
