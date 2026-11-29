import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {z} from "zod";
import {assetSchema,validWebp,registerStudioAssetRoutes} from "../src/content-studio-assets.js";
import {characterAnimationSchema,refineCharacterPlan} from "../src/character-studio.js";
import {localPlan,validateCartoon,libraryArtSnapshot,setSceneWalk,singleScriptPlan} from "../../src/app/admin/cartoon-plan.ts";
const image="UklGRh4AAABXRUJQVlA4TBEAAAAvD8ADEAdQlMoUqpaBiOh/AAA=";
const id="123e4567-e89b-42d3-a456-426614174000";
const schema=z.object({animation:characterAnimationSchema,scenes:z.array(z.object({seconds:z.number()}))}).superRefine(refineCharacterPlan);
test("valid image / asset schema and bounded metadata",()=>{
 assert.ok(validWebp(image));assert.equal(validWebp(image+"x"),false);assert.equal(validWebp("not-webp"),false);
 const hero={kind:"hero",name:"Hero",images:[{pose:"stand",image},{pose:"talk-open",image}],voice:{pitch:0,speed:1,intonation:1}};
 assert.ok(assetSchema.safeParse(hero).success);
 assert.equal(assetSchema.safeParse({...hero,images:[hero.images[0],hero.images[0]]}).success,false);
 assert.ok(assetSchema.safeParse({kind:"background",name:"Office",images:[{pose:"stand",image}]}).success);
});
test("uploaded snapshots preserve independent project and require paired walking poses",()=>{
 const p=localPlan({product:"مشروع",audience:"الشركات",benefit:"عمل أسهل",cta:"ابدأ",style:"story",background:"office",seconds:8,castCount:1});
 p.animation.cast[0].artwork={id,revision:1,images:[{pose:"stand",image}]};
 p.animation.shots[0].artwork={id,revision:1,image,mode:"background",framing:"fill"};
 p.animation.shots[0].placements[0].action="walk";
 assert.equal(schema.safeParse(p).success,false);assert.ok(validateCartoon(p).length);
 p.animation.cast[0].artwork.images.push({pose:"walk-a",image},{pose:"walk-b",image});
 assert.ok(schema.safeParse(p).success);assert.deepEqual(validateCartoon(p),[]);
 p.animation.shots[0].artwork.mode="full";assert.ok(schema.safeParse(p).success);
});
test("reference-only character and costume save without becoming render poses",()=>{
 const fronts=[{angle:"front",image},{angle:"back",image}];
 const draft={kind:"hero",name:"نور",images:[],voice:{pitch:0,speed:1,intonation:1},
  referenceAngles:fronts,outfits:[{id,name:"طقم طبي",images:[],referenceAngles:fronts}],
  accessories:[{id,name:"نظارة نظر",image}]};
 assert.deepEqual(assetSchema.parse(draft),draft);
 assert.equal(assetSchema.safeParse({...draft,referenceAngles:[]}).success,false);
 assert.equal(assetSchema.safeParse({...draft,referenceAngles:[fronts[0],fronts[0]]}).success,false);
 assert.equal(assetSchema.safeParse({...draft,outfits:[{id,name:"طقم",images:[]}]}).success,false);
 assert.equal(assetSchema.safeParse({...draft,accessories:[draft.accessories[0],draft.accessories[0]]}).success,false);
 const p=localPlan({product:"مشروع",audience:"الشركات",benefit:"عمل أسهل",cta:"ابدأ",style:"story",background:"office",seconds:8,castCount:1});
 p.animation.cast[0].artwork={id,revision:1,images:[]};
 assert.equal(schema.safeParse(p).success,false);
 p.animation.cast[0].artwork={id,revision:1,images:[{pose:"stand",image}],outfits:draft.outfits};
 assert.equal(schema.safeParse(p).success,false);
});
test("character pack imports only library references, never inline voice or render instructions",async()=>{
 const {parseReferencePack}=await import("../../src/app/admin/studio-reference-pack.ts");
 const value={format:"atsh-character-references-v1",name:"نور",
  referenceAngles:[{angle:"front",image}],accessories:[{id,name:"نظارة شمس",image}],
  outfits:[{id,name:"طقم طبي",images:[{pose:"stand",image}],referenceAngles:[{angle:"front",image}]}],voice:{voiceId:"unverified"}};
 const loaded=parseReferencePack(value);
 assert.equal(loaded.name,"نور");
 assert.equal(loaded.voice,undefined);
 assert.deepEqual(loaded.outfits[0].images,[]);
 assert.throws(()=>parseReferencePack({...value,referenceAngles:[{angle:"constructor",image}]}));
 assert.throws(()=>parseReferencePack({...value,accessories:[value.accessories[0],value.accessories[0]]}));
});

