import test from "node:test";
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {createServer} from "node:http";
import {fileURLToPath} from "node:url";
import bcrypt from "bcryptjs";
import sharp from "sharp";
import pg from "pg";

test("picture drafts stay private and use only the negotiated ordinary renderer", {timeout:60000}, async()=>{
 const db=new pg.Pool({connectionString:process.env.DATABASE_URL});
 const origin="http://127.0.0.1:3017",base="http://127.0.0.1:35190";
 const worker="e".repeat(64),voiceId="egyptian-female-2";
 const password="picture-ad-integration-local",email="picture-owner@example.test";
 const image=(await sharp({create:{width:64,height:64,channels:3,background:"#cc251b"}}).webp().toBuffer()).toString("base64");
 const plan={version:1,approved:false,title:"إعلان صور للاختبار",campaign:{objective:"",audience:"",keyMessage:"",tone:"",format:"9:16",totalDurationSeconds:3},brand:{palette:"",logoPlacement:"",logoRules:""},concept:"",voiceover:"",musicAndSound:"",cta:"",postProduction:"",openQuestions:[],productionChecklist:[],scenes:[{seconds:3,visual:"بطاقة صور",characters:"",lighting:"",script:"أهلًا وسهلًا",caption:"",motion:"static",camera:"",props:"",sound:""}],
 animation:{version:1,mode:"cartoon",renderer:"layers-v1",pictureAd:true,cast:[{id:"narrator",name:"الراوي",skin:"#000000",shirt:"#000000",hairColor:"#000000",hair:"bald",glasses:false,beard:false,voice:{engine:"tiny-ar-msa",voiceId,pitch:0,speed:1,intonation:1}}],shots:[{sceneIndex:0,background:"studio",placements:[],dialogue:[{id:"line0",speakerId:"narrator",text:"أهلا بيكم في شركتنا",pronunciation:"",start:0}],artwork:{id:"c4c6681d-8063-4118-8798-939b61ed05e8",revision:1,image,mode:"full",layout:"circle",entrance:"slide"}}],subtitles:false,music:false,musicVolume:0,speechVolume:1,mouthIntensity:1}};
 const calls=[];
 const samples=24000*4+4800,wav=Buffer.alloc(44+samples*2);
 wav.write("RIFF");wav.writeUInt32LE(wav.length-8,4);wav.write("WAVEfmt ",8);
 wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);
 wav.writeUInt32LE(24000,24);wav.writeUInt32LE(48000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);
 wav.write("data",36);wav.writeUInt32LE(samples*2,40);
 for(let i=0;i<samples;i++)wav.writeInt16LE(Math.round(Math.sin(i*.06)*1000),44+i*2);
 const voiceMock=createServer(async(req,res)=>{
  if(req.url!=="/voice-preview"||req.headers.authorization!=="Bearer "+worker)return res.writeHead(404).end();
  const parts=[];for await(const c of req)parts.push(c);
  calls.push(JSON.parse(Buffer.concat(parts)));
  res.writeHead(200,{"Content-Type":"audio/wav"}).end(wav);
 });
 voiceMock.listen(0,"127.0.0.1");await once(voiceMock,"listening");
 let child,id,cookie;
 const call=(path,{method="GET",body,authenticated=false,token,media="application/json"}={})=>fetch(base+path,{method,headers:{Origin:origin,...(body?{"Content-Type":media}:{}),...(authenticated?{Cookie:cookie}:{}),...(token?{Authorization:"Bearer "+token}:{})},body:body?JSON.stringify(body):undefined});
 const project="/api/admin/content-studio",claim="/api/integrations/layered-worker/claim";
 const draftBody=productionPlan=>({title:plan.title,productionPlan,briefMarkdown:"اختبار داخلي لإعلان بالصور من غير نشر.",status:"reviewed",studioSaved:true});
 const save=(p,authenticated=true)=>call(project+"/manual",{method:"POST",body:draftBody(p),media:"application/vnd.atsh-content-studio+json",authenticated});
 const claimAs=body=>call(claim,{method:"POST",body,token:worker});
 try{
  child=spawn(process.execPath,["src/server.js"],{env:{...process.env,PORT:"35190",ALLOWED_ORIGINS:origin,ADMIN_EMAIL:email,ADMIN_PASSWORD_HASH:await bcrypt.hash(password,4),COOKIE_SECURE:"false",LAYERED_WORKER_TOKEN:worker,CHARACTER_SERVICE_URL:"http://127.0.0.1:9",CHARACTER_SERVICE_TOKEN:worker,CHARACTER_DIALECT_SERVICE_URL:"http://127.0.0.1:"+voiceMock.address().port,CHARACTER_DIALECT_SERVICE_TOKEN:worker,CHARACTER_DIALECT_VOICES:JSON.stringify([voiceId])},stdio:"inherit"});
  let up=false;for(let i=0;i<80;i++){try{if((await call("/api/health")).ok){up=true;break}}catch{}await new Promise(r=>setTimeout(r,250));}assert.ok(up);
  const auth=await call("/api/admin/login",{method:"POST",body:{email,password}});assert.equal(auth.status,200);cookie=auth.headers.get("set-cookie").split(";")[0];
  assert.equal((await save(plan,false)).status,401);
  for(const mutate of [
   p=>delete p.animation.pictureAd,
   p=>p.animation.cast[0].voice.voiceId="local-msa",
   p=>p.animation.shots[0].placements.push({characterId:"narrator",position:"center",expression:"neutral",gesture:"idle"}),
   p=>p.animation.shots[0].dialogue[0].start=1,
   p=>p.animation.shots[0].artwork.layout="anything",
   p=>p.animation.shots[0].artwork.image="aHR0cHM6Ly9leGFtcGxlLnRlc3QvaW1hZ2U=",
   p=>p.scenes[0].seconds=9,
   p=>{const b=Buffer.alloc(30);b.write("RIFF");b.writeUInt32LE(22,4);b.write("WEBP",8);b.write("VP8X",12);p.animation.shots[0].artwork.image=b.toString("base64");}
  ]){const invalid=structuredClone(plan);mutate(invalid);assert.equal((await save(invalid)).status,400);}
  const created=await save(plan);assert.equal(created.status,201,await created.clone().text());id=(await created.json()).draft.id;
  const queue=()=>call(project+"/"+id+"/layered",{method:"POST",body:{},authenticated:true});
  assert.equal((await queue()).status,503);
  assert.equal((await claimAs({pictureAds:true})).status,204);
  assert.equal((await (await call(project+"/layered/status",{authenticated:true})).json()).pictureAds,true);
  assert.equal((await queue()).status,202);
  assert.equal((await claimAs({})).status,204);
  const claimed=await claimAs({pictureAds:true});assert.equal(claimed.status,200);const job=await claimed.json();assert.equal(job.id,id);assert.equal(job.plan.animation.shots[0].artwork.image,image);
  const result=await call("/api/integrations/content-studio/"+id+"/result",{method:"POST",body:{status:"failed",reason:"picture_ad_voice_too_long"},token:job.jobToken});assert.equal(result.status,200);
  assert.equal((await call(project+"/"+id)).status,401);
  const detail=await (await call(project+"/"+id,{authenticated:true})).json();assert.equal(detail.draft.productionError,"picture_ad_voice_too_long");
  assert.equal(detail.draft.production_plan._jobToken,undefined);
  assert.equal((await queue()).status,202);
  const next=await (await claimAs({pictureAds:true})).json();
  const unauthorizedVoice=await call("/api/integrations/layered-worker/voice",{method:"POST",body:{id,jobToken:"0".repeat(64),lineId:"line0"},token:worker});
  assert.equal(unauthorizedVoice.status,409);assert.equal(calls.length,0);
  if(process.env.ATSH_TEST_PICTURE_REAL_WORKER==="true"){
   const py=spawn("python3",["-c","import json,sys; from worker import API,process; process(API(sys.argv[1],sys.argv[2]),json.load(sys.stdin))",base,worker],{cwd:fileURLToPath(new URL("../../layered-worker/",import.meta.url)),stdio:["pipe","inherit","inherit"]});
   const exit=once(py,"exit");py.stdin.end(JSON.stringify(next));assert.equal((await exit)[0],0);
  }else{
   const voice=await call("/api/integrations/layered-worker/voice",{method:"POST",body:{id,jobToken:next.jobToken,lineId:"line0"},token:worker});
   assert.equal(voice.status,200);assert.deepEqual(Buffer.from(await voice.arrayBuffer()),wav);
   const result=await fetch(base+"/api/integrations/content-studio/"+id+"/result",{method:"POST",headers:{Authorization:"Bearer "+next.jobToken,"Content-Type":"video/mp4"},body:Buffer.from("0000ftyp0000")});assert.equal(result.status,200);
  }
  assert.deepEqual(calls.map(x=>[x.voiceId,x.text]),[[voiceId,plan.animation.shots[0].dialogue[0].text]]);
  assert.equal((await call(project+"/"+id+"/video")).status,401);
  const mp4=await call(project+"/"+id+"/video",{authenticated:true});
  assert.equal(mp4.status,200);assert.equal(mp4.headers.get("cache-control"),"private, no-store");
  const output=Buffer.from(await mp4.arrayBuffer());assert.equal(output.subarray(4,8).toString(),"ftyp");
  if(process.env.ATSH_TEST_PICTURE_REAL_WORKER==="true")assert.ok(output.length>1024);
 }finally{
  if(child&&child.exitCode===null){const exited=once(child,"exit");child.kill();await exited;}
  if(id)await db.query("DELETE FROM content_studio_drafts WHERE id=$1",[id]);
  await db.end();
  voiceMock.close();
 }
});
