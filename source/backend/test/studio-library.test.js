import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {assetSchema} from '../src/content-studio-assets.js';
const root=new URL('../../',import.meta.url);
const {starterArtwork,cinematicSetChoices,cinematicSetForSnapshot}=await import("../../src/app/admin/studio-starter.ts");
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

test('five audited baked plates are retired from fresh picks and seed, but old files are retained',()=>{
 const files=['atsh-studio-cairo-portrait.webp','brand-location-0.webp','visual-07-street-portrait.webp','visual-07-street-wide.webp','places-animated-1.webp'];
 for(const file of files){
  assert.ok(readFileSync(new URL('public/studio-library/'+file,root)).length,file);
  assert.equal(catalog.some(x=>x.files.some(f=>f.file===file)),false,file);
 }
 assert.equal('studio' in cinematicSetChoices,false);
 assert.equal('street' in cinematicSetChoices,false);
 for(const id of ['f96d60ef-9ef7-5d27-981f-e0bd757d2883','ced141a6-498d-5a89-aa60-31885a483a9f'])assert.equal(cinematicSetForSnapshot(id),'studio');
 for(const id of ['93b35494-3f35-56a2-b046-3620f6bc8c57','01bdaf68-8fc1-505b-9528-9974dda45b4f'])assert.equal(cinematicSetForSnapshot(id),'street');
 assert.equal(cinematicSetForSnapshot('e137cedd-0f84-4369-b275-260d69148fd8'),'workshop');
 assert.ok(catalog.some(x=>x.files.some(f=>f.file==='cin-pickup-wide-v1.webp')));
});
