import assert from 'node:assert/strict';
import test from 'node:test';
import {validateNativeModels,nativeRelease,womenRelease,kidsRelease,hasKidsModels,hasKidsMotion} from '../src/studio-native-models.js';
const sample=()=>({scenes:[{seconds:3}],animation:{renderer:'layers-v1',cast:[{id:'one',nativeModel:'adam-v3'}],shots:[{sceneIndex:0,placements:[{characterId:'one',action:'walk',gesture:'idle'}]}]}});
test('ordinary 3D path accepts only known ids, supported placements and bounded runtime',()=>{
 const p=sample();assert.doesNotThrow(()=>validateNativeModels(p)); 
 for(const mutation of [
  p=>{p.animation.cast[0].nativeModel='../server.blend'},
  p=>{p.animation.cast[0].artwork={}},
  p=>{p.animation.shots[0].placements[0].action='stairs-up'},
  p=>{p.animation.shots[0].placements[0].outfitId='something'},
  p=>{p.animation.shots[0].placements[0].gesture='wave'},
  p=>{p.animation.renderer=undefined},
  p=>{p.scenes[0].seconds=17},
 ]){const p=sample();mutation(p);assert.throws(()=>validateNativeModels(p));}
 assert.equal(nativeRelease({STUDIO_NATIVE_MODELS_SHA256:'b'.repeat(64)}),'b'.repeat(64));
 assert.equal(nativeRelease({STUDIO_NATIVE_MODELS_SHA256:'/tmp'}),null);
});

import {registerLayeredRoutes} from '../src/layered-worker.js';

test('only a valid ordinary job heartbeat extends native availability during rendering',async()=>{
 const routes=new Map(), digest='a'.repeat(64), workerToken='b'.repeat(64), jobToken='c'.repeat(64);
 let now=200_000, jobKind='ordinary', claimAllowsMotion;
 const keys=["CHARACTER_SERVICE_URL","CHARACTER_SERVICE_TOKEN",'STUDIO_NATIVE_MODELS_SHA256','STUDIO_NATIVE_MODELS_WOMEN_SHA256','STUDIO_NATIVE_MODELS_KIDS_SHA256','LAYERED_WORKER_TOKEN'];
 const oldEnv=Object.fromEntries(keys.map(k=>[k,process.env[k]])), oldNow=Date.now;
 process.env.CHARACTER_SERVICE_URL="http://fixture.invalid";process.env.CHARACTER_SERVICE_TOKEN="fixture";process.env.STUDIO_NATIVE_MODELS_SHA256=digest;process.env.LAYERED_WORKER_TOKEN=workerToken;process.env.STUDIO_NATIVE_MODELS_WOMEN_SHA256=digest;process.env.STUDIO_NATIVE_MODELS_KIDS_SHA256=digest;Date.now=()=>now;
 const app={get:(path,...handlers)=>routes.set(path,handlers),post:(path,...handlers)=>routes.set(path,handlers)};
 const pool={query:async(sql,args)=>{
  if(sql.startsWith('WITH pending')){assert.match(sql,/\$10::boolean/);claimAllowsMotion=args[9];return {rowCount:0,rows:[]};}
  if(!sql.startsWith('UPDATE content_studio_drafts SET updated_at=now()'))return {rowCount:0,rows:[]};
  const expected=(await import('node:crypto')).createHash('sha256').update(jobToken).digest('hex');
  if(args[1]!==expected)return {rowCount:0,rows:[]};
  return {rowCount:1,rows:[{godot_pilot:jobKind==='godot',cinema_manifest:jobKind==='cinema'?'x':null}]};
 }};
 const call=async(path,body)=>{
  const r={code:200,body:null,set(){return this;},status(code){this.code=code;return this;},json(data){this.body=data;return this;},end(){return this;}};
  const req={admin:{role:'designer'},body,get:()=>`Bearer ${workerToken}`};
  let h=-1;const started=[];const next=()=>{const f=routes.get(path)[++h];if(f){const result=f(req,r,next);started.push(result);return result;}};
  next();await Promise.all(started);return r;
 };
 const api='/api/integrations/layered-worker', status=()=>call('/api/admin/content-studio/layered/status').then(r=>r.body.nativeModels);
 const motion=()=>call('/api/admin/content-studio/layered/status').then(r=>r.body.nativeKidsMotion);
 const beat=(fields={})=>call(api+'/heartbeat',{id:'01010101-0101-0101-0101-010101010101',jobToken,stage:'layered_rendering',nativeModels:digest,...fields});
 try {
  registerLayeredRoutes(app,{pool,auth:[],route:x=>x,rateLimit:()=>((req,res,next)=>next()),auditChange:()=>{}});
  assert.equal(await status(),false);
  assert.equal((await call(api+'/claim',{nativeModels:digest})).code,204);assert.equal(claimAllowsMotion,false);assert.equal(await motion(),false);
  assert.equal((await call(api+'/claim',{nativeKidsMotion:true})).code,204);assert.equal(claimAllowsMotion,false);assert.equal(await motion(),false);
  assert.equal((await call(api+'/claim',{nativeModels:'0'.repeat(64),nativeKidsMotion:true})).code,409);assert.equal(await motion(),false);
  assert.equal((await beat()).code,204);now+=75_000;
  assert.equal((await beat()).code,204);now+=22_000;
  assert.equal(await status(),true);assert.equal(await motion(),false);
  assert.equal((await beat({nativeKidsMotion:true})).code,204);assert.equal(await motion(),true);
  assert.equal((await call(api+'/claim',{nativeModels:digest,nativeKidsMotion:true})).code,204);assert.equal(claimAllowsMotion,true);
  now+=90_001;
  assert.equal((await beat({jobToken:'0'.repeat(64)})).code,409);
  assert.equal((await beat({nativeModels:'e'.repeat(64)})).code,204);
  jobKind='cinema';assert.equal((await beat()).code,204);
  jobKind='godot';assert.equal((await beat()).code,204);
  assert.equal(await status(),false);assert.equal(await motion(),false);
 } finally{
  Date.now=oldNow;
  for(const k of keys)if(oldEnv[k]===undefined)delete process.env[k];else process.env[k]=oldEnv[k];
 }
});

