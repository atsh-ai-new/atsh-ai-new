"use client";

import {useState} from "react";
import {newId,studioCairoVoiceIds,isStudioCairoVoice,type CartoonPlan,type Scene,type Shot,type StudioCairoVoiceId,type StudioFormat} from "./cartoon-plan";
import {assetUrl,encodeArt} from "./studio-assets";
import {voiceNames} from "./studio-voices";
import {voiceStatus,voiceStatusText,type VoiceAvailability} from "./studio-voice-status";

const layouts={fit:"الصورة كاملة",cover:"ملء الكادر (قصّ الأطراف)",circle:"بطاقة دائرية"} as const;
const entrances={none:"ثابتة",fade:"ظهور تدريجي",slide:"دخول من تحت"} as const;
type Layout=keyof typeof layouts;
type Entrance=keyof typeof entrances;
type Proposal={text:string;seconds:number;layout:Layout;entrance:Entrance};
const durations=[3,4,5,6,7,8];
const total=(scenes:Scene[])=>scenes.reduce((sum,s)=>sum+s.seconds,0);
const voice=(id:StudioCairoVoiceId)=>({engine:"tiny-ar-msa" as const,voiceId:id,pitch:0,speed:1,intonation:1});
const narrator="narrator";
function blankCard(index:number){
 const scene:Scene={seconds:5,visual:"صورة مع تعليق صوتي",characters:"",lighting:"",script:"",caption:"",motion:"static",camera:"wide",props:"",sound:""};
 const shot:Shot={sceneIndex:index,background:"studio",placements:[],dialogue:[{id:newId("l"),speakerId:narrator,text:"",pronunciation:"",start:0}]};
 return {scene,shot};
}
export function emptyPhotoAd():CartoonPlan{
 const {scene,shot}=blankCard(0);
 return {version:1,approved:false,title:"",campaign:{objective:"إعلان بالصور",audience:"",keyMessage:"",tone:"",format:"9:16",totalDurationSeconds:scene.seconds},brand:{palette:"",logoPlacement:"",logoRules:""},concept:"إعلان بالصور مع تعليق صوتي",voiceover:"",musicAndSound:"تعليق صوتي قاهري",cta:"",scenes:[scene],postProduction:"",openQuestions:[],productionChecklist:[],animation:{version:1,mode:"cartoon",renderer:"layers-v1",pictureAd:true,cast:[{id:narrator,name:"الراوي",skin:"#000000",shirt:"#000000",hairColor:"#000000",hair:"bald",glasses:false,beard:false,voice:voice("egyptian-female")}],shots:[shot],subtitles:false,music:false,musicVolume:0,speechVolume:1,mouthIntensity:1}};
}
export function validatePhotoAd(p:CartoonPlan){
 const errors:string[]=[];
 if(p.title.trim().length<2)errors.push("اكتب اسم إعلان من حرفين على الأقل.");
 if(p.title.trim().length>180)errors.push("اسم الإعلان أطول من الحد المسموح.");
 if(total(p.scenes)>32)errors.push("مجموع المدد المطلوبة ما يزيدش عن ٣٢ ثانية.");
 p.animation.shots.forEach((shot,i)=>{
  const line=shot.dialogue[0],name="البطاقة "+(i+1)+": ";
  if(!shot.artwork?.image)errors.push(name+"ارفع صورتك.");
  if(!line?.text.trim())errors.push(name+"اكتب التعليق الصوتي.");
  else if(/[A-Za-z]/.test(line.pronunciation.trim()||line.text))errors.push(name+"اكتب نطق الكلمات الأجنبية بالعربي.");
 });
 return errors;
}
function suggestBrief(brief:string,benefit:string,cta:string,currentCount:number):Proposal[]{
 const phrases=[`بتدور على ${brief.trim()}؟`,benefit.trim()||`خلّينا نعرّفك على ${brief.trim()}.`,cta.trim()||"ابدأ دلوقتي وخد أول خطوة."];
 const count=currentCount<=1?3:currentCount;
 return Array.from({length:count},(_,i)=>{
  const role=i===0?0:i===count-1?2:1;
  const text=phrases[role].slice(0,90);
  return {text,seconds:Math.max(3,Math.min(6,Math.ceil(text.split(/\s+/).length/2.2+1))),layout:role===0?"circle":role===1?"fit":"cover",entrance:role===2?"slide":"fade"};
 });
}
export function StudioPhotoAdStart({plan,onOpen}:{plan:CartoonPlan;onOpen:(p:CartoonPlan,styles:CardStyles)=>void}){
 const [brief,setBrief]=useState(""),[benefit,setBenefit]=useState(""),[cta,setCTA]=useState(""),[idea,setIdea]=useState(false);
 const create=()=>{
  const suggestions=suggestBrief(brief,benefit,cta,plan.scenes.length);
  const styles:CardStyles={};
  const fixed=plan.animation.shots.reduce((sum,shot,i)=>sum+(shot.dialogue[0].text.trim()?plan.scenes[i].seconds:0),0);
  const blanks=suggestions.length-plan.animation.shots.filter(s=>s.dialogue[0].text.trim()).length;
  let remaining=Math.max(0,32-fixed-3*blanks);
  const cards=suggestions.map((p,i)=>{
   const {scene,shot}=plan.animation.shots[i]?{shot:plan.animation.shots[i],scene:plan.scenes[i]}:blankCard(i);
   const line=shot.dialogue[0];
   if(line.text.trim())return {scene,shot};
   const seconds=3+Math.min(p.seconds-3,remaining);
   remaining-=seconds-3;
   styles[line.id]={layout:p.layout,entrance:p.entrance};
   return {scene:{...scene,seconds},shot:{...shot,artwork:shot.artwork?{...shot.artwork,layout:p.layout,entrance:p.entrance}:undefined,dialogue:[{...line,text:p.text}]}};
  });
  const scenes=cards.map(x=>x.scene);
  onOpen({...plan,title:plan.title||brief.trim(),scenes,campaign:{...plan.campaign,totalDurationSeconds:total(scenes)},animation:{...plan.animation,shots:cards.map((x,i)=>({...x.shot,sceneIndex:i}))}},styles);
 };
 return <section className="admin-content-card cartoon-panel" aria-label="بدء إعلان بالصور"><h3>إعلان بالصور</h3>
  <p>اختار تبدأ بمساعدة الفكرة أو تجهّز البطاقات بإيدك. هتقدر تعدّل كل بطاقة قبل الإنتاج.</p>
  <div className="cartoon-actions">
   <button type="button" className="button" onClick={()=>setIdea(true)}>مساعد الفكرة</button>
   <button type="button" className="button button-outline" onClick={()=>onOpen(plan,{})}>كمّل من غير المساعد</button>
  </div>
  {idea&&<form onSubmit={e=>{e.preventDefault();if(brief.trim())create();}}>
   <p>اقتراح مجاني من الاستوديو. هيملا البطاقات الفاضية؛ الصور والنصوص اللي كتبتها مش هتتغيّر ولا هتتبعت لأي خدمة.</p>
   <div className="cartoon-grid">
    <label className="admin-field">فكرة الإعلان باختصار<input required maxLength={55} value={brief} onChange={e=>setBrief(e.target.value)} placeholder="مثال: طريقة أسهل لإدارة طلبات المتجر"/></label>
    <label className="admin-field">الميزة الأساسية (اختياري)<input maxLength={90} value={benefit} onChange={e=>setBenefit(e.target.value)}/></label>
    <label className="admin-field">دعوة الإجراء (اختياري)<input maxLength={90} value={cta} onChange={e=>setCTA(e.target.value)}/></label>
    <button type="submit" className="button" disabled={!brief.trim()}>إنشاء</button>
   </div>
  </form>}
 </section>;
}
export function StudioPhotoAdReview({plan}:{plan:CartoonPlan}){
 const format=plan.campaign.format==="16:9"?"16:9":"9:16", id=plan.animation.cast[0].voice.voiceId;
 return <><p>{isStudioCairoVoice(id)?voiceNames[id]:"الصوت المحدد"} · {format==="16:9"?"أفقي":"رأسي"} · {total(plan.scenes)} ثانية مبدئيًا</p><ol>
  {plan.scenes.map((s,i)=>{const shot=plan.animation.shots[i],art=shot.artwork;return <li key={shot.dialogue[0].id} style={{marginBlock:8}}>
   {art&&<div style={{display:"inline-flex",verticalAlign:"middle",marginInlineEnd:8}}><CardPreview layout={art.layout||"fit"} format={format} image={art.image}/></div>}
   {s.seconds} ثوانٍ مبدئيًا · {art?.layout&&layouts[art.layout]} · {art?.entrance&&entrances[art.entrance]} · {shot.dialogue[0].text}
  </li>;})}
 </ol></>;
}
export type CardStyles=Record<string,{layout?:Layout;entrance?:Entrance}>;

