import test from 'node:test';
import assert from 'node:assert/strict';
import {characterDraftView,registerCharacterRoutes} from '../src/character-studio.js';
const id='12345678-abcd-4abc-8abc-123456789abc';
function fixture(expectedStatus='video_ready',title='إعلان آمن'){
 const calls=[],routes=new Map();
 const reg=method=>(path,...handlers)=>routes.set(method+path,handlers.at(-1));
 const client={query:async(sql,params)=>{calls.push([sql,params]);if(sql.includes("SELECT id,production_plan->'_studioTarget'"))return {rowCount:1,rows:[{id,target:null}]};if(sql.startsWith('SELECT id,title,status'))return {rows:[{id,title,status:expectedStatus}]};return {rows:[]};},release:()=>{}};
 const pool={connect:async()=>client,query:async(sql,params)=>{calls.push([sql,params]);return {rowCount:1,rows:[{id}]} }};
 registerCharacterRoutes({get:reg('GET'),post:reg('POST'),delete:reg('DELETE'),patch:reg('PATCH'),put:reg('PUT')},{pool,route:f=>f,requireAdmin:()=>{},requirePermission:()=>()=>{},requireRole:()=>()=>{},roles:['owner'],rateLimit:()=>()=>{},auditChange:async()=>{}});
 const testRoute=async(method,path,body)=>{let code=200,result;
  const res={status:n=>(code=n,res),json:o=>(result=o,res),end:()=>res};
  await routes.get(method+path)({params:{id},body,admin:{email:'owner@example.invalid'}},res);
  return {code,result};
 };
 return {calls,testRoute};
}
test('studio preview save state is private metadata, legacy saves remain visible',()=>{
 const p={animation:{renderer:'layers-v1'},_studioSaved:false,_jobToken:'private'};
 const d=characterDraftView({production_plan:p,video_size:40});
 assert.equal(d.studioSaved,false);assert.equal(d.has_video,true);
 assert.equal(d.production_plan._studioSaved,undefined);assert.equal(d.production_plan._jobToken,undefined);
 assert.equal(characterDraftView({production_plan:{},video_size:0}).studioSaved,true);
});
test('keep changes only private saved state and checks ready source',async()=>{
 const f=fixture();const out=await f.testRoute('POST','/api/admin/content-studio/:id/keep');
 assert.deepEqual(out,{code:200,result:{saved:true,projectId:id}});
 const [sql,params]=f.calls.find(([s])=>s.startsWith("UPDATE content_studio_drafts"));
 assert.match(sql,/SET production_plan=/);assert.ok(f.calls.some(([query])=>query.includes("status='video_ready' AND video_data IS NOT NULL")));
 assert.doesNotMatch(sql,/video_data\s*=/);assert.equal(params[0],id);
});
test('delete only the matching explicit project, never in-progress',async()=>{
 for(const [state,title,allow] of [['generating','إعلان آمن',false],['video_ready','اسم مش مطابق',false],['video_ready','إعلان آمن',true]]){
  const f=fixture(state);const out=await f.testRoute('DELETE','/api/admin/content-studio/:id',{title});
  assert.equal(out.code,allow?200:409);
  assert.equal(f.calls.filter(([sql])=>sql.startsWith('DELETE')).length,allow?1:0);
  assert.ok(f.calls.find(([sql])=>sql.includes("renderer'='layers-v1' FOR UPDATE")));
 }
});