test("walk directions and hand phases save as separate library images, never as a project rig",()=>{
 const cycles={right:{contactA:image,passA:image,contactB:image,passB:image},back:{passA:image}};
 const hands={left:{lift:image,gesture:image}};
 const hero={kind:"hero",name:"نور",images:[{pose:"stand",image}],voice:{pitch:0,speed:1,intonation:1},walkCycles:cycles,handCycles:hands};
 assert.deepEqual(assetSchema.parse(hero),hero);
 assert.equal(assetSchema.safeParse({...hero,walkCycles:{front:{unknown:image}}}).success,false);
 assert.equal(assetSchema.safeParse({...hero,walkCycles:{diagonal:{passA:image}}}).success,false);
 assert.equal(assetSchema.safeParse({...hero,handCycles:{left:{rest:"not-webp"}}}).success,false);
 assert.equal(assetSchema.safeParse({kind:"background",name:"لقطة",images:hero.images,walkCycles:cycles}).success,false);
 const p=localPlan({product:"مشروع",audience:"الشركات",benefit:"عمل أسهل",cta:"ابدأ",style:"story",background:"office",seconds:8,castCount:1});
 p.animation.cast[0].artwork={id,revision:1,images:hero.images,walkCycles:cycles};
 assert.equal(schema.safeParse(p).success,false);
});