function CardPreview({layout,image,format}:{layout:Layout;image?:string;format:StudioFormat}){
 return <span aria-hidden="true" style={{aspectRatio:format==="9:16"?"9/16":"16/9",height:72,display:"grid",placeItems:"center",overflow:"hidden",background:"#101b32",borderRadius:4}}>
 {image?<img draggable={false} src={assetUrl(image)} alt="" style={{width:layout==="circle"?44:"100%",height:layout==="circle"?44:"100%",borderRadius:layout==="circle"?"50%":0,objectFit:layout==="fit"?"contain":"cover",minWidth:0,minHeight:0}}/>:
 <span style={{width:layout==="circle"?"60%":layout==="cover"?"100%":"78%",height:layout==="circle"?"auto":layout==="cover"?"100%":"48%",aspectRatio:layout==="circle"?"1":undefined,borderRadius:layout==="circle"?"50%":0,background:"linear-gradient(140deg,#c6eef4,#287e9b 60%,#173755)"}}/>}
 </span>;
}
export default function StudioPhotoAd({plan,onChange,roster,disabled,onError,styles,setStyles,onUpload}:{plan:CartoonPlan;onChange:(p:CartoonPlan)=>void;roster:VoiceAvailability[]|null;disabled:boolean;onError:(s:string)=>void;styles:CardStyles;setStyles:(next:(p:CardStyles)=>CardStyles)=>void;onUpload:(active:boolean)=>void}){
 const [upload,setUpload]=useState<string|null>(null);
 const format:StudioFormat=plan.campaign.format==="16:9"?"16:9":"9:16";
 const currentVoice=plan.animation.cast[0].voice.voiceId;
 const blocked=disabled||upload!==null;
 const ordered=(scenes:Scene[],shots:Shot[])=>onChange({...plan,scenes,campaign:{...plan.campaign,totalDurationSeconds:total(scenes)},animation:{...plan.animation,shots:shots.map((s,i)=>({...s,sceneIndex:i}))}});
 function patchCard(i:number,scene:Partial<Scene>,shot:Partial<Shot>){
  ordered(plan.scenes.map((s,j)=>j===i?{...s,...scene}:s),plan.animation.shots.map((s,j)=>j===i?{...s,...shot}:s));
 }
 function move(i:number,delta:number){
  const scenes=[...plan.scenes],shots=[...plan.animation.shots],j=i+delta;
  if(j<0||j>=scenes.length)return;
  [scenes[i],scenes[j]]=[scenes[j],scenes[i]];
  [shots[i],shots[j]]=[shots[j],shots[i]];
  ordered(scenes,shots);
 }
 return <section className="admin-content-card cartoon-panel" aria-label="محرر إعلان بالصور">
 <h3>إعلان بالصور</h3>
 <p>ارفع الصور اللي مجهّزها وحدّد ترتيبها. كل صورة ليها تعليق صوتي وإخراج مستقل. مفيش شخصية على الشاشة، والنص المكتوب للتعليق مش بيظهر تلقائيًا.</p>
 <fieldset disabled={blocked} className="cartoon-grid">
  <label className="admin-field">اسم إعلان الصور<input maxLength={180} value={plan.title} onChange={e=>onChange({...plan,title:e.target.value})}/></label>
  <label className="admin-field">مقاس إعلان الصور<select value={format} onChange={e=>onChange({...plan,campaign:{...plan.campaign,format:e.target.value}})}><option value="9:16">رأسي 9:16</option><option value="16:9">أفقي 16:9</option></select></label>
  <label className="admin-field cartoon-wide">صوت التعليق القاهري<select value={currentVoice} onChange={e=>{const id=e.target.value;if(isStudioCairoVoice(id))onChange({...plan,animation:{...plan.animation,cast:[{...plan.animation.cast[0],voice:voice(id)}]}});}}>{studioCairoVoiceIds.map(id=><option key={id} value={id}>{voiceNames[id]} · {voiceStatusText[voiceStatus(roster,id)]}</option>)}</select></label>
 </fieldset>
 <p>مجموع المدد المطلوبة: {total(plan.scenes)} / ٣٢ ثانية. المحرك يمدّ البطاقة لو الصوت أطول، أو يطلب تقصير النص لو تعدّى الحد. الكلام مش هيتقص.</p>
 <fieldset disabled={blocked} className="cartoon-grid">
 {plan.animation.shots.map((shot,i)=>{
  const scene=plan.scenes[i],line=shot.dialogue[0],art=shot.artwork;
  const layout=art?.layout||styles[line.id]?.layout||"fit",entrance=art?.entrance||styles[line.id]?.entrance||"fade";
  const style=(patch:{layout?:Layout;entrance?:Entrance})=>art?patchCard(i,{}, {artwork:{...art,...patch}}):setStyles(prev=>({...prev,[line.id]:{layout,entrance,...patch}}));
  return <article className="cartoon-placement cartoon-wide" key={line.id} aria-label={"بطاقة الصورة "+(i+1)}>
   <h4>بطاقة الصورة {i+1}</h4>
   <div className="cartoon-actions"><button type="button" aria-label={"تقديم البطاقة "+(i+1)} disabled={i===0} onClick={()=>{move(i,-1);}}>↑ قدّم</button><button type="button" aria-label={"تأخير البطاقة "+(i+1)} disabled={i===plan.scenes.length-1} onClick={()=>{move(i,1);}}>↓ أخّر</button><button type="button" disabled={plan.scenes.length===1} onClick={()=>{ordered(plan.scenes.filter((_,j)=>j!==i),plan.animation.shots.filter((_,j)=>j!==i));}}>احذف البطاقة</button></div>
   <label className="admin-field">{art?"استبدل الصورة":"ارفع صورة البطاقة"}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={async e=>{
    const file=e.target.files?.[0];e.target.value="";if(!file)return;
    setUpload(line.id);onUpload(true);onError("");
    try{const image=await encodeArt(file);patchCard(i,{}, {artwork:{id:art?.id||crypto.randomUUID(),revision:(art?.revision||0)+1,image,mode:"full",layout,entrance}});}
    catch(err){onError(err instanceof Error?err.message:"تعذر فتح الصورة.");}finally{setUpload(null);onUpload(false);}
   }}/></label>
   {upload===line.id&&<p role="status">جارٍ تجهيز الصورة…</p>}
   <div role="group" aria-label="معاينة أشكال عرض الصورة" style={{display:"flex",flexWrap:"wrap",gap:8}}>
    {(Object.keys(layouts) as Layout[]).map(k=><button key={k} type="button" aria-pressed={layout===k} className={"button "+(layout===k?"":"button-outline")} onClick={()=>style({layout:k})}><CardPreview layout={k} image={art?.image} format={format}/><span>{layouts[k]}</span></button>)}
   </div>
   <div className="cartoon-grid">
   <label className="admin-field">حركة الدخول<select value={entrance} onChange={e=>style({entrance:e.target.value as Entrance})}>{Object.entries(entrances).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
   <label className="admin-field">مدة البطاقة المطلوبة<select value={scene.seconds} onChange={e=>patchCard(i,{seconds:Number(e.target.value)},{})}>{durations.map(n=><option key={n} value={n}>{n} ثوانٍ</option>)}</select></label>
   <label className="admin-field cartoon-wide">نص التعليق الصوتي<textarea rows={2} maxLength={90} value={line.text} onChange={e=>patchCard(i,{}, {dialogue:[{...line,text:e.target.value,pronunciation:""}]})}/></label>
   <label className="admin-field">ضبط النطق بالعربي (اختياري)<input maxLength={90} value={line.pronunciation} onChange={e=>patchCard(i,{}, {dialogue:[{...line,pronunciation:e.target.value}]})}/></label>
   <label className="admin-field">عنوان ظاهر على الصورة (اختياري)<input maxLength={42} value={scene.caption} onChange={e=>patchCard(i,{caption:e.target.value},{})}/></label>
   </div>
  </article>;
 })}
 <button type="button" className="cartoon-add cartoon-wide" disabled={plan.scenes.length>=6||total(plan.scenes)>29} onClick={()=>{const {scene,shot}=blankCard(plan.scenes.length);scene.seconds=Math.min(5,32-total(plan.scenes));ordered([...plan.scenes,scene],[...plan.animation.shots,shot]);}}>+ إضافة بطاقة صورة</button>
 </fieldset>
 </section>;
}
