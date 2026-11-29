// Run only against a disposable ATSH PostgreSQL database; no real speech service.
import test from "node:test";
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {createServer} from "node:http";
import {randomUUID} from "node:crypto";
import bcrypt from "bcryptjs";
import pg from "pg";
import {cinemaPlanDigest} from "../src/studio-cinema.js";

test("Godot pilot claim is disjoint from ordinary and cinema, still voices, and cleans its private marker",{timeout:90_000},async()=>{
 assert.ok(process.env.DATABASE_URL);
 const pool=new pg.Pool({connectionString:process.env.DATABASE_URL});
 const ids=Object.fromEntries(["godot","cancel","ordinary","cinema","saved","targeted","stale","otherReviewer"].map(x=>[x,randomUUID()]));
 const owner="studio-godot-owner@example.test",pass="studio-godot-ci-only-password",title="Internal private motion canary 53df",manifest="a".repeat(64),workerToken="c".repeat(64);
 const authorization={Authorization:"Bearer "+workerToken};
 const voice={voiceId:"egyptian-male",pitch:0,speed:1,intonation:1};
 const line={id:"fixtureLine",speakerId:"fixtureHero",text:"Scripted route fixture",start:.3};
 // An explicit rendered canvas prevents reliance on media assets in this routing test.
 const plan={approved:false,campaign:{format:"9:16"},scenes:[{seconds:3}],_studioSaved:false,animation:{renderer:"layers-v1",cast:[{id:"fixtureHero",voice}],shots:[{sceneIndex:0,artwork:{mode:"full"},placements:[],dialogue:[line]}]}};
 const origin="http://127.0.0.1:3017",port=35191,base="http://127.0.0.1:"+port;
 const admin="/api/admin/content-studio/",integration="/api/integrations/content-studio/",worker="/api/integrations/layered-worker/";
 const json="application/json";
 const expectedAudio=Buffer.alloc(52);
 expectedAudio.write("RIFF");expectedAudio.write("WAVE",8);
 let voiceInput=null;
 const speech=createServer(async(req,res)=>{
  if(req.url!=="/voice-preview"||req.method!=="POST"||req.headers.authorization!=="Bearer ci-local-voice-only"){res.writeHead(404).end();return;}
  let raw="";for await(const piece of req)raw+=piece;
  voiceInput=JSON.parse(raw);
  res.writeHead(200,{"Content-Type":"audio/wav"}).end(expectedAudio);
 });
 speech.listen(0,"127.0.0.1");await once(speech,"listening");
 let child,cookie;
 const trail=[];
 function api(path,method="GET",type,body,headers=cookie?{Cookie:cookie}:{}){
  return fetch(base+path,{method,body,headers:{Origin:origin,...(type?{"Content-Type":type}:{}),...headers}});
 }
 const post=(path,body={},headers)=>api(path,"POST",json,JSON.stringify(body),headers);
 const queue=(id,body={})=>post(admin+id+"/layered",body);
 const claim=(body={})=>post(worker+(body.godotPilot===undefined?"claim":"godot-claim"),body,authorization);
 const godot={godotPilot:true,mouthCues:true,shotCache:false};
 const metadata=id=>pool.query("SELECT status,production_plan FROM content_studio_drafts WHERE id=$1",[id]).then(r=>r.rows[0]);
 try{
  await pool.query("DELETE FROM owner_password_overrides WHERE id=1");
  child=spawn(process.execPath,["src/server.js"],{env:{...process.env,PORT:String(port),ADMIN_EMAIL:owner,ADMIN_PASSWORD_HASH:await bcrypt.hash(pass,4),
   CHARACTER_SERVICE_URL:"http://127.0.0.1:1",CHARACTER_SERVICE_TOKEN:"legacy-routing-must-not-use",
   CHARACTER_DIALECT_SERVICE_URL:"http://127.0.0.1:"+speech.address().port,CHARACTER_DIALECT_SERVICE_TOKEN:"ci-local-voice-only",CHARACTER_DIALECT_VOICES:JSON.stringify([voice.voiceId]),LAYERED_WORKER_TOKEN:workerToken,
   STUDIO_GODOT_PILOT_TITLE:title,STUDIO_CINEMA_DRAFT_ID:ids.cinema,STUDIO_CINEMA_PLAN_SHA256:cinemaPlanDigest(plan),STUDIO_CINEMA_MANIFEST_SHA256:manifest},
   stdio:["ignore","ignore","pipe"]});
  child.stderr.setEncoding("utf8");child.stderr.on("data",d=>trail.push(d));
  let ready=false;
  for(let i=0;i<80&&!ready;i++){
   if(child.exitCode!==null)break;
   try{ready=(await api("/api/health")).ok;}catch{}
   if(!ready)await new Promise(r=>setTimeout(r,350));
  }
  assert.ok(ready,"API startup failed: "+trail.join("").slice(-3000));
  for(const [kind,id] of Object.entries(ids)){
   const p={...plan,...(kind==="saved"?{_studioSaved:true}:{}),...(kind==="targeted"?{_studioTarget:{id:ids.ordinary}}:{})};
   await pool.query("INSERT INTO content_studio_drafts(id,title,source_filename,brief_markdown,production_plan,status,created_by,updated_by,created_at) VALUES($1,$2,'test.txt','CI routing only',$3::jsonb,'reviewed',$4,$5,now()-make_interval(mins => $6::integer))",
    [id,kind==="ordinary"?title+" (not exact)":kind==="cinema"?"Internal Cinema Fixture":title,JSON.stringify(p),owner,kind==="otherReviewer"?"editor@example.test":owner,kind==="stale"?31:0]);
  }
  const login=await post("/api/admin/login",{email:owner,password:pass});
  assert.equal(login.status,200);cookie=login.headers.get("set-cookie").split(";")[0];
  assert.equal((await post(worker+"godot-claim",godot,{})).status,401);
  assert.equal((await post(worker+"claim",godot,authorization)).status,409);
  assert.equal((await post(worker+"godot-claim",{mouthCues:true},authorization)).status,409);
  assert.equal((await queue(ids.godot,{godotPilot:false})).status,503);
  assert.equal((await claim({...godot,shotCache:true})).status,409);
  assert.equal((await claim({...godot,mouthCues:false})).status,409);
  assert.equal((await claim({...godot,cinemaManifest:manifest})).status,409);
  assert.equal((await queue(ids.godot)).status,503);
  assert.equal((await claim(godot)).status,204);
  for(const kind of ["saved","targeted","stale","otherReviewer"]){
   assert.equal((await queue(ids[kind])).status,409);
   assert.equal((await metadata(ids[kind])).production_plan._godotPilot,undefined);
  }
  assert.equal((await claim({cinemaManifest:manifest})).status,204);
  const queuedOrdinary=await queue(ids.ordinary,{godotPilot:true,title,_godotPilot:true});
  assert.equal(queuedOrdinary.status,202,await queuedOrdinary.text());
  assert.equal((await queue(ids.cinema)).status,202);
  assert.equal((await queue(ids.godot)).status,202);
  assert.equal((await metadata(ids.godot)).production_plan._godotPilot,true);
  assert.equal((await metadata(ids.ordinary)).production_plan._godotPilot,undefined);
  const shown=await (await api(admin+ids.godot)).json();
  assert.equal(shown.draft.production_plan._godotPilot,undefined);
  const standard=await (await claim({shotCache:true,mouthCues:true})).json();
  assert.equal(standard.id,ids.ordinary);assert.equal(standard.godotPilot,undefined);
  assert.equal((await claim({mouthCues:true})).status,204);
  const cinema=await (await claim({cinemaManifest:manifest})).json();
  assert.equal(cinema.id,ids.cinema);assert.equal(cinema.godotPilot,undefined);
  assert.equal((await claim({cinemaManifest:manifest})).status,204);
  const native=await (await claim(godot)).json();
  assert.equal(native.id,ids.godot);assert.equal(native.godotPilot,true);assert.equal(native.plan._godotPilot,undefined);
  assert.equal(native.previewCacheScope,undefined);assert.equal(native.previewVoiceKeys,undefined);
  assert.equal((await claim(godot)).status,204);
  const voiceRoute=await post(worker+"voice",{id:native.id,jobToken:native.jobToken,lineId:line.id},authorization);
  assert.equal(voiceRoute.status,200);assert.deepEqual(Buffer.from(await voiceRoute.arrayBuffer()),expectedAudio);assert.equal(voiceInput.text,line.text);assert.equal(voiceInput.voiceId,voice.voiceId);
  assert.equal((await post(worker+"heartbeat",{id:native.id,jobToken:native.jobToken,stage:"layered_rendering",mouthCues:true},authorization)).status,204);
  const fixture=Buffer.from("0000ftyp0000");
  assert.equal((await api(integration+ids.godot+"/result","POST","video/mp4",fixture,{Authorization:"Bearer "+native.jobToken})).status,200);
  assert.equal((await metadata(ids.godot)).production_plan._godotPilot,undefined);
  assert.equal((await metadata(ids.godot)).status,"video_ready");
  assert.equal((await queue(ids.cancel)).status,202);
  assert.equal((await post(admin+ids.cancel+"/cancel")).status,202);
  assert.equal((await metadata(ids.cancel)).production_plan._godotPilot,undefined);
  assert.equal((await claim(godot)).status,204);
 }finally{
  if(child?.exitCode===null){const done=once(child,"exit");child.kill();await done;}
  await pool.query("DELETE FROM content_studio_drafts WHERE id=ANY($1::uuid[])",[Object.values(ids)]);
  await pool.end();
  await new Promise(r=>speech.close(r));
 }
});
