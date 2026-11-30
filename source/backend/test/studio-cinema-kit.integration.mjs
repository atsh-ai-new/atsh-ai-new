import test from "node:test";
import assert from "node:assert/strict";
import {spawn,spawnSync} from "node:child_process";
import {once} from "node:events";
import {readFile,writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import bcrypt from "bcryptjs";
import {studioCairoVoiceIds} from "../src/studio-sound-policy.js";
import {cinemaKitReleaseDigest} from "../src/studio-cinema-kit.js";

test("real Studio queue isolates Blender kits, then a pinned worker renders and returns its video", {timeout:240000,skip:process.env.ATSH_ISOLATED_KIT_QA!=="1"},async()=>{
 const token="b".repeat(64),email="studio-kit-qa-owner@example.test",password="studio-kit-local-fixture";
 const origin="http://127.0.0.1:3017",base="http://127.0.0.1:35191";
 const root=process.env.STUDIO_QA_NATIVE_ROOT, nativeDigest=process.env.STUDIO_QA_NATIVE_DIGEST;
 const kitZip=process.env.STUDIO_QA_KIT_ZIP,blender=process.env.STUDIO_QA_BLENDER;
 assert.ok(root&&nativeDigest&&kitZip&&blender&&process.env.DATABASE_URL?.startsWith("postgresql://postgres@127.0.0.1:"));
 const workerAuth={Authorization:"Bearer "+token};
 const admin="/api/admin/content-studio",worker="/api/integrations/layered-worker";
 let child,cookie;const logs=[];
 const request=(path,method="GET",body,access=cookie?{Cookie:cookie}:{})=>fetch(base+path,{method,headers:{Origin:origin,...(body===undefined?{}:{"Content-Type":"application/json"}),...access},body:body===undefined?undefined:JSON.stringify(body)});
 const claim=(body,access=workerAuth)=>request(worker+"/claim","POST",body,access);
 const status=()=>request(admin+"/layered/status").then(r=>r.json());
 const scene={seconds:3,visual:"عرض منتج محلي",characters:"",lighting:"",script:"وصف اللقطة وليس حوارًا",caption:"",motion:"static",camera:"medium:left",props:"",sound:""};
 const webp=spawnSync("python3",["-c","import sys; from PIL import Image,ImageDraw; i=Image.new('RGB',(180,320),(68,201,126)); d=ImageDraw.Draw(i); d.rectangle((14,24,166,138),fill=(240,41,105)); d.rectangle((14,156,166,247),fill=(34,121,230)); d.text((22,265),'LOCAL QA ONLY',fill='white'); i.save(sys.stdout.buffer,'WEBP',quality=92)"]);
 assert.equal(webp.status,0,webp.stderr?.toString());
 const cinemaKit={stage:"sweep",lighting:"contrast",world:"studio-reflections",items:[{id:"screen-phone",slot:"left"},{id:"plinth-round",slot:"center"},{id:"plant",slot:"right"}],screen:{slot:"left",image:webp.stdout.toString("base64")}};
 const actor={id:"c1",name:"ممثل في لقطات أخرى",skin:"#aaaaaa",shirt:"#221122",hairColor:"#362a25",hair:"short",glasses:false,beard:false,voice:{engine:"tiny-ar-msa",voiceId:studioCairoVoiceIds[0],pitch:0,speed:1,intonation:1}};
 const plan={version:1,approved:false,title:"اختبار تكامل Blender",campaign:{objective:"",audience:"",keyMessage:"",tone:"",format:"16:9",totalDurationSeconds:3},brand:{palette:"",logoPlacement:"",logoRules:""},concept:"",voiceover:"",musicAndSound:"",cta:"",postProduction:"",openQuestions:[],productionChecklist:[],scenes:[scene],animation:{version:1,mode:"cartoon",renderer:"layers-v1",cast:[actor],shots:[{sceneIndex:0,background:"studio",placements:[],dialogue:[],cinemaKit,screenTexts:[{text:"عرض تجريبي",start:.2,end:2.5,position:"bottom"}]}],subtitles:false,music:false,musicVolume:0,speechVolume:1,mouthIntensity:1}};
 const save=productionPlan=>request(admin+"/manual","POST",{title:productionPlan.title,briefMarkdown:"اختبار محلي لمسار إنتاج مجسمات الاستوديو",productionPlan,status:"reviewed",studioSaved:false});
 try{
  child=spawn(process.execPath,["src/server.js"],{env:{...process.env,PORT:"35191",ADMIN_EMAIL:email,ADMIN_PASSWORD_HASH:await bcrypt.hash(password,4),JWT_SECRET:"disposable-local-cinema-kit-test-key-0000",ALLOWED_ORIGINS:origin,STUDIO_NATIVE_MODELS_SHA256:nativeDigest,STUDIO_CINEMA_KIT_SHA256:cinemaKitReleaseDigest,LAYERED_WORKER_TOKEN:token,CHARACTER_SERVICE_URL:"http://127.0.0.1:1/",CHARACTER_SERVICE_TOKEN:"fixture-no-speech"},stdio:["ignore","ignore","pipe"]});
  child.stderr.setEncoding("utf8");child.stderr.on("data",d=>logs.push(d));
  let ready=false;for(let i=0;i<90&&!ready&&child.exitCode===null;i++){try{ready=(await request("/api/health")).ok;}catch{}if(!ready)await new Promise(r=>setTimeout(r,200));}
  assert.ok(ready,logs.join("").slice(-4000));
  const login=await request("/api/admin/login","POST",{email,password});
  assert.equal(login.status,200);cookie=login.headers.get("set-cookie").split(";")[0];
  assert.equal((await status()).cinemaKit,false);
  assert.equal((await claim({nativeModels:nativeDigest,cinemaKit:cinemaKitReleaseDigest},{})).status,401);
  assert.equal((await claim({cinemaKit:cinemaKitReleaseDigest})).status,409);
  assert.equal((await claim({nativeModels:nativeDigest,cinemaKit:null})).status,409);
  assert.equal((await claim({nativeModels:nativeDigest,cinemaKit:"f".repeat(64)})).status,409);
  assert.equal((await claim({nativeModels:nativeDigest,cinemaKit:cinemaKitReleaseDigest,godotPilot:true})).status,409);
  assert.equal((await status()).cinemaKit,false);
  for(const modify of [
   p=>p.animation.shots[0].placements.push({characterId:"c1",position:"center",expression:"neutral",gesture:"idle",action:"stand"}),
   p=>p.animation.shots[0].dialogue.push({id:"line1",speakerId:"c1",text:"تجربة",pronunciation:"",start:0}),
   p=>p.animation.pictureAd=true,
   p=>p.scenes[0].motion="zoom-in",
   p=>p.animation.shots[0].cinemaKit.items.push({id:"table",slot:"center"}),
   p=>p.animation.shots[0].cinemaKit.screen.slot="center",
   p=>p.animation.shots[0].cinemaKit.screen.image="not-webp"
  ]){const bad=structuredClone(plan);modify(bad);const r=await save(bad);assert.equal(r.status,400,await r.text());}
  const created=await save(plan);const j=await created.json();assert.ok(created.ok,JSON.stringify(j));
  const id=j.draft.id;assert.deepEqual(j.draft.production_plan.animation.shots[0].cinemaKit,cinemaKit);
  const queue=()=>request(admin+"/"+id+"/layered","POST",{});
  assert.equal((await queue()).status,503);
  assert.equal((await claim({nativeModels:nativeDigest,cinemaKit:cinemaKitReleaseDigest,mouthCues:true,shotCache:true})).status,204);
  assert.equal((await status()).cinemaKit,true);
  const queued=await queue();assert.equal(queued.status,202,await queued.text());
  assert.equal((await claim({mouthCues:true,shotCache:true,pictureAds:true})).status,204);
  assert.equal((await claim({nativeModels:nativeDigest,mouthCues:true,shotCache:true})).status,204);
  const response=await claim({nativeModels:nativeDigest,cinemaKit:cinemaKitReleaseDigest,mouthCues:true,shotCache:true});
  assert.equal(response.status,200);
  const job=await response.json();assert.equal(job.id,id);assert.equal(job.cinemaKit,cinemaKitReleaseDigest);assert.equal(job.nativeModels,nativeDigest);
  assert.deepEqual(job.plan.animation.shots[0].cinemaKit,cinemaKit);
  assert.ok(job.previewCacheScope);
  console.log("STUDIO_KIT_REAL_API_SCHEMA_GATING_AND_OLD_WORKER_SKIP_OK");
  const script="import json,sys,tempfile; from pathlib import Path; import worker; from native_cutout import NativeCutouts; from cinema_kit import CinemaKit; from preview_cache import PreviewCache; base,key,root,sha,blender,kit=sys.argv[1:]; render_original=worker.render; worker.render=lambda *args,**kw:render_original(*args,resolution=360,**kw); cache=tempfile.TemporaryDirectory(); worker.process(worker.API(base,key),json.load(sys.stdin),cache=PreviewCache(cache.name),native_cutouts=NativeCutouts(root,sha,blender),cinema_kit=CinemaKit(kit,blender))";
  const render=spawn("python3",["-c",script,base,token,root,nativeDigest,blender,kitZip],{cwd:resolve("../layered-worker"),stdio:["pipe","inherit","inherit"]});
  render.stdin.end(JSON.stringify(job));assert.equal((await once(render,"exit"))[0],0);
  const dl=await request(admin+"/"+id+"/video");assert.equal(dl.status,200,JSON.stringify(await request(admin+"/"+id).then(r=>r.json())));
  const bytes=Buffer.from(await dl.arrayBuffer());assert.ok(bytes.length>15000);
  assert.notEqual((await request(admin+"/"+id+"/video","GET",undefined,{})).status,200);
  await writeFile(process.env.STUDIO_QA_OUT,bytes);
  console.log("STUDIO_KIT_REAL_WORKER_BLENDER_PRIVATE_VIDEO_OK");
 }finally{
  if(child?.exitCode===null){const ended=once(child,"exit");child.kill();await ended;}
 }
});
