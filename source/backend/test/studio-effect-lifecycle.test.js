import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {readFileSync} from "node:fs";
import {z} from "zod";
import {characterAnimationSchema,refineCharacterPlan} from "../src/character-studio.js";
import {localPlan} from "../../src/app/admin/cartoon-plan.ts";
import {attachAutomaticEffect,reconcileEffects} from "../../src/app/admin/studio-effect-lifecycle.ts";

const testSchema=z.object({scenes:z.array(z.object({seconds:z.number()})),animation:characterAnimationSchema}).superRefine(refineCharacterPlan);
const image=readFileSync(new URL("../../public/studio-library/cin-horse-v1.webp",import.meta.url)).toString("base64");
const audio=readFileSync(new URL("../../public/studio-library/sfx/horse.mp3",import.meta.url)).toString("base64");
const clip={id:randomUUID(),revision:1,audio};
const roundTrip=p=>testSchema.parse(JSON.parse(JSON.stringify(p)));
function seed(kind){
 const p=localPlan({product:"مزرعة تجريبية",audience:"الجميع",benefit:"تجربة أسهل",cta:"ابدأ الآن",style:"intro",background:"office",seconds:8,castCount:2});
 const s=p.animation.shots[0];
 const c=p.animation.cast[0],assetId=randomUUID();
 c.artwork={id:assetId,revision:1,images:[{pose:"stand",image}]};
 if(kind==="prop")s.props=[{id:assetId,revision:1,image,x:.5,y:.75,size:.5,foreground:false}];
 const autoSource=kind==="prop"?{kind,assetId}:{kind,assetId,characterId:c.id};
 p.animation.shots[0]=attachAutomaticEffect(s,p.animation.cast,clip,autoSource);
 return {p,autoSource};
}
const first=p=>p.animation.shots[0];
const clean=p=>({...p,animation:reconcileEffects(p.animation)});
test("reproduces audio survivor before reconciliation; hero hide clears tagged effect through JSON save/reopen",()=>{
 const {p,autoSource}=seed("hero");
 assert.deepEqual(first(roundTrip(p)).effect.autoSource,autoSource);
 const s=first(p);
 const other=s.placements.find(x=>x.characterId!==autoSource.characterId);
 s.dialogue=s.dialogue.map(l=>({...l,speakerId:other.characterId}));
 s.placements=[other];
 assert.equal(s.effect.id,clip.id);
 assert.equal(testSchema.safeParse(p).success,false);
 assert.equal(first(roundTrip(clean(p))).effect,undefined);
});
test("removing prop and full-image toggle both clear automatic effects but restore no sound silently",()=>{
 for(const kind of ["hero","prop"]){
  const {p}=seed(kind);
  const s=first(p);
  s.artwork={id:randomUUID(),revision:1,image,mode:"full"};
  assert.equal(testSchema.safeParse(p).success,false);
  const reopened=roundTrip(clean(p));
  assert.equal(first(reopened).effect,undefined);
  first(reopened).artwork.mode="background";
  assert.equal(first(roundTrip(clean(reopened))).effect,undefined);
 }
 const {p}=seed("prop"); first(p).props=[];
 assert.equal(first(roundTrip(clean(p))).effect,undefined);
});
test("asset swap with same character ID drops old automatic sound",()=>{
 const {p,autoSource}=seed("hero");
 p.animation.cast[0].artwork.id=randomUUID();
 const next=attachAutomaticEffect(first(p),p.animation.cast,clip,{...autoSource,assetId:p.animation.cast[0].artwork.id});
 assert.notEqual(next.effect.autoSource.assetId,autoSource.assetId);
 assert.equal(first(roundTrip(clean(p))).effect,undefined);
});
test("legacy and explicit same-ID manual clips survive hiding, removing or full background; provenance not valid on music",()=>{
 const {p}=seed("prop");
 const tagged=first(p).effect;
 first(p).effect=clip; // explicit manual replacement (the picker uses this unchanged snapshot).
 first(p).props=[];
 first(p).artwork={id:randomUUID(),revision:1,image,mode:"full"};
 assert.deepEqual(first(roundTrip(clean(p))).effect,clip);
 p.animation.musicTrack=tagged;
 assert.equal(testSchema.safeParse(p).success,false);
});
