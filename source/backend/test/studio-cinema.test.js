import test from "node:test";
import assert from "node:assert/strict";
import {cinemaPlanDigest,studioCinemaConfig,cinemaPreviewEligible} from "../src/studio-cinema.js";
import {registerLayeredRoutes} from "../src/layered-worker.js";

const id="00000000-0000-4000-8000-000000000888";
const configPlan={animation:{renderer:"layers-v1",shots:[]},campaign:{format:"9:16"},scenes:[{seconds:4},{seconds:5}]};
const manifest="a".repeat(64);
test("cinema package is pinned to exact canonical editorial content, not ephemeral metadata",()=>{
 const plan={...configPlan,_studioSaved:false};
 const sha=cinemaPlanDigest(plan);
 assert.equal(sha,cinemaPlanDigest({...plan,_jobProgress:"layered_queued",_anything:1}));
 assert.equal(sha,cinemaPlanDigest({scenes:plan.scenes,campaign:plan.campaign,animation:{shots:[],renderer:"layers-v1"}}));
 assert.notEqual(sha,cinemaPlanDigest({...plan,scenes:[...plan.scenes].reverse()}));
 const env={STUDIO_CINEMA_DRAFT_ID:id,STUDIO_CINEMA_MANIFEST_SHA256:manifest,STUDIO_CINEMA_PLAN_SHA256:sha};
 const config=studioCinemaConfig(env);
 assert.deepEqual(config,{id,manifest,plan:sha});
 assert.equal(cinemaPreviewEligible(plan,config),true);
 assert.equal(cinemaPreviewEligible({...plan,_studioSaved:true},config),false);
 assert.equal(cinemaPreviewEligible({...plan,_studioTarget:{id}},config),false);
 assert.equal(cinemaPreviewEligible({...plan,campaign:{format:"16:9"}},config),false);
 assert.equal(studioCinemaConfig({...env,STUDIO_CINEMA_MANIFEST_SHA256:"/etc/passwd"}),null);
});

test("only an owner with a matching frozen hidden review can queue; worker claims remain disjoint",async()=>{
 const original={...process.env};
 const token="c".repeat(64);
 const plan={...configPlan,_studioSaved:false};
 try{
 Object.assign(process.env,{STUDIO_CINEMA_DRAFT_ID:id,STUDIO_CINEMA_MANIFEST_SHA256:manifest,STUDIO_CINEMA_PLAN_SHA256:cinemaPlanDigest(plan),LAYERED_WORKER_TOKEN:token,CHARACTER_SERVICE_URL:"http://backend",CHARACTER_SERVICE_TOKEN:"fixture"});
 const handlers=new Map(),writes=[],claims=[];
 const client={release(){},async query(sql,params){
  if(sql.startsWith("SELECT"))return {rowCount:1,rows:[{production_plan:plan,status:"reviewed"}]};
  if(sql.startsWith("UPDATE"))writes.push(params);
 }};
 const pool={async connect(){return client},async query(sql,params){
  claims.push({sql,params});
  return params?.[3]===manifest?{rowCount:1,rows:[{id,updated_by:"ci",production_plan:{...plan,_cinemaManifest:manifest}}]}:{rowCount:0};
 }};
 const app={post:(path,...cb)=>handlers.set(path,cb.at(-1)),get(){}};
 registerLayeredRoutes(app,{pool,auth:[],route:f=>f,rateLimit:()=>()=>{},auditChange:async()=>{}});
 const getRes=()=>({statusCode:200,status(c){this.statusCode=c;return this},set(){return this},json(x){this.data=x;return this},end(){return this}});
 const queue=handlers.get("/api/admin/content-studio/:id/layered");
 const claim=handlers.get("/api/integrations/layered-worker/claim");
 const req={params:{id},admin:{role:"owner",email:"ci"}};
 assert.equal((await queue(req,getRes())).statusCode,503);
 assert.equal((await claim({body:{cinemaManifest:"b".repeat(64)}},getRes())).statusCode,409);
 const assigned=await claim({body:{cinemaManifest:manifest}},getRes());
 assert.equal(assigned.data.cinemaManifest,manifest);
 assert.deepEqual(assigned.data.plan,{campaign:plan.campaign,scenes:plan.scenes});
 assert.equal((await queue({...req,admin:{role:"editor"}},getRes())).statusCode,404);
 const queued=getRes();await queue(req,queued);assert.equal(queued.statusCode,202);
 assert.deepEqual(writes,[[id,"ci",manifest]]);
 assert.equal((await claim({body:{shotCache:true}},getRes())).statusCode,204);
 assert.match(claims[0].sql,/_cinemaManifest' IS NULL/);
 assert.equal(claims.at(-1).params[3],null);
 }finally{
  for(const name of ["STUDIO_CINEMA_DRAFT_ID","STUDIO_CINEMA_MANIFEST_SHA256","STUDIO_CINEMA_PLAN_SHA256","LAYERED_WORKER_TOKEN","CHARACTER_SERVICE_URL","CHARACTER_SERVICE_TOKEN"]){
   if(original[name]===undefined)delete process.env[name];else process.env[name]=original[name];
  }
 }
});