test("casting keeps no gait bytes, selecting pins one scene direction per actor and protects revisions",()=>{
 const p=localPlan({product:"مشروع",audience:"الشركات",benefit:"عمل أسهل",cta:"ابدأ",style:"story",background:"office",seconds:16,castCount:2});
 p.animation.renderer="layers-v1";
 const dirs=["right","left","front","back"],phases=["contactA","passA","contactB","passB"];
 const make=(direction,phase)=>readFileSync(new URL("../../public/studio-library/nour-walk-09-"+direction+"-"+phase+".webp",import.meta.url)).toString("base64");
 const walkCycles=Object.fromEntries(dirs.map(d=>[d,Object.fromEntries(phases.map(k=>[k,make(d,k)]))]));
 const arts=p.animation.cast.map((_,i)=>({id,revision:i+1,images:[{pose:"stand",image}],walkCycles}));
 for(const [i,c] of p.animation.cast.entries())c.artwork=libraryArtSnapshot(arts[i]);
 assert.deepEqual(p.animation.cast[0].artwork.walkAvailable,dirs);
 assert.equal(p.animation.cast[0].artwork.walkCycles,undefined);
 const quick=singleScriptPlan(p.animation.cast[0],"جرب بنفسك",6);
 assert.equal(quick.animation.cast[0].artwork.walkCycles,undefined);
 const walker=p.animation.cast[0].id;
 p.animation.shots.forEach(s=>{s.dialogue[0].speakerId=p.animation.cast[1].id});
 // Two substantial hypothetical actor image sets. These transparent WebP containers use
 // an ignored trailing RIFF chunk, so the API and UI account for identical base64 bytes.
 const original=Buffer.from(image,"base64");
 const padding=Buffer.alloc(132000);padding.write("JUNK");padding.writeUInt32LE(131992,4);
 const large=Buffer.concat([original,padding]);large.writeUInt32LE(large.length-8,4);
 const still=large.toString("base64");
 const poses=["stand","walk-a","walk-b","talk-open","sit","enter","exit","eat","wave"];
 p.animation.cast.forEach(c=>{c.artwork.images=poses.map(pose=>({pose,image:still}));});
 const baseline=still.length*18;
 assert.ok(baseline>3100000&&baseline<3400000);
 assert.equal(schema.safeParse(p).success,true);
 const old=structuredClone(p);old.animation.cast[0].artwork.walkCycles=walkCycles;
 assert.equal(schema.safeParse(old).success,false);
 const one=setSceneWalk(p,0,walker,p.animation.cast[0].artwork,"back",walkCycles.back);
 assert.equal(one.animation.shots[0].placements[0].walkDirection,"back");
 assert.equal(one.animation.shots[1].placements[0].walkDirection,undefined);
 assert.deepEqual(Object.keys(one.animation.cast[0].artwork.walkCycles),["back"]);
 assert.equal(schema.safeParse(one).success,true);
 assert.deepEqual(validateCartoon(one),[]);
 const both=setSceneWalk(one,1,walker,one.animation.cast[0].artwork,"back",walkCycles.back);
 assert.equal(both.animation.cast,one.animation.cast);
 assert.equal(both.animation.shots[1].placements[0].walkDirection,"back");
 assert.equal(setSceneWalk(both,1,walker,{...one.animation.cast[0].artwork,revision:2},"left",walkCycles.left),both);
 assert.equal(setSceneWalk(old,0,walker,old.animation.cast[0].artwork,"back",walkCycles.back).animation.cast,old.animation.cast);
});

test("authenticated walking lookup matches exact immutable source revision and returns only one direction",async()=>{
 const methods={get:{},post:{},patch:{},delete:{}};
 const app=Object.fromEntries(Object.entries(methods).map(([method,paths])=>[method,(path,...handlers)=>{paths[path]=handlers}]));
 let call=null,source=5;
 const pool={query:async(sql,args)=>{
  call={sql,args};
  const [,direction,rev]=args;
  if(rev!==source)return {rowCount:0,rows:[]};
  const frames=Object.fromEntries(["contactA","passA","contactB","passB"].map(k=>[k,readFileSync(new URL("../../public/studio-library/nour-walk-09-"+direction+"-"+k+".webp",import.meta.url)).toString("base64")]));
  return {rowCount:1,rows:[{revision:rev,frames}]};
 }};
 const authenticate=()=>{}, studioPermission=()=>{};
 registerStudioAssetRoutes(app,{pool,requireAdmin:authenticate,requirePermission:key=>{assert.equal(key,"assistant");return studioPermission;},route:f=>f});
 const handlers=methods.get["/api/admin/content-studio/assets/:id/walk/:direction"];
 assert.deepEqual(handlers.slice(0,-1),[authenticate,studioPermission]);
 const request=async(revision, direction)=>{
  const res={code:200,status(code){this.code=code;return this;},set(){return this;},json(body){this.body=body;return this;}};
  await handlers.at(-1)({params:{id,direction},query:{revision}},res);
  return res;
 };
 assert.equal((await request(5,"northeast")).code,400);
 assert.equal(call,null);
 const valid=await request(5,"front");
 assert.equal(valid.code,200);
 assert.deepEqual(Object.keys(valid.body).sort(),["frames","revision"]);
 assert.deepEqual(Object.keys(valid.body.frames).sort(),["contactA","contactB","passA","passB"]);
 assert.deepEqual(call.args,[id,"front",5]);
 assert.match(call.sql,/revision=\$3.*NOT archived/);
 source=6;
 assert.equal((await request(5,"front")).code,409);
});
