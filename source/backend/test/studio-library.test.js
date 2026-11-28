import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {assetSchema} from '../src/content-studio-assets.js';
const root=new URL('../../',import.meta.url);
const {starterArtwork}=await import("../../src/app/admin/studio-starter.ts");
const catalog=starterArtwork();
const images=files=>files.map(({pose,file})=>({pose,image:readFileSync(new URL('public/studio-library/'+file,root)).toString('base64')}));
test('cinematic starter catalog contains all six Egyptian identities, animals, venues, vehicles and props',()=>{
 assert.equal(new Set(catalog.map(a=>a.kind+':'+a.name)).size,catalog.length);
 for(const v of ['egyptian-male','egyptian-female','egyptian-teen-male','egyptian-teen-female','egyptian-child-male','egyptian-child-female'])assert.ok(catalog.some(a=>a.voiceId===v),v);
 for(const category of ['human','animal','vehicle','door','object','background'])assert.ok(catalog.some(a=>a.category===category),category);
 for(const locationType of ['office','restaurant','school','clinic','shop','home','street','workshop','hospital'])assert.ok(catalog.some(a=>a.locationType===locationType),locationType);
});
test('every bundled asset and pose passes the actual production-library schema',()=>{
 for(const a of catalog){
  const {files,voiceId,outfits,...meta}=a;
  const payload={...meta,images:images(files),...(a.kind==='hero'?{voice:{...(voiceId?{voiceId}:{}),pitch:0,speed:1,intonation:1},...(outfits?{outfits:outfits.map(o=>({id:randomUUID(),name:o.name,images:images(o.files)}))}:{})}:{})};
  const result=assetSchema.safeParse(payload);assert.ok(result.success,a.name+': '+JSON.stringify(result.error?.issues??[]));
  assert.ok(files.some(f=>f.pose==='stand'));
 }
});

test('prepared Nour walk and hand sources have 24 independent files and pass library size checks',()=>{
 const sequence=(category,views,phases)=>Object.fromEntries(views.map(view=>[view,Object.fromEntries(phases.map(phase=>[
  phase,readFileSync(new URL(`public/studio-library/nour-${category}-09-${view}-${phase}.webp`,root)).toString('base64')
 ]))]));
 const walkCycles=sequence('walk',['right','left','front','back'],['contactA','passA','contactB','passB']);
 const handCycles=sequence('hands',['right','left'],['rest','lift','gesture','lower']);
 assert.equal(new Set([...Object.values(walkCycles),...Object.values(handCycles)].flatMap(Object.values)).size,24);
 const own=catalog.find(a=>a.name==='نور | قوالب الوضعيات الثابتة');
 const result=assetSchema.safeParse({kind:'hero',name:'نور',category:'human',images:images(own.files),walkCycles,handCycles,voice:{pitch:0,speed:1,intonation:1}});
 assert.ok(result.success,JSON.stringify(result.error?.issues??[]));
});
