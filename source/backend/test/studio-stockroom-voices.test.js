import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import {mkdtemp,writeFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {registerStudioStockroom,studioStockroomPath} from "../src/studio-stockroom.js";
import {voiceIds} from "../src/studio-voices.js";

const expected={snow:"egyptian-male",man:"egyptian-male-2",rain:"egyptian-female",female:"egyptian-female-2",boy:"egyptian-child-male",spring:"egyptian-child-female"};
test("the owner sees a distinct installed-catalog Cairene ID per stable native cast ID",async()=>{
 const root=await mkdtemp(join(tmpdir(),"studio-voice-test-"));
 const choices=Object.keys(expected);
 const character=id=>({id,name:"Renamed "+id,outfits:[],views:[],files:[{file:id+".blend",sha256:"a".repeat(64)}],autoRenderApproved:false,caireneVoiceId:"local-msa"});
 const manifest={scope:"owner-stockroom",public:false,releaseChannel:"complete",characters:choices.map(character)};
 await writeFile(join(root,"manifest.json"),JSON.stringify(manifest));
 const app=express();
 registerStudioStockroom(app,{
  requireAdmin:(req,res,next)=>req.get("x-test-role")?next():res.sendStatus(401),
  requirePermission:key=>(req,res,next)=>key==="studio"&&["owner","studio"].includes(req.get("x-test-role"))?next():res.sendStatus(403),
  route:fn=>(req,res,next)=>Promise.resolve(fn(req,res)).catch(next),
 },{directory:root,allowFull:true});
 const server=app.listen(0,"127.0.0.1");
 try{
  await new Promise((resolve,reject)=>{server.once("listening",resolve);server.once("error",reject);});
  const url="http://127.0.0.1:"+server.address().port+studioStockroomPath;
  assert.equal((await fetch(url+"/manifest")).status,401);
  assert.equal((await fetch(url+"/manifest",{headers:{"x-test-role":"staff"}})).status,403);
  assert.equal((await fetch(url+"/manifest",{headers:{"x-test-role":"studio"}})).status,200);
  const owner={headers:{"x-test-role":"owner"}};
  const res=await fetch(url+"/manifest",owner);
  assert.equal(res.status,200);
  const {characters}=await res.json();
  assert.deepEqual(Object.fromEntries(characters.map(c=>[c.id,c.caireneVoiceId])),expected);
  assert.ok(characters.every(c=>voiceIds.includes(c.caireneVoiceId)&&c.autoRenderApproved===false&&c.name==="Renamed "+c.id));
  assert.match(await (await fetch(url,owner)).text(),/الصوت القاهري: بنت/);
 }finally{
  await new Promise(resolve=>server.close(resolve));
  await rm(root,{recursive:true,force:true});
 }
});

import {storageKeyFor} from "../src/studio-owner-references.js";
test("explicit new woman model revisions have independent reference photo and alias namespaces",()=>{
 assert.equal(storageKeyFor({id:"rain",assetKey:"old-model"}),"rain");
 assert.equal(storageKeyFor({id:"female",assetKey:"old-model"}),"female");
 assert.equal(storageKeyFor({id:"rain",assetKey:"atsh-rocketbox-hanaa-refined-v1"}),"rain-atsh-rocketbox-hanaa-refined-v1");
 assert.equal(storageKeyFor({id:"female",assetKey:"atsh-rocketbox-sherin-refined-v1"}),"female-atsh-rocketbox-sherin-refined-v1");
 assert.equal(storageKeyFor({id:"snow",assetKey:"atsh-rocketbox-hanaa-refined-v1"}),"snow");
});