test('women can stand only and require the separately approved four-member digest',()=>{
 for(const identity of ['hanaa-v1','sherin-v1']){
  const p=sample();p.animation.cast[0].nativeModel=identity;
  assert.throws(()=>validateNativeModels(p),/الوقوف فقط/);
  p.animation.shots[0].placements[0].action='stand';
  assert.doesNotThrow(()=>validateNativeModels(p));
 }
 const digest='f'.repeat(64);
 assert.equal(womenRelease({STUDIO_NATIVE_MODELS_SHA256:digest}),false);
 assert.equal(womenRelease({STUDIO_NATIVE_MODELS_SHA256:digest,STUDIO_NATIVE_MODELS_WOMEN_SHA256:'a'.repeat(64)}),false);
 assert.equal(womenRelease({STUDIO_NATIVE_MODELS_SHA256:digest,STUDIO_NATIVE_MODELS_WOMEN_SHA256:digest}),true);
});

test('child renders are isolated to the approved six-cast digest and motion stays scoped per native model',()=>{
 const digest='f'.repeat(64);
 const env={STUDIO_NATIVE_MODELS_SHA256:digest,STUDIO_NATIVE_MODELS_WOMEN_SHA256:digest};
 assert.equal(womenRelease(env),true);
 assert.equal(kidsRelease(env),false);
 assert.equal(kidsRelease({...env,STUDIO_NATIVE_MODELS_KIDS_SHA256:'e'.repeat(64)}),false);
 assert.equal(kidsRelease({...env,STUDIO_NATIVE_MODELS_KIDS_SHA256:digest}),true);
 assert.equal(kidsRelease({STUDIO_NATIVE_MODELS_SHA256:digest,STUDIO_NATIVE_MODELS_KIDS_SHA256:digest}),false);
 for(const identity of ['omar-v1','salma-v1']){
  const p=sample();p.animation.cast[0].nativeModel=identity;
  assert.equal(hasKidsModels(p),true);
  assert.equal(hasKidsMotion(p),true);
  assert.doesNotThrow(()=>validateNativeModels(p));
  p.animation.shots[0].placements[0].action='sit';
  assert.equal(hasKidsMotion(p),true);assert.doesNotThrow(()=>validateNativeModels(p));
  p.scenes[0].seconds=4;assert.doesNotThrow(()=>validateNativeModels(p));
  p.scenes[0].seconds=5;assert.throws(()=>validateNativeModels(p),/٣ إلى ٤/);
  p.animation.shots[0].placements[0].action='walk';assert.throws(()=>validateNativeModels(p),/٣ إلى ٤/);
  p.animation.shots[0].placements[0].action='stairs-up';assert.throws(()=>validateNativeModels(p),/القعدة/);
  p.animation.shots[0].placements[0].action='stand';
  p.scenes[0].seconds=8;assert.equal(hasKidsMotion(p),false);assert.doesNotThrow(()=>validateNativeModels(p));
 }
 const adult=sample();adult.scenes[0].seconds=8;assert.doesNotThrow(()=>validateNativeModels(adult));
 assert.equal(hasKidsModels(sample()),false);assert.equal(hasKidsMotion(sample()),false);
});
