// Run only against a disposable ATSH PostgreSQL integration database.
import test from "node:test";
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {randomUUID} from "node:crypto";
import bcrypt from "bcryptjs";
import pg from "pg";
import {cinemaPlanDigest} from "../src/studio-cinema.js";

test("frozen Studio review queues, claims on the correct worker, and downloads privately",{timeout:90_000},async()=>{
 const db=process.env.DATABASE_URL;
 assert.ok(db);
 const pool=new pg.Pool({connectionString:db});
 const id=randomUUID(),ordinary=randomUUID();
 const plan={approved:false,animation:{renderer:"layers-v1",shots:[]},campaign:{format:"9:16"},scenes:[{seconds:4},{seconds:5}],_studioSaved:false};
 const cfg={draft:id,plan:cinemaPlanDigest(plan),manifest:"a".repeat(64),worker:"b".repeat(64)};
 const origin="http://127.0.0.1:3017",port=35189,base="http://127.0.0.1:"+port;
 const password="content-studio-ci-password",email="studio-cinema-owner@example.test";
 const hash=await bcrypt.hash(password,4);
 let child,cookie;
 const trail=[];
 const get=async(path,method="GET",type,body,cred=cookie&&{Cookie:cookie})=>fetch(base+path,{method,body,headers:{Origin:origin,...(type?{"Content-Type":type}:{}),...cred}});
 const json="application/json";
 const admin="/api/admin/content-studio/"+id,worker="/api/integrations/layered-worker";
 const asWorker={Authorization:"Bearer "+cfg.worker};
 const claim=(body={})=>get(worker+"/claim","POST",json,JSON.stringify(body),asWorker);
 try{
  await pool.query("DELETE FROM owner_password_overrides WHERE id=1");
  child=spawn(process.execPath,["src/server.js"],{env:{...process.env,PORT:String(port),ADMIN_EMAIL:email,ADMIN_PASSWORD_HASH:hash,
   STUDIO_CINEMA_DRAFT_ID:cfg.draft,STUDIO_CINEMA_PLAN_SHA256:cfg.plan,STUDIO_CINEMA_MANIFEST_SHA256:cfg.manifest,
   LAYERED_WORKER_TOKEN:cfg.worker,CHARACTER_SERVICE_URL:"http://127.0.0.1:1/",CHARACTER_SERVICE_TOKEN:"must-not-be-called"},stdio:["ignore","ignore","pipe"]});
  child.stderr.setEncoding("utf8"); child.stderr.on("data",d=>trail.push(d));
  let ready=false;
  for(let i=0;i<80&&!ready;i++){
   if(child.exitCode!==null)break;
   try{ready=(await get("/api/health")).ok;}catch{}
   if(!ready)await new Promise(r=>setTimeout(r,350));
  }
  assert.ok(ready,"API startup failed: "+trail.join("").slice(-2000));
  for(const [row,stage,p] of [[id,"reviewed",plan],[ordinary,"generating",{...plan,_jobProgress:"layered_queued"}]]){
    await pool.query("INSERT INTO content_studio_drafts(id,title,source_filename,brief_markdown,production_plan,status,created_by,updated_by) VALUES($1,'Test private clip','test.txt','CI integration only',$2::jsonb,$3,$4,$4)",[row,JSON.stringify(p),stage,email]);
  }
  const login=await get("/api/admin/login","POST",json,JSON.stringify({email,password}));
  assert.equal(login.status,200);cookie=login.headers.get("set-cookie").split(";")[0];
  const queue=()=>get(admin+"/layered","POST",json,"{}");
  assert.equal((await queue()).status,503);
  assert.equal((await claim({cinemaManifest:"c".repeat(64)})).status,409);
  assert.equal((await claim({cinemaManifest:cfg.manifest})).status,204);
  assert.equal((await queue()).status,202);
  const pending=await get(admin);
  assert.equal((await pending.json()).draft.production_plan._cinemaManifest,undefined);
  const ordinaryJob=await (await claim({mouthCues:true})).json();
  assert.equal(ordinaryJob.id,ordinary);assert.equal(ordinaryJob.cinemaManifest,undefined);
  assert.equal((await claim({mouthCues:true})).status,204);
  const dedicated=await (await claim({cinemaManifest:cfg.manifest})).json();
  assert.equal(dedicated.id,id);assert.equal(dedicated.cinemaManifest,cfg.manifest);
  assert.deepEqual(dedicated.plan,{campaign:plan.campaign,scenes:plan.scenes});
  const integration="/api/integrations/content-studio/"+id+"/result";
  const result={Authorization:"Bearer "+dedicated.jobToken};
  const fixture=Buffer.from("0000ftyp0000");
  assert.equal((await get(integration,"POST","video/mp4",fixture,result)).status,200);
  assert.equal((await get(integration,"POST","video/mp4",fixture,result)).status,409);
  assert.notEqual((await get(admin+"/video","GET",null,null,{})).status,200);
  const downloaded=await get(admin+"/video");assert.equal(downloaded.status,200);
  assert.match(downloaded.headers.get("cache-control"),/private/);
  assert.deepEqual(Buffer.from(await downloaded.arrayBuffer()),fixture);
  assert.equal((await get(admin+"/keep","POST",json,"{}")).status,409);
  assert.equal((await get(admin+"/platform-queue","POST",json,"{}")).status,409);
  const studio=await (await get("/api/admin/content-studio")).json();
  assert.ok(!studio.drafts.find(d=>d.id===id));
 }finally{
  if(child?.exitCode===null){const done=once(child,"exit");child.kill();await done;}
  await pool.query("DELETE FROM content_studio_drafts WHERE id=ANY($1::uuid[])",[[id,ordinary]]);
  await pool.end();
 }
});
