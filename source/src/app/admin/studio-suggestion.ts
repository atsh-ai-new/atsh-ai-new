import {defaultStudioCairoVoice,isStudioCairoVoice,libraryArtSnapshot,sceneCamera,sceneCameraValue,validateCartoon,type Brief,type CameraAngle,type CameraDistance,type CartoonPlan,type Placement} from "./cartoon-plan";
import type {AssetData,AssetEntry} from "./studio-assets";

export type SuggestionAsset=AssetEntry&{payload:AssetData};
const locationRules=[
 ["hospital",/مستشفى/],["clinic",/عياد|طبيب|دكتور|أسنان/],["restaurant",/مطعم|أكل|كافيه|وجبة/],
 ["school",/مدرس|حضان|طالب|تلميذ|فصل دراسي/],["shop",/متجر|تسوق|محل|زبون/],
 ["workshop",/ورشة|مصنع|تصليح/],["street",/شارع|مواصلات|سيارة|تاكسي/],["home",/منزل|البيت|أسرة/],
 ["office",/مكتب|شركة|منصة|نظام/],
] as const;
const effectRules=[
 [/قط(?:ة|ط)|مواء/,/قط(?:ة|ط)|مواء|cat/i],[/كلب|نباح/,/كلب|نباح|dog/i],
 [/سيارة|محرك|مركبة/,/سيارة|محرك|مركبة|car|engine/i],[/باب/,/باب|door/i],
 [/تصفيق|يصفق/,/تصفيق|applause/i],[/جرس/,/جرس|bell/i],
] as const;
export function suggestionCandidates(entries:AssetEntry[],context:string){
 const active=entries.filter(a=>!a.archived&&a.renderReady!==false);
 const animal=/حيوان|قط(?:ة|ط)|كلب|أرنب|حصان|بطة/.test(context);
 const location=locationRules.find(([,re])=>re.test(context))?.[0];
 return [
  ...active.filter(a=>a.kind==="hero"&&a.category==="animal").sort((a,b)=>Number((b.category==="animal")===animal)-Number((a.category==="animal")===animal)).slice(0,6),
  ...active.filter(a=>a.kind==="background").sort((a,b)=>Number(b.locationType===location)-Number(a.locationType===location)).slice(0,5),
  ...active.filter(a=>a.kind==="music"&&(a.category==="effect"?effectRules.some(([when,name])=>when.test(context)&&name.test(a.name)): /هاد|خفيف|calm|soft/i.test(a.name))).slice(0,4)
 ];
}
function choose<T>(xs:T[],n:number){return xs.length?xs[n%xs.length]:undefined;}
function heroReady(a:SuggestionAsset){return a.payload.images.some(x=>x.pose==="stand")&&(a.payload.rig?.length||a.payload.images.some(x=>x.pose==="talk-open"));}
function pickHeroOrder(assets:SuggestionAsset[],context:string){
 const animal=/حيوان|قط(?:ة|ط)|كلب|أرنب|حصان|بطة/.test(context);
 return assets.filter(x=>x.kind==="hero"&&x.category==="animal"&&heroReady(x)).sort((a,b)=>Number((b.category==="animal")===animal)-Number((a.category==="animal")===animal));
}
export function hydrateSuggestion(source:CartoonPlan,brief:Brief,assets:SuggestionAsset[],performance:string[],useTemplateCamera:boolean,selected:CartoonPlan["animation"]["cast"]=[],selectedBackground?:SuggestionAsset){
 const ready=assets.filter(x=>!x.archived&&x.renderReady!==false),context=[brief.product,brief.benefit,source.concept].join(" ");
 const heroes=pickHeroOrder(ready,context),names=new Set<string>();
 const cast=source.animation.cast.map((c,i)=>{
  if(selected[i])return {...selected[i],id:c.id};
  const a=heroes[i], v=a?.payload.voice, savedVoice=v?.voiceId;
  // Connectivity only controls preview/production, never the chosen identity.
  const voiceId=isStudioCairoVoice(savedVoice)?savedVoice:isStudioCairoVoice(c.voice.voiceId)?c.voice.voiceId:defaultStudioCairoVoice(i);
  const baseName=a?.name.trim().slice(0,24)||c.name.trim().slice(0,24)||"بطل";
  const name=names.has(baseName)?`${baseName} ${i+1}`:baseName; names.add(name);
  return {...c,name,voice:{...c.voice,...v,voiceId},...(a?{artwork:libraryArtSnapshot({id:a.id,revision:a.revision,images:a.payload.images.filter(x=>["stand","talk-open","explain","point","wave","walk-a","walk-b"].includes(x.pose)),rig:a.payload.rig,walkCycles:a.payload.walkCycles})}:{})};
 });
 for(const c of selected.slice(cast.length)){
  let id=c.id;
  while(cast.some(existing=>existing.id===id))id="chosen-"+id.slice(0,20);
  cast.push({...c,id});
 }
 const alreadyOver=(p:CartoonPlan)=>validateCartoon(p).some(e=>e.includes("حجم صور"));
 const distance:CameraDistance[]=["wide","medium","close","wide"], angles:CameraAngle[]=["front","left","front","right"];
 const scenes=source.scenes.map((s,i)=>{
  const old=sceneCamera(s.camera);
  const camera=useTemplateCamera?sceneCameraValue(distance[i%4],angles[i%4]):sceneCameraValue(old.distance,old.angle);
  return {...s,camera,visual:useTemplateCamera?["قدم البطل والمكان، ووضح الهدف من أول جملة.","ركز على المشكلة أو الميزة أثناء الشرح.","قرّب على المتكلم وقت الجملة الرئيسية.","ارجع للكادر الواسع وختّم بدعوة واضحة."][source.scenes.length===1?3:(i===source.scenes.length-1?3:i)%4]:s.visual||"لقطة ثابتة",characters:cast.map(c=>c.name).join("، ")};
 });
 if(selectedBackground&&(selectedBackground.kind!=="background"||selectedBackground.archived||selectedBackground.renderReady===false||!selectedBackground.payload.images[0]?.image))throw Error("الخلفية المختارة مش جاهزة. اختار خلفية تانية من المكتبة.");
 const background=ready.filter(x=>x.kind==="background"&&x.payload.images.length);
 const sounds=ready.filter(x=>x.kind==="music"&&x.category==="effect"&&x.payload.audio);
 const music=ready.find(x=>x.kind==="music"&&x.category!=="effect"&&x.payload.audio&&/هاد|خفيف|calm|soft/i.test(x.name));
 const style=brief.style==="story"?"storytelling":brief.style==="problem"?"friendly_marketing":"educational";
 const policy=performance.includes(style)?{mode:"global" as const,performance:style as "storytelling"|"friendly_marketing"|"educational"}:undefined;
 const a=source.animation;
 const shots=a.shots.map((s,i)=>{
  const scene=scenes[s.sceneIndex]||scenes[i];
  const text=[scene.visual,scene.script,...s.dialogue.map(d=>d.text)].join(" ");
  const loc=locationRules.find(([,re])=>re.test(text))?.[0]||locationRules.find(([,re])=>re.test(context))?.[0];
  const bg=selectedBackground||choose(background.filter(x=>x.locationType===loc),i)||choose(background.filter(x=>x.locationType===brief.background),i)||choose(background.filter(x=>!x.locationType||x.locationType==="other"),i);
  const effect=effectRules.find(([re])=>re.test(text)||(i===0&&re.test(context)));
  const sound=effect?sounds.find(x=>effect[1].test(x.name)):undefined;
  const placements=s.placements.map(p=>{
   const art=cast.find(c=>c.id===p.characterId)?.artwork;
   const isSpeaker=s.dialogue.some(d=>d.speakerId===p.characterId);
   const allowed=(g:Placement["gesture"])=>g==="idle"||Boolean(art?.rig||art?.images.some(im=>im.pose===g));
   const fallbackGesture=isSpeaker&&allowed("explain")?"explain":"idle";
   // A sprite speaking via talk-open must keep an idle standing pose.
   const gesture=isSpeaker&&!art?.rig?"idle":!useTemplateCamera&&allowed(p.gesture)?p.gesture:fallbackGesture;
   const canWalk=Boolean(art?.rig||(art?.images.some(im=>im.pose==="walk-a")&&art?.images.some(im=>im.pose==="walk-b")));
   // A CTA like «هل نبدأ خطوة جديدة؟» is speech, not choreography.
   // The free template never invents walking; a prepared visual plan needs an explicit motion cue.
   const visualOnly=scene.visual||"";
   const requestedWalk=!useTemplateCamera&&!isSpeaker&&p.pose==="walk"&&/(?:يمشي|تمشي|المشي|يمشون|تمشيان)/.test(visualOnly);
   const action=requestedWalk&&canWalk&&s.placements.length===1?"walk" as const:"stand" as const;
   return {...p,action:art?action:undefined,pose:action,gesture:action==="walk"?"idle" as const:gesture};
  });
  return {...s,placements,artwork:bg?{id:bg.id,revision:bg.revision,image:bg.payload.images[0].image,mode:"background" as const,framing:"fill" as const}:s.artwork,
   effect:sound?{id:sound.id,revision:sound.revision,audio:sound.payload.audio!}:undefined};
 });
 const plan:CartoonPlan={...source,scenes,animation:{...a,renderer:"layers-v1",cast,shots,performancePolicy:policy,
  music:Boolean(music),musicTrack:music?{id:music.id,revision:music.revision,audio:music.payload.audio!}:undefined}};
 // Do not generate an unrenderable suggestion merely by attaching optional media.
 for(const s of [...shots].reverse())if(alreadyOver(plan))delete s.effect;
 if(alreadyOver(plan)){delete plan.animation.musicTrack;plan.animation.music=false;}
 if(selectedBackground&&alreadyOver(plan))throw Error("الخطة كبيرة مع الخلفية المختارة. اختار خلفية أخف أو مدة أقصر.");
 for(const s of [...shots].reverse())if(alreadyOver(plan))delete s.artwork;
 return plan;
}
