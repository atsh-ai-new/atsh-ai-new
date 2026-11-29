import test from 'node:test';
import assert from 'node:assert/strict';
import {editorialClock,editorialRows,insertEditorialCutaway,localPlan,moveEditorialShot,validateCartoon} from '../src/app/admin/cartoon-plan.ts';
import {characterAnimationSchema,refineCharacterPlan} from '../backend/src/character-studio.js';
import {layeredInput,previewVoiceKeys} from '../backend/src/layered-worker.js';
import {readFileSync} from 'node:fs';

const id='72a4dca4-dc6a-5a3c-8359-a2107a13bab9';
const art=(file)=>readFileSync(new URL('../public/studio-library/'+file,import.meta.url)).toString('base64');
const validateApi=p=>{
 const result=characterAnimationSchema.safeParse(p.animation);
 assert.equal(result.success,true,JSON.stringify(result.error?.issues));
 const issues=[];
 refineCharacterPlan({...p,animation:result.data},{addIssue:x=>issues.push(x)});
 return issues;
};
function clinic(){
 const plan=localPlan({product:'استقبال العيادة',audience:'مرضى القاهرة',benefit:'حجز سهل',cta:'اتأكد من حجزك',style:'story',background:'office',seconds:16,castCount:2});
 plan.animation.renderer='layers-v1';
 plan.animation.cast.forEach((c,i)=>{c.artwork={id,revision:1,images:[{pose:"stand",image:art(i?"host-man-stand.webp":"visual-07-nour-stand.webp")}]};});
 plan.animation.shots.forEach((shot,i)=>{
  shot.artwork={id,revision:1,mode:'full',image:art('visual-07-clinic-portrait.webp')};
  shot.dialogue[0].text=i?'الحجز اتأكد':'بكرة هنجرب حاجة جديدة';
 });
 return plan;
}

test('plan supports a spoken shot, a candid listening reaction, and a no-actor cutaway through API and worker validation',()=>{
 const p=clinic();
 const [spoken,reaction]=p.animation.shots;
 reaction.dialogue=[];
 reaction.artwork.mode='background';
 reaction.placements.splice(1);
 reaction.placements[0].gesture='idle';
 reaction.placements[0].position='center';
 const cut=insertEditorialCutaway(p,1);
 assert.equal(cut.animation.shots[2].artwork.id,id);
 assert.deepEqual(cut.animation.shots[2].placements,[]);
 assert.deepEqual(cut.animation.shots[2].dialogue,[]);
 assert.deepEqual(validateCartoon(cut),[]);
 assert.deepEqual(validateApi(cut),[]);
 // The only speaker uses a fully composed plate; the listening actor needs no voice.
 assert.equal(Object.keys(previewVoiceKeys(cut.animation,'x')).length,1);
 delete cut.animation.shots[2].artwork;
 assert.match(validateCartoon(cut).join(' '),/من غير شخصيات/);
 assert.match(validateApi(cut)[0].message,/من غير شخصيات/);
 cut.animation.shots[2].screenTexts=[{text:'الحجز اتأكد',start:0,end:3,position:'middle'}];
 assert.deepEqual(validateCartoon(cut),[]);
 assert.deepEqual(validateApi(cut),[]);
 // Existing provider availability is not a prerequisite for validating the silent shots.
 const onlySilent=structuredClone(cut);
 onlySilent.animation.shots[0].dialogue=[];
 assert.equal(layeredInput(onlySilent),onlySilent);
 assert.deepEqual(previewVoiceKeys(onlySilent.animation,'x'),{});
 const missingSpeaker=structuredClone(cut);
 missingSpeaker.animation.shots[0].placements=[];
 assert.match(validateApi(missingSpeaker)[0].message,/المتكلم/);
 delete onlySilent.animation.renderer;
 assert.match(validateApi(onlySilent)[0].message,/المسار السابق/);
 assert.ok(validateCartoon(onlySilent).length>0);
 assert.equal(moveEditorialShot(onlySilent,0,1),onlySilent);
 assert.equal(spoken.dialogue.length,1);
});

test('board timeline, no-dialogue insertion, and reorder keep complete shot data aligned',()=>{
 const plan=clinic();
 plan.animation.shots[1].dialogue=[];
 plan.animation.shots[1].artwork.mode='background';
 plan.animation.shots[1].screenTexts=[{text:'تأكيد',start:1,end:2,position:'middle'}];
 const withInsert=insertEditorialCutaway(plan,0);
 assert.equal(withInsert.animation.shots[1].artwork,undefined,'do not copy original full composition');
 let rows=editorialRows(withInsert);
 assert.deepEqual(rows.map(s=>[s.start,s.end,s.mode]),[[0,8,'dialogue'],[8,11,'insert'],[11,19,'reaction']]);
 assert.equal(rows[0].dialogue[0].start,.3);
 const next=moveEditorialShot(withInsert,2,-1);
 rows=editorialRows(next);
 assert.deepEqual(rows.map(s=>[s.start,s.end,s.mode]),[[0,8,'dialogue'],[8,16,'reaction'],[16,19,'insert']]);
 assert.deepEqual(next.animation.shots.map(x=>x.sceneIndex),[0,1,2]);
 assert.equal(next.animation.shots[1].screenTexts[0].text,'تأكيد');
 assert.equal(next.scenes[1],plan.scenes[1]);
 assert.equal(plan.scenes.length,2);
 assert.equal(next.campaign.totalDurationSeconds,19);
 assert.equal(moveEditorialShot(next,0,-1),next);
 assert.equal(insertEditorialCutaway(next,-1),next);
 assert.equal(editorialClock(59.96),'01:00');
 assert.equal(editorialClock(8.3),'00:08.3');
});

test('six shots at 24 seconds are allowed on the layered renderer only; 32s stays the upload budget',()=>{
 const p=clinic();
 p.scenes.forEach(s=>{s.seconds=6;});
 p.campaign.totalDurationSeconds=12;
 p.animation.shots[1].artwork.mode='background';
 p.animation.shots[1].dialogue=[];
 p.animation.shots[1].placements.forEach(actor=>{actor.gesture='idle';});
 let six=p;
 for(let i=0;i<4;i++)six=insertEditorialCutaway(six,1);
 assert.equal(six.scenes.length,6);
 assert.equal(six.campaign.totalDurationSeconds,24);
 assert.equal(six.animation.shots.at(-1).sceneIndex,5);
 assert.deepEqual(validateApi(six),[]);
 assert.deepEqual(validateCartoon(six),[]);
 assert.equal(insertEditorialCutaway(six,0),six);
 const legacy=structuredClone(six);
 delete legacy.animation.renderer;
 assert.match(validateApi(legacy)[0].message,/أربع لقطات/);
 const tooLong=structuredClone(six);
 tooLong.scenes.forEach(s=>{s.seconds=8;});
 assert.match(validateApi(tooLong)[0].message,/32 ثانية/);
 assert.match(validateCartoon(tooLong)[0],/32 ثانية/);
 const tooMany=structuredClone(six.animation);
 tooMany.shots.push({...six.animation.shots[0],sceneIndex:6});
 assert.equal(characterAnimationSchema.safeParse(tooMany).success,false);
});
