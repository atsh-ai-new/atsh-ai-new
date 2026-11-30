"use client";

import StudioPhotoAd,{emptyPhotoAd,validatePhotoAd,StudioPhotoAdStart,StudioPhotoAdReview,type CardStyles} from "./studio-photo-ad";
import {StudioCinemaKit} from "./studio-cinema-kit";
import StudioPacingReview from "./studio-pacing-review";
import StudioEditorialBoard from "./studio-editorial-board";
import StudioCinemaReview,{type StudioCinemaPilot} from "./studio-cinema-review";
import {useEffect,useRef,useState} from "react";
import {voiceStatus,voiceStatusText,type VoiceAvailability} from "./studio-voice-status";
import VoiceIdentity,{voiceNames} from "./studio-voices";
import {cinematicSets,cinematicSetChoices,cinematicSetForSnapshot,type CinematicSet,type SelectableCinematicSet} from "./studio-starter";
import {hydrateSuggestion,suggestionCandidates,type SuggestionAsset} from "./studio-suggestion";
import {attachAutomaticEffect,reconcileEffects} from "./studio-effect-lifecycle";
import StudioDialogueWaveform from "./studio-dialogue-waveform";
import StudioSfx,{defaultAssetEffect} from "./studio-sfx";
import StudioAssets,{libraryRequest,renderableOutfits,AssetPicker,assetUrl,encodeArt,type AssetEntry,type AssetData} from "./studio-assets";
import {cinemaKitConflicts,isStudioCairoVoice,completeWalk,libraryArtSnapshot,walkOptions,setSceneWalk,walkDirections,type WalkDirection,cameraDistances,cameraAngles,sceneCamera,sceneCameraValue,localPlan,singleScriptPlan,quickDurationForPreview,quickSpokenText,updateNamedStep,performanceNames,performancePolicyFor,effectivePerformance,newCharacter,newId,slot,validateCartoon,insertEditorialCutaway,moveEditorialShot,editorialDurationLimit,editorialShotLimit,type CartoonPlan,type Brief,type Character,type Placement,type Shot,type Dialogue,type ArtPose,type ArtImage,type SceneArtwork,type StudioFormat,type QuickMove,type VoicePerformance,type Voice,mouthShapes,type MouthCue} from "./cartoon-plan";
type Saved={id:string;title:string;status:string;source_filename:string;is_cartoon?:boolean;renderer?:string|null;has_video:boolean;studioSaved?:boolean;studioTargetId?:string|null;production_plan:CartoonPlan;brief_markdown:string;progress?:string;productionError?:string;cancelRequested?:boolean};
type ClientProject={id:string;customer_name:string;customer_email:string;template_id:string};

type Status={studioEditorial?:boolean;ideaPreview?:boolean;aiConfigured:boolean;characterVideoConfigured:boolean;studioWorkspace?:boolean};
const base="/api/admin/content-studio";
const cairoStudioVoices=[
 ["egyptian-male","راجل ١"],["egyptian-male-2","راجل ٢"],
 ["egyptian-female","ست ١"],["egyptian-female-2","ست ٢"],
 ["egyptian-child-male","ولد"],["egyptian-child-female","بنت"],
] as const;
const defaults:Brief={product:"",audience:"",benefit:"",cta:"تواصل معنا",style:"story",background:"office",seconds:16,castCount:2};

const frameFormats={"9:16":"رأسي Full HD","16:9":"أفقي Full HD"};
const asFormat=(s:string):StudioFormat=>s==="16:9"?"16:9":"9:16";
async function cinematicSnapshot(key:CinematicSet,format:StudioFormat):Promise<SceneArtwork>{
 const set=cinematicSets[key], frame=set.frames[format];
 const response=await fetch("/studio-library/"+frame.file,{cache:"force-cache"});
 if(!response.ok)throw Error("تعذر تحميل "+set.name+". اختر خلفية أخرى أو حاول تاني.");
 const blob=await response.blob();
 if(blob.type!=="image/webp"||!blob.size||blob.size>184320)throw Error("صورة الخلفية غير صالحة.");
 const image=await new Promise<string>((resolve,reject)=>{
  const reader=new FileReader();
  reader.onerror=()=>reject(Error("تعذر قراءة صورة الخلفية."));
  reader.onload=()=>resolve(String(reader.result).split(",")[1]);
  reader.readAsDataURL(blob);
 });
 return {id:frame.id,revision:1,image,mode:"background",framing:"fill"};
}

const bg={studio:"استوديو",office:"مكتب",technology:"تقنية"};
const pos={left:"أقصى اليسار","center-left":"يسار الوسط",center:"المنتصف","center-right":"يمين الوسط",right:"أقصى اليمين"};
const expressions={neutral:"طبيعي",happy:"سعيد",curious:"فضولي",serious:"جاد"};
const gestures={idle:"استماع",wave:"تلويح",point:"إشارة",explain:"شرح"};
function imageGestures(c:Character|undefined,outfitId?:string){
 const art=outfitId?c?.artwork?.outfits?.find(o=>o.id===outfitId):c?.artwork;
 if(!art||art.rig)return gestures;
 const options:Partial<typeof gestures>={idle:gestures.idle};
 for(const k of ["wave","point","explain"] as const)if(art.images.some(i=>i.pose===k))options[k]=gestures[k];
 return options as typeof gestures;
}
const poses={stand:"وقوف",sit:"جلوس",walk:"مشي"};
const artPoses:Record<ArtPose,string>={stand:"الصورة الأساسية (وقوف)", "talk-open":"الفم مفتوح أثناء الحديث", "walk-a":"المشي — خطوة أولى", "walk-b":"المشي — خطوة ثانية",sit:"جلوس",enter:"دخول / ركوب",exit:"خروج / نزول",eat:"الأكل",wave:"تلويح",point:"إشارة",explain:"شرح",think:"تفكير",tablet:"حمل تابلت",closed:"مغلق",open:"مفتوح"};
function imageActions(c:Character|undefined,outfitId?:string){
 const art=outfitId?c?.artwork?.outfits?.find(o=>o.id===outfitId):c?.artwork;
 const poses=new Set(art?.images.map(i=>i.pose)||[]);
 const choices:Partial<Record<NonNullable<Placement["action"]>,string>>={stand:"وقوف"};
 if(art?.rig||(poses.has("walk-a")&&poses.has("walk-b")))Object.assign(choices,{walk:"مشي بصور الخطوات","stairs-up":"صعود السلم","stairs-down":"نزول السلم"});
 if(art?.rig||poses.has("sit"))choices.sit="جلوس";
 if(poses.has("enter"))choices.enter="دخول / ركوب";
 if(poses.has("exit"))choices.exit="خروج / نزول";
 if(poses.has("eat"))choices.eat="أكل";
 if(poses.has("think"))choices.think="تفكير";
 if(poses.has("tablet"))choices.tablet="حمل تابلت";
 return choices as Record<NonNullable<Placement["action"]>,string>;
}
const hair={short:"قصير",long:"طويل",bald:"بدون شعر"};
async function req<T>(path:string,method="GET",body?:unknown){const r=await fetch(base+path,{method,credentials:"include",cache:"no-store",headers:body?{"Content-Type":(method==="PATCH"||path==="/manual")?"application/vnd.atsh-content-studio+json":"application/json"}:undefined,body:body?JSON.stringify(body):undefined});const v=await r.json().catch(()=>({}));if(!r.ok)throw Error(v.error||v.message||"تعذر تنفيذ العملية.");return v as T;}
function MouthCueEditor({cues,onChange,limit}:{cues:MouthCue[];onChange:(next:MouthCue[])=>void;limit:number}){
 const nextStart=cues.at(-1)?.endMs||0;
 function update(i:number,patch:Partial<MouthCue>){onChange(cues.map((cue,j)=>i===j?{...cue,...patch}:cue));}
 return <details className="cartoon-wide cartoon-advanced"><summary>ضبط أشكال الفم (اختياري)</summary>
  <p>التوقيت من بداية الجملة نفسها. اسمع الجملة الأول، وحدّد الأجزاء اللي عايز تصححها بس. باقي الجملة هيتحرك تلقائيًا مع الصوت. راجع التوقيت لو غيّرت سرعة الصوت.</p>
  {cues.map((cue,i)=><div className="cartoon-placement cartoon-grid" key={i}>
   <Select label={"شكل الفم "+(i+1)} value={cue.shape} choices={mouthShapes} onChange={shape=>update(i,{shape})}/>
   <label className="admin-field">بداية الشكل بالثانية<input type="number" min={0} max={limit/1000} step={.01} value={cue.startMs/1000} onChange={e=>update(i,{startMs:Math.round(Number(e.target.value)*1000)})}/></label>
   <label className="admin-field">نهاية الشكل بالثانية<input type="number" min={.04} max={limit/1000} step={.01} value={cue.endMs/1000} onChange={e=>update(i,{endMs:Math.round(Number(e.target.value)*1000)})}/></label>
   <button type="button" className="button button-outline" onClick={()=>onChange(cues.filter((_,j)=>j!==i))}>حذف شكل الفم {i+1}</button>
  </div>)}
  <button type="button" className="cartoon-add" disabled={cues.length>=18||limit-nextStart<40} onClick={()=>onChange([...cues,{startMs:nextStart,endMs:Math.min(limit,nextStart+120),shape:"closed"}])}>+ إضافة شكل فم</button>
 </details>;
}
function Select<K extends string>({value,choices,onChange,label}:{value:K;choices:Record<K,string>;onChange:(v:K)=>void;label:string}){return <label className="admin-field">{label}<select value={value} onChange={e=>onChange(e.target.value as K)}>{Object.entries(choices).map(([k,v])=><option key={k} value={k}>{String(v)}</option>)}</select></label>}
function Range({label,value,min,max,step,onChange}:{label:string;value:number;min:number;max:number;step:number;onChange:(n:number)=>void}){return <label className="admin-field">{label} <strong>{value}</strong><input type="range" min={min} max={max} step={step} value={value} onChange={e=>onChange(Number(e.target.value))}/></label>}
function ImageInput({label,disabled,onFile}:{label:string;disabled?:boolean;onFile:(file:File)=>void}){
 return <label className="admin-field">{label}<input type="file" accept="image/png,image/jpeg,image/webp" disabled={disabled} onChange={e=>{const file=e.target.files?.[0];e.target.value="";if(file)onFile(file);}}/></label>;
}
function DeliveryPreview({voice,text,pronunciation="",performance,disabled,timing,mouth}:{
 voice:Omit<Voice,"engine">;text:string;pronunciation?:string;performance:VoicePerformance;disabled?:boolean;timing?:{seconds:number;onExtend:(seconds:number)=>void};mouth?:{limit:number;cues:MouthCue[];onInsert:(cue:MouthCue)=>void};
}){
 const [sample,setSample]=useState(""),[message,setMessage]=useState(""),[busy,setBusy]=useState(false);
 const [duration,setDuration]=useState<number|null>(null);
 const [sampleFile,setSampleFile]=useState<Blob|null>(null);
 const player=useRef<HTMLAudioElement|null>(null);
 const request=useRef<AbortController|null>(null);
 const url=useRef("");
 useEffect(()=>()=>{request.current?.abort();if(url.current)URL.revokeObjectURL(url.current);},[]);
 const play=async()=>{
  const ctrl=new AbortController();request.current=ctrl;setBusy(true);setMessage("");setSample("");setDuration(null);setSampleFile(null);
  if(url.current){URL.revokeObjectURL(url.current);url.current="";}
  try{
   const r=await fetch(base+"/voice-preview",{method:"POST",credentials:"include",signal:ctrl.signal,headers:{"Content-Type":"application/json"},body:JSON.stringify({voiceId:voice.voiceId,pitch:voice.pitch,speed:voice.speed,intonation:voice.intonation,performance,text,pronunciation})});
   if(!r.ok)throw Error(r.status===429?"استنى دقيقة قبل ما تعيد المعاينة.":"الصوت المختار مش متاح للمعاينة دلوقتي.");
   const audio=await r.blob();
   if(!ctrl.signal.aborted){url.current=URL.createObjectURL(audio);setSample(url.current);if(mouth)setSampleFile(audio);}
  }catch(e){if(!ctrl.signal.aborted)setMessage(e instanceof Error?e.message:String(e));}
  finally{if(!ctrl.signal.aborted)setBusy(false);}
 };
 const minimum=duration===null?null:quickDurationForPreview(duration);
 return <div className="admin-field"><button type="button" className="button button-outline" disabled={disabled||busy||!text.trim()||text.length>90||/[A-Za-z[\]]/u.test(pronunciation||text)} onClick={()=>void play()}>{busy?"جارٍ تجهيز الصوت…":"اسمع أداء الجملة"}</button>
 {message&&<small role="alert">{message}</small>}{sample&&<audio ref={player} aria-label="معاينة أداء الجملة" controls preload={timing?"metadata":undefined} onLoadedMetadata={timing?e=>setDuration(e.currentTarget.duration):undefined} src={sample} style={{width:"100%"}}/>}
 {mouth&&sample&&sampleFile&&<details className="cartoon-wide cartoon-advanced"><summary>اضبط الفم على موجة الصوت</summary><StudioDialogueWaveform file={sampleFile} player={player} {...mouth} disabled={disabled}/></details>}
 {timing&&minimum!==null&&minimum>timing.seconds&&<div role="status">
  <small>{minimum<=8?`المعاينة دي محتاجة لقطة ${minimum} ثواني على الأقل.`:"المعاينة دي أطول من حد اللقطة السريعة. اختصر الجملة أو وزع الكلام على مشاهد."}</small>
  {minimum<=8&&<button type="button" className="button button-outline" disabled={disabled} onClick={()=>timing.onExtend(minimum)}>اضبط المدة على {minimum} ثواني</button>}
 </div>}</div>;
}
function DuetStepControls({options,visual,disabled,onChange}:{
 options:Character[];visual:string;disabled:boolean;onChange:(visual:string)=>void;
}){
 const [leadId,setLeadId]=useState("");
 const [move,setMove]=useState<Exclude<QuickMove,""|"startle"|"dread">>("left");
 const lead=options.find(c=>c.id===leadId)||options[0];
 const updated=lead?updateNamedStep(visual,lead.name,move):visual;
 const cleared=updateNamedStep(visual,"","");
 if(!lead)return null;
 return <details className="cartoon-advanced">
  <summary>خطوة جانبية في مشهد شخصيتين</summary>
  <p>اختار اللي هيتحرك واتجاهه. خليك على كادر كامل وافصل بين الشخصيتين؛ لو المساحة ضيقة المحرك مش هيزق الشخصية فوق التانية.</p>
  <div className="cartoon-grid">
   <label className="admin-field">الشخصية المتحركة<select disabled={disabled} value={lead.id} onChange={e=>setLeadId(e.target.value)}>{options.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
   <Select label="ناحية الخطوة" value={move} choices={{left:"يسار الشاشة",right:"يمين الشاشة","slow-left":"يسار الشاشة ببطء","slow-right":"يمين الشاشة ببطء"}} onChange={setMove}/>
  </div>
  <div className="cartoon-actions">
   <button type="button" className="button button-outline" disabled={disabled||updated===visual} onClick={()=>onChange(updated)}>أضف الخطوة للمشهد</button>
   {cleared!==visual.trimEnd()&&<button type="button" className="button button-outline" disabled={disabled} onClick={()=>onChange(cleared)}>أزل الخطوة من المشهد</button>}
  </div>
 </details>;
}
export default function CartoonStudio(){
 const [brief,setBrief]=useState<Brief>(defaults),[plan,setPlan]=useState<CartoonPlan|null>(null),[draft,setDraft]=useState<Saved|null>(null),[items,setItems]=useState<Saved[]>([]),[service,setService]=useState<Status>({aiConfigured:false,characterVideoConfigured:false}),[step,setStep]=useState(0),[active,setActive]=useState(0),[busy,setBusy]=useState(false),[msg,setMsg]=useState(""),[error,setError]=useState(""),[dirty,setDirty]=useState(false),[consent,setConsent]=useState(false),[video,setVideo]=useState(""),[ideaFile,setIdeaFile]=useState<File|null>(null);
 const [photoStyles,setPhotoStyles]=useState<CardStyles>({}),[photoUploading,setPhotoUploading]=useState(false);
 const [libraryOpen,setLibraryOpen]=useState(false);
 const [libraryMounted,setLibraryMounted]=useState(false);
 const openLibrary=()=>{setLibraryMounted(true);setLibraryOpen(true);};
 const videoFile=useRef<Blob|null>(null);
 const videoPlayer=useRef<HTMLVideoElement|null>(null);
 const videoRequest=useRef(0);
 const [previewPlan,setPreviewPlan]=useState<CartoonPlan|null>(null);
 function resetVideo(){videoRequest.current++;videoFile.current=null;setVideo("");setPreviewPlan(null);}
 const screenplayRef=useRef<HTMLElement>(null);
 const [scrollToScreenplay,setScrollToScreenplay]=useState(false);
 useEffect(()=>{if(scrollToScreenplay&&screenplayRef.current){screenplayRef.current.focus({preventScroll:true});screenplayRef.current.scrollIntoView({block:"start"});setScrollToScreenplay(false);}},[scrollToScreenplay]);
 const [suggestion,setSuggestion]=useState<{plan:CartoonPlan;names:Record<string,string>;template:boolean;libraryIssue:boolean}|null>(null);
 const [ideaCastMode,setIdeaCastMode]=useState<"keep"|"manual"|"auto">("manual");
 const [ideaHeroes,setIdeaHeroes]=useState<Record<number,SuggestionAsset>>({});
 const usingExistingCast=Boolean(plan&&ideaCastMode==="keep");
 const manualIdeaCast=!usingExistingCast&&ideaCastMode==="manual";
 const ideaCount=usingExistingCast?plan!.animation.cast.length:brief.castCount;
 const ideaSelectionReady=!manualIdeaCast||Array.from({length:ideaCount},(_,i)=>ideaHeroes[i]).every(Boolean);
 const [ideaTitle,setIdeaTitle]=useState("");
 const [ideaBackground,setIdeaBackground]=useState<SuggestionAsset|null>(null);
 const [newTitle,setNewTitle]=useState("");
 const [newForm,setNewForm]=useState(false);
 const [clientProjects,setClientProjects]=useState<ClientProject[]|null>(null);
 const [customerProject,setCustomerProject]=useState("");
 const [deliveryDraft,setDeliveryDraft]=useState<{source:string;projectId:string;id:string}|null>(null);
 useEffect(()=>{setCustomerProject("");setClientProjects(null);setDeliveryDraft(null);},[draft?.id]);
 const [quickAsset,setQuickAsset]=useState<(AssetEntry&{payload:AssetData})|null>(null),[quickScript,setQuickScript]=useState(""),[quickSeconds,setQuickSeconds]=useState(6);
 const [quickLocation,setQuickLocation]=useState<SelectableCinematicSet|"library"|"plain">("workshop");
 const [sceneSet,setSceneSet]=useState<SelectableCinematicSet>("workshop");
 const [quickBackdrop,setQuickBackdrop]=useState<(AssetEntry&{payload:AssetData})|null>(null);
 const [quickMove,setQuickMove]=useState<QuickMove>("");
 const [quickFormat,setQuickFormat]=useState<StudioFormat>("9:16");
 const [quickPerformance,setQuickPerformance]=useState<VoicePerformance>("natural");
 const [enginePerformance,setEnginePerformance]=useState<string[]>([]);
 const [supportsPolicy,setSupportsPolicy]=useState(false);
 const hasPerformance=enginePerformance.includes("natural");
 const styleChoices=Object.fromEntries(Object.entries(performanceNames).filter(([k])=>enginePerformance.includes(k))) as Record<VoicePerformance,string>;
 const [voiceRoster,setVoiceRoster]=useState<VoiceAvailability[]|null>(null);
 const [voiceCheck,setVoiceCheck]=useState(0);
 useEffect(()=>{let alive=true;let serial=0;
  const check=()=>{const request=++serial;void req<{performanceModes?:string[];performancePolicies?:boolean;voices?:VoiceAvailability[]}>("/voices").then(x=>{
   if(!alive||request!==serial)return;
   setEnginePerformance(x.performanceModes||[]);setSupportsPolicy(x.performancePolicies===true);
   setVoiceRoster(Array.isArray(x.voices)?x.voices:null);
  }).catch(()=>{if(alive&&request===serial)setVoiceRoster(null);});};
  check();const timer=setInterval(check,30000);return()=>{alive=false;clearInterval(timer);};
 },[voiceCheck]);
 const quickVoice=quickAsset?.payload.voice||{pitch:0,speed:1,intonation:1};
 const [layered,setLayered]=useState<{configured:boolean;online:boolean;shotCache?:boolean;mouthCues?:boolean;nativeModels?:boolean;nativeWomen?:boolean;nativeKids?:boolean;nativeKidsMotion?:boolean;pictureAds?:boolean;cinemaKit?:boolean;cinemaPilot?:StudioCinemaPilot}>({configured:false,online:false});
 useEffect(()=>{let alive=true;const check=()=>req<{configured:boolean;online:boolean;shotCache?:boolean;mouthCues?:boolean;nativeModels?:boolean;nativeWomen?:boolean;nativeKids?:boolean;nativeKidsMotion?:boolean;pictureAds?:boolean;cinemaKit?:boolean;cinemaPilot?:StudioCinemaPilot}>("/layered/status").then(v=>{if(alive)setLayered(v)}).catch(()=>{});void check();const timer=setInterval(()=>void check(),15000);return()=>{alive=false;clearInterval(timer)}},[]);
 const refresh=async()=>{const [s,l]=await Promise.all([req<Status>("/status"),req<{drafts:Saved[]}>("?renderer=layers-v1")]);setService(s);setItems(l.drafts.filter(d=>d.renderer==="layers-v1"));};
 useEffect(()=>{void refresh().catch(e=>setError(e.message));},[]);
 useEffect(()=>()=>{if(video)URL.revokeObjectURL(video);},[video]);
 useEffect(()=>()=>{videoRequest.current++;},[]);
 async function getVideo(id:string,renderedPlan:CartoonPlan){
  const ticket=++videoRequest.current;
  const r=await fetch(base+"/"+id+"/video",{credentials:"include",cache:"no-store"});
  if(ticket!==videoRequest.current)return;
  if(!r.ok)throw Error("تعذر تحميل الفيديو.");
  const blob=await r.blob();
  if(ticket===videoRequest.current){videoFile.current=blob;setVideo(URL.createObjectURL(blob));setPreviewPlan(normalize(renderedPlan));}
 }
 useEffect(()=>{if(draft?.status!=="generating")return;let alive=true;const id=draft.id;const poll=async()=>{try{const x=await req<{draft:Saved}>("/"+id);if(!alive)return;setDraft(x.draft);if(x.draft.status==="video_ready"){await getVideo(id,x.draft.production_plan);setMsg("الفيديو جاهز.");void refresh();}else if(x.draft.status!=="generating"){setError(x.draft.productionError==="character_cancelled"?"تم إلغاء الإنتاج.":x.draft.productionError==="picture_ad_voice_too_long"?"التعليق أطول من مدة الإخراج المتاحة. قصّر نص بطاقة أو قسّمه على أكتر من إعلان؛ مفيش كلام اتقص.":"لم يكتمل الإنتاج؛ راجع مدد الحوار ثم أعد المحاولة.");void refresh();}}catch(e){if(alive)setError(String(e));}};const timer=setInterval(()=>void poll(),5000);void poll();return()=>{alive=false;clearInterval(timer);};},[draft?.id,draft?.status]);
 const locked=busy||draft?.status==="generating";
 const change=(f:(p:CartoonPlan)=>CartoonPlan)=>{if(!locked&&plan){setPlan(f(plan));setDirty(true);setConsent(false);}};
 const changeA=(f:(a:CartoonPlan["animation"])=>CartoonPlan["animation"])=>change(p=>({...p,animation:reconcileEffects(f(p.animation))}));
 const changeCharacter=(id:string,patch:Partial<Character>,assetEffect?:Shot["effect"])=>changeA(a=>{
  const cast=a.cast.map(c=>c.id===id?{...c,...patch}:c);
  if(!("artwork" in patch))return {...a,cast};
  return {...a,cast,shots:a.shots.map(shot=>{
   const next={...shot,placements:shot.placements.map(p=>p.characterId===id?{...p,action:"stand" as const,pose:"stand" as const,gesture:"idle" as const,outfitId:undefined,walkDirection:undefined}:p)};
   return patch.artwork&&assetEffect?attachAutomaticEffect(next,cast,assetEffect,{kind:"hero",characterId:id,assetId:patch.artwork.id}):next;
  })};
 });
 const changeShot=(patch:Partial<Shot>,auto?:Parameters<typeof attachAutomaticEffect>[3],clip?:Parameters<typeof attachAutomaticEffect>[2])=>changeA(a=>({...a,shots:a.shots.map((s,i)=>{
  if(i!==active)return s;
  const next={...s,...patch};
  return auto?attachAutomaticEffect(next,a.cast,clip,auto):next;
 })}));
 // Snapshots belong to the project; saving an image into the reusable library is optional.
 const uploadCharacter=(c:Character,file:File,pose:ArtPose="stand")=>void run(async()=>{
  const image=await encodeArt(file);
  const current=c.artwork?.images??[];
  const images:ArtImage[]=[...current.filter(i=>i.pose!==pose),{pose,image}];
  if(images.length>13)throw Error("الحد الأقصى 13 وضعية للبطل.");
  changeCharacter(c.id,{nativeModel:undefined,artwork:{id:crypto.randomUUID(),revision:1,rig:c.artwork?.rig,outfits:c.artwork?.outfits,images:images.sort((a,b)=>Number(b.pose==="stand")-Number(a.pose==="stand"))}});
 });
 const uploadBackground=(file:File)=>void run(async()=>{const image=await encodeArt(file);changeShot({artwork:{id:crypto.randomUUID(),revision:1,image,mode:"background",framing:"fill"}});});
 const uploadProp=(file:File)=>void run(async()=>{const image=await encodeArt(file);changeShot({props:[...(shot?.props||[]),{id:crypto.randomUUID(),revision:1,image,x:.5,y:.74,size:.45,foreground:false}]});});
 const changeLine=(id:string,patch:Partial<Dialogue>)=>{
  const old=shot!.dialogue.find(l=>l.id===id);
  const retiming=old?.mouthCues?.length&&(["text","pronunciation","speakerId","performance"] as const).some(k=>k in patch&&patch[k]!==old[k]);
  if(retiming)setMsg("شلت تشكيل الفم القديم عشان محتاج توقيت جديد بعد تعديل الجملة.");
  changeShot({dialogue:shot!.dialogue.map(l=>l.id===id?{...l,...patch,...(retiming?{mouthCues:undefined}:{})}:l)});
 };
 const changePlacement=(id:string,patch:Partial<Placement>)=>changeShot({placements:shot!.placements.map(p=>p.characterId===id?{...p,...patch}:p)});
 const setField=<K extends keyof Brief>(k:K,v:Brief[K])=>setBrief(b=>({...b,[k]:v}));
 const run=async (work:()=>Promise<void>)=>{setBusy(true);setError("");setMsg("");try{await work();}catch(e){setError(e instanceof Error?e.message:String(e));}finally{setBusy(false);}};
 const chooseSceneWalk=(id:string,value:WalkDirection|"")=>run(async()=>{
  const art=plan?.animation.cast.find(c=>c.id===id)?.artwork;
  if(!art||!plan)return;
  const direction=value||undefined;
  let frames=direction?art.walkCycles?.[direction]:undefined;
  if(direction&&!completeWalk(frames)){
   const r=await libraryRequest<{revision:number;frames:NonNullable<typeof frames>}>("/"+art.id+"/walk/"+direction+"?revision="+art.revision);
   if(r.revision!==art.revision||!completeWalk(r.frames))throw Error("مراحل المشي غير متاحة لهذا الإصدار من الشخصية.");
   frames=r.frames;
  }
  setPlan(current=>current?setSceneWalk(current,active,id,art,direction,frames):current);
  setDirty(true);setConsent(false);
 });

 const changeFormat=(format:StudioFormat)=>void run(async()=>{
  if(!plan||locked||plan.campaign.format===format)return;
  const keys=[...new Set(plan.animation.shots.flatMap(shot=>{
   const key=shot.artwork?.mode==="background"?cinematicSetForSnapshot(shot.artwork.id):undefined;
   return key?[key]:[];
  }))];
  const sources=new Map(await Promise.all(keys.map(async key=>[key,await cinematicSnapshot(key,format)] as const)));
  change(p=>({...p,campaign:{...p.campaign,format},animation:{...p.animation,shots:p.animation.shots.map(s=>{
   const key=s.artwork?.mode==="background"?cinematicSetForSnapshot(s.artwork.id):undefined;
   const source=key?sources.get(key):undefined;
   return source&&s.artwork?{...s,artwork:{...source,framing:s.artwork.framing}}:s;
  })}}));
 });
 const normalize=(p:CartoonPlan):CartoonPlan=>({...p,animation:reconcileEffects({...p.animation,shots:[...p.animation.shots].sort((a,b)=>a.sceneIndex-b.sceneIndex)})});
 const load=(id:string)=>run(async()=>{const x=await req<{draft:Saved}>("/"+id);if(x.draft.production_plan.animation?.renderer!=="layers-v1")throw Error("هذا المشروع من المسار السابق وغير متاح هنا.");setDraft(x.draft);setIdeaTitle("");setIdeaBackground(null);setSuggestion(null);setPlan(normalize(x.draft.production_plan));setDirty(false);setConsent(false);setActive(0);setLibraryOpen(false);setStep(x.draft.status==="generating"||x.draft.has_video?4:x.draft.production_plan.animation.pictureAd?5:1);resetVideo();if(x.draft.has_video)await getVideo(id,x.draft.production_plan);});
 function seedSuggestion(){
  if(!plan)return;
  setIdeaCastMode("keep");setIdeaHeroes({});
  setBrief(b=>({...b,product:plan.title,audience:plan.campaign.audience,benefit:plan.campaign.keyMessage,cta:plan.cta,
   castCount:plan.animation.cast.length,seconds:Math.max(8,Math.min(32,Math.ceil(plan.scenes.reduce((n,s)=>n+s.seconds,0)/8)*8))}));
 }
 async function previewSuggestion(p:CartoonPlan,template:boolean){
  let entries:AssetEntry[]=[],libraryIssue=false;
  try{entries=(await libraryRequest<{assets:AssetEntry[]}>()).assets;}catch{libraryIssue=true;}
  const context=[brief.product,brief.benefit,p.concept,...p.scenes.flatMap(x=>[x.visual,x.script]),...p.animation.shots.flatMap(x=>x.dialogue.map(d=>d.text))].join(" ");
  const assets:SuggestionAsset[]=[];
  const candidates=suggestionCandidates(entries,context);
  for(let n=0;n<candidates.length;n+=4){
   const group=await Promise.allSettled(candidates.slice(n,n+4).map(a=>libraryRequest<{asset:SuggestionAsset}>("/"+a.id)));
   for(const result of group){if(result.status==="fulfilled")assets.push(result.value.asset);else libraryIssue=true;}
  }
  if(!ideaSelectionReady)throw Error("اختار كل الشخصيات اللي حددت عددها، أو خلّي المساعد يقترحها.");
  const used=new Set<string>();
  const selected=usingExistingCast?plan!.animation.cast:manualIdeaCast?Array.from({length:ideaCount},(_,i)=>{
   const a=ideaHeroes[i],c=newCharacter(i);
   const original=a.name.trim().slice(0,24)||"بطل";
   let name=original,serial=2;
   while(used.has(name))name=`${original} ${serial++}`;
   used.add(name);
   return {...c,name,voice:{...c.voice,...a.payload.voice,voiceId:isStudioCairoVoice(a.payload.voice?.voiceId)?a.payload.voice.voiceId:c.voice.voiceId},artwork:libraryArtSnapshot({id:a.id,revision:a.revision,images:a.payload.images,rig:a.payload.rig,walkCycles:a.payload.walkCycles,outfits:renderableOutfits(a.payload.outfits)})};
  }):undefined;
  if(selected&&p.animation.cast.length!==selected.length)throw Error("النموذج ما التزمش بعدد الشخصيات اللي اخترته. جرّب المقترح المجاني.");
  const proposal=hydrateSuggestion(p,brief,assets,enginePerformance,template,selected,ideaBackground||undefined);
  if(ideaTitle)proposal.title=ideaTitle;
  if(plan){proposal.title=plan.title;proposal.campaign={...proposal.campaign,format:plan.campaign.format,objective:plan.campaign.objective||proposal.campaign.objective};}
  setSuggestion({plan:proposal,names:Object.fromEntries([...assets,...(ideaBackground?[ideaBackground]:[])].map(a=>[a.id,a.name])),template,libraryIssue});
  setConsent(false);setMsg("");
 }
 function acceptSuggestion(){
  if(!suggestion||locked)return;
  if(plan?.concept.trim()&&!window.confirm("استبدال السيناريو والمشاهد بالخطة والأبطال الظاهرين في المعاينة؟"))return;
  setPlan(suggestion.plan);setSuggestion(null);setIdeaBackground(null);setIdeaTitle("");setNewTitle("");setNewForm(false);
  setDirty(true);setLibraryOpen(false);setStep(1);setActive(0);setError("");
  setScrollToScreenplay(true);
  setMsg("الخطة اتمّلت في إنشاء الإعلان. راجعها وعدّل اللي تحبه قبل الإنتاج.");
 }
 const local=()=>run(async()=>{
  if(brief.product.trim().length<2)throw Error("اكتب اسم المنتج أو فكرة الإعلان.");
  await previewSuggestion(localPlan({...brief,castCount:ideaCount}),true);
 });
 const startProject=()=>{
  const title=newTitle.trim();
  if(locked||title.length<2)return;
  if(dirty&&!window.confirm("بدء مشروع جديد من غير حفظ التعديلات؟"))return;
  setPlan(null);setDraft(null);setSuggestion(null);setIdeaBackground(null);setIdeaTitle(title);
  setBrief({...defaults,product:title});setIdeaFile(null);setIdeaCastMode("manual");setIdeaHeroes({});
  resetVideo();setDirty(false);setConsent(false);setActive(0);setNewTitle("");setNewForm(false);
  setError("");setMsg("");setStep(2);
 };
 const startManualProject=()=>{
  if(locked||!ideaTitle)return;
  const p=localPlan({...defaults,product:ideaTitle,seconds:6,castCount:1});
  const person={...p.animation.cast[0],name:"البطل الأول"};
  setPlan({...p,concept:"",scenes:[{...p.scenes[0],visual:"لقطة ثابتة",caption:"",script:"",sound:"",camera:"wide",motion:"static"}],
   animation:{...p.animation,renderer:"layers-v1",cast:[person],music:false,subtitles:false,shots:[{...p.animation.shots[0],
    placements:[{characterId:person.id,position:"center",expression:"neutral",gesture:"idle",pose:"stand"}],
    dialogue:[{...p.animation.shots[0].dialogue[0],text:""}]}]}});
  setIdeaTitle("");setSuggestion(null);setDirty(true);setConsent(false);setStep(1);
 };
 const quick=()=>void run(async()=>{
   if(!quickAsset)throw Error("اختار شخصية من المكتبة.");
   if(dirty&&!window.confirm("إنشاء مشروع جديد دون حفظ التعديلات الحالية؟"))return;
   const a=quickAsset, baseCharacter=newCharacter(0);
   const chosen=quickLocation==="library"?quickBackdrop:undefined;
   if(quickLocation==="library"&&!chosen?.payload.images[0])throw Error("اختار مكان اللقطة من المكتبة.");
   const artwork:SceneArtwork|undefined=chosen?{id:chosen.id,revision:chosen.revision,image:chosen.payload.images[0].image,mode:"background",framing:"fill"}:undefined;
   const p=singleScriptPlan({...baseCharacter,name:a.name.slice(0,30),
    artwork:libraryArtSnapshot({id:a.id,revision:a.revision,images:a.payload.images,rig:a.payload.rig,walkCycles:a.payload.walkCycles,outfits:renderableOutfits(a.payload.outfits)}),
    voice:{...baseCharacter.voice,...a.payload.voice,voiceId:isStudioCairoVoice(a.payload.voice?.voiceId)?a.payload.voice.voiceId:baseCharacter.voice.voiceId}},quickScript,quickSeconds,{artwork,move:quickMove,performance:hasPerformance?quickPerformance:undefined,format:quickFormat});
   if(quickLocation!=="plain"&&quickLocation!=="library")p.animation.shots[0].artwork=await cinematicSnapshot(quickLocation,quickFormat);
   p.animation.shots[0]=attachAutomaticEffect(p.animation.shots[0],p.animation.cast,defaultAssetEffect({...a,category:a.payload.category||a.category}),{kind:"hero",characterId:baseCharacter.id,assetId:a.id});
   setPlan(p);setDraft(null);setDirty(true);setConsent(false);resetVideo();setActive(0);setLibraryOpen(false);setStep(1);
 });
 const ai=()=>run(async()=>{
  if(!consent)throw Error("أكد الموافقة على استخدام نموذج النص الحالي.");
  if(!service.ideaPreview)throw Error("معاينة النموذج من غير حفظ لسه مش متاحة؛ استخدم المقترح المجاني.");
  const file=ideaFile||new File([`الفكرة: ${brief.product}\nالجمهور: ${brief.audience}\nالفائدة: ${brief.benefit}\nالدعوة: ${brief.cta}\nالمدة: ${brief.seconds} ثانية\nعدد الشخصيات: ${ideaCount}\nالأسلوب: ${brief.style}، الخلفية: ${brief.background}`],"cartoon-idea.txt",{type:"text/plain"});
  const r=await fetch(base+"/analyze",{method:"POST",credentials:"include",headers:{"Content-Type":file.type||"application/octet-stream","X-File-Name":encodeURIComponent(file.name),"X-Analysis-Consent":"openai-cartoon","X-Studio-Idea-Preview":"1"},body:file});
  const j=await r.json();
  if(!r.ok||!j.suggestion?.productionPlan)throw Error(j.error||"تعذر التخطيط.");
  await previewSuggestion(normalize(j.suggestion.productionPlan),false);
 });
 const policy=plan?performancePolicyFor(plan.animation):{mode:"none" as const};
 const pictureAd=plan?.animation.pictureAd===true;
 const errors=plan?(pictureAd?validatePhotoAd(plan):[...validateCartoon(plan),...plan.scenes.flatMap((s,i)=>s.visual.trim()?[]:["المشهد "+(i+1)+": اكتب توجيه المشهد، أو استخدم «لقطة ثابتة»."])]):[];
 const productionErrors=plan?[...plan.animation.cast.flatMap(c=>(!isStudioCairoVoice(c.voice.voiceId)||voiceStatus(voiceRoster,c.voice.voiceId)!=="available")&&plan.animation.shots.some(shot=>shot.dialogue.some(line=>line.speakerId===c.id))?["صوت "+c.name+" المحدد غير متاح حاليًا. راجعه أو اختار صوتًا تاني بنفسك."]:[]),...plan.animation.shots.flatMap((shot,i)=>{
  if(shot.cinemaKit)return layered.cinemaKit?[]:["المشهد "+(i+1)+": عامل مكتبة Blender مش متصل."];
  if(shot.artwork?.mode==="full")return [];
  return shot.placements.flatMap(placement=>{
   const c=plan.animation.cast.find(x=>x.id===placement.characterId);
   const art=placement.outfitId?c?.artwork?.outfits?.find(o=>o.id===placement.outfitId):c?.artwork;
   if(c?.nativeModel){
    const woman=c.nativeModel==="hanaa-v1"||c.nativeModel==="sherin-v1";
    const child=c.nativeModel==="omar-v1"||c.nativeModel==="salma-v1";
    if(!layered.nativeModels||(woman&&!layered.nativeWomen)||(child&&!layered.nativeKids))return ["عامل رندر الشخصية ثلاثية الأبعاد غير متصل."];
    const action=placement.action||placement.pose||"stand";
    if(child&&(action==="walk"||action==="sit")&&plan.scenes[shot.sceneIndex].seconds>4)return ["مشي وقعدة عمر وسلمى: خلّي مدة اللقطة من ٣ إلى ٤ ثواني."];
    return (woman?["stand"]:child?(layered.nativeKidsMotion?["stand","walk","sit"]:["stand"]):["stand","walk"]).includes(action)&&!placement.outfitId&&!placement.walkDirection&&placement.gesture==="idle"?[]:[child?"عمر وسلمى 3D: اختار حركة متاحة من غير طقم بديل أو إيماءة.":woman?"ريم وندا 3D: اختار الوقوف من غير طقم بديل أو إيماءة.":"آدم وكريم 3D: اختار الوقوف أو المشي من غير طقم بديل أو إيماءة."];
   }
   if(!art?.images.some(x=>x.pose==="stand"))return ["المشهد "+(i+1)+": اختار صورة وقوف لـ"+(c?.name||"الشخصية")+"."];
   if(shot.dialogue.some(line=>line.speakerId===placement.characterId)&&!art.rig&&!art.images.some(x=>x.pose==="talk-open"))
    return ["المشهد "+(i+1)+": أضف وضعية الفم المفتوح أو طبقات التحريك لـ"+c?.name+"."];
   return [];
  });
 })]:[];

 async function save(status:"draft"|"reviewed",temporary=false,keepPreview=false){
  if(!plan)return;
  const p={...plan,animation:reconcileEffects(plan.animation),approved:false as const,campaign:{...plan.campaign,totalDurationSeconds:plan.scenes.reduce((n,s)=>n+s.seconds,0)}};
  if(errors.length)throw Error(errors.join(" "));
  if(temporary&&!service.studioWorkspace)throw Error("المعاينة المؤقتة بتتجهز على السيرفر. جرّب تاني بعد التحديث.");
  const fork=temporary&&draft?.id&&draft.studioSaved!==false;
  const id=fork?undefined:draft?.id;
  const body={title:p.title,briefMarkdown:draft?.brief_markdown||(pictureAd?"خطة إنتاج إعلان بالصور. ":"خطة إنتاج إعلاني كرتوني. ")+p.concept,productionPlan:p,status,
   ...(service.studioWorkspace?{studioSaved:!temporary,...(fork?{studioTargetId:draft.id}:{})}:{})};
  const out=await req<{draft:Saved}>(id?"/"+id:"/manual",id?"PATCH":"POST",body);
  setDraft(out.draft);setPlan(normalize(out.draft.production_plan));setDirty(false);if(!keepPreview)resetVideo();void refresh().catch(()=>{});return out.draft;
 }
 const produce=(oneShot=false)=>run(async()=>{
  if(!layered.online)throw Error("محرك السيرفر غير متصل.");
  if(pictureAd&&!layered.pictureAds)throw Error("عامل إخراج إعلانات الصور مش متاح حاليًا.");
  if(productionErrors.length)throw Error(productionErrors.join(" "));
  const d=draft?.status==="reviewed"&&draft.studioSaved===false&&!dirty?draft:await save("reviewed",true,Boolean(video));
  if(!d)throw Error("تعذر تجهيز المعاينة المؤقتة.");
  await req("/"+d.id+"/layered","POST",{});
  setDraft({...d,status:"generating",progress:"layered_queued",has_video:false});setStep(4);
  setMsg(oneShot?"جارٍ تحديث المعاينة. المحرك يعيد استخدام اللقطات اللي لسه متاحة وماتغيرتش.":"تم طلب معاينة مؤقتة. الإعلان مش هيتحفظ تلقائيًا.");
 });
 async function adminDoc<T>(path:string,init?:RequestInit):Promise<T>{
  const response=await fetch("/api/admin/"+path,{...init,credentials:"include",cache:"no-store"});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw Error(data.error||"تعذر تنفيذ العملية. راجع الصلاحيات.");
  return data as T;
 }
 const queuePlatform=()=>void run(async()=>{
  if(!draft?.has_video||dirty)return;
  if(!window.confirm("تحويل نسخة خاصة إلى فيديوهات المنصة؟ الفيديو مش هيتنشر تلقائيًا."))return;
  await req("/"+draft.id+"/platform-queue","POST",{});
  setMsg("الإعلان اتنقل كمسودة خاصة في «فيديوهات المنصة». ما اتنشرش.");
 });
 const pickCustomer=()=>void run(async()=>{
  const out=await adminDoc<{projects:ClientProject[]}>("journey/projects");
  setClientProjects(out.projects);
 });
 const saveForCustomer=()=>void run(async()=>{
  const target=clientProjects?.find(p=>p.id===customerProject);
  if(!target||!draft?.has_video||dirty||!video)return;
  if(!window.confirm("حفظ نسخة خاصة لـ«"+target.customer_name+"» في التسليمات؟ مش هتتنشر للعميل دلوقتي."))return;
  const blob=await fetch(video).then(r=>{if(!r.ok)throw Error("تعذر قراءة الفيديو.");return r.blob();});
  const mime="video/mp4";
  if(!blob.size||blob.size>25*1024*1024)throw Error("ملف الفيديو مش صالح للنقل.");
  const source=draft.id+":"+video;
  let id=deliveryDraft?.source===source&&deliveryDraft.projectId===target.id?deliveryDraft.id:undefined;
  if(!id){
   const out=await adminDoc<{deliverable:{id:string}}>("deliverables",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({projectId:target.id,title:draft.title,kind:"video",assetUrl:""})});
   id=out.deliverable.id;setDeliveryDraft({source,projectId:target.id,id});
  }
  await adminDoc("deliverables/"+id+"/file",{method:"PUT",headers:{"Content-Type":mime},body:blob});
  setMsg("نسخة الفيديو اتحفظت في تسليمات العميل كمسودة خاصة. ما اتبعتتش للعميل.");
 });
 const preserveVideo=()=>run(async()=>{
  if(!draft?.has_video||dirty||!service.studioWorkspace)return;
  if(draft.studioTargetId&&!window.confirm("تحفظ التعديلات وتستبدل النسخة المحفوظة بالإعلان ده؟"))return;
  const out=await req<{projectId:string}>("/"+draft.id+"/keep","POST",{});
  setDraft({...draft,id:out.projectId,studioSaved:true,studioTargetId:null});setMsg("تم حفظ الفيديو والمشروع.");
  await refresh();
 });
 const deleteProject=(item:Saved)=>void run(async()=>{
  if(!service.studioWorkspace||item.status==="generating"||!window.confirm("حذف «"+item.title+"» وفيديو المشروع؟ العملية لا ترجع."))return;
  await req("/"+item.id,"DELETE",{title:item.title});
  if(draft?.id===item.id){setDraft(null);setPlan(null);setDirty(false);setActive(0);resetVideo();setStep(0);}
  setMsg("تم حذف المشروع المحدد.");
  await refresh();
 });
 const addCast=()=>changeA(a=>{
  let n=a.cast.length+1;
  while(a.cast.some(c=>c.name==="شخصية "+n))n++;
  const c={...newCharacter(a.cast.length),name:"شخصية "+n};
  return {...a,cast:[...a.cast,c],shots:a.shots.map((shot,i)=>{
   if(i!==active)return shot;
   const next:Placement[]=[...shot.placements,{characterId:c.id,position:"center",pose:"stand",gesture:"idle",expression:"neutral"}];
   return {...shot,placements:next.map((p,j)=>({...p,position:slot(next.length,j)}))};
  })};
 });
 const removeCast=(id:string)=>{
  if(plan?.animation.shots.some(s=>s.dialogue.some(l=>l.speakerId===id))){setError("انقل جمل الشخصية لمتكلم آخر قبل حذفها من المشروع.");return;}
  if(plan?.animation.shots.some(s=>s.placements.length===1&&s.placements[0].characterId===id)){setError("اختار بطلًا بديلًا للمشهد قبل إزالة الشخصية الوحيدة.");return;}
  changeA(a=>({...a,cast:a.cast.filter(c=>c.id!==id),shots:a.shots.map(s=>({...s,placements:s.placements.filter(p=>p.characterId!==id)}))}));
 };
 const shot=plan?.animation.shots[active],scene=plan?.scenes[active];
 const editorial=service.studioEditorial===true&&plan?.animation.renderer==="layers-v1";
 const remainingCutSeconds=editorialDurationLimit-(plan?.scenes.reduce((n,s)=>n+s.seconds,0)||0);
 const moveShot=(index:number,direction:-1|1)=>{
  if(!editorial||!plan||locked)return;
  const adjusted=moveEditorialShot(plan,index,direction);
  if(adjusted===plan)return;
  change(()=>adjusted);setActive(index+direction);
 };
 const insertCutaway=(inheritBackground=true)=>{
  if(!editorial||!plan||locked)return;
  const adjusted=insertEditorialCutaway(plan,active,inheritBackground);
  if(adjusted===plan)return;
  change(()=>adjusted);setActive(active+1);
 };
 const changedShot=(()=>{
  if(!layered.shotCache||!video||!dirty||!plan||!previewPlan||draft?.studioSaved!==false||plan.scenes.length!==previewPlan.scenes.length)return -1;
  const globals=(p:CartoonPlan)=>{const {shots,...rest}=p.animation;void shots;return JSON.stringify([p.campaign.format,rest]);};
  if(globals(plan)!==globals(previewPlan))return -1;
  const changed=plan.scenes.flatMap((next,i)=>JSON.stringify([next,plan.animation.shots[i]])===JSON.stringify([previewPlan.scenes[i],previewPlan.animation.shots[i]])?[]:[i]);
  return changed.length===1&&plan.scenes[changed[0]].seconds===previewPlan.scenes[changed[0]].seconds?changed[0]:-1;
 })();
 const duetCandidates=(()=>{
  if(!plan||!shot||!scene||plan.campaign.format!=="16:9"||sceneCamera(scene.camera).distance==="medium"||shot.placements.length!==2||shot.artwork?.mode==="full"||shot.props?.some(p=>p.foreground))return [];
  const placements=shot.placements, screenX={left:.18,"center-left":.38,center:.5,"center-right":.62,right:.82};
  if(Math.abs(screenX[placements[0].position]-screenX[placements[1].position])<.43||placements.some(p=>p.gesture!=="idle"||(p.action||p.pose)!=="stand"))return [];
  const cast=placements.map(p=>{
   const c=plan.animation.cast.find(c=>c.id===p.characterId),art=p.outfitId?c?.artwork?.outfits?.find(o=>o.id===p.outfitId):c?.artwork;
   return {c,art};
  });
  if(cast.some(x=>!x.c||!x.art?.images.some(i=>i.pose==="stand")||(!x.art.rig&&shot.dialogue.some(l=>l.speakerId===x.c?.id))))return [];
  return cast.flatMap(x=>x.c&&x.art?.rig&&!/[:\[\]\r\n]/u.test(x.c.name)?[x.c]:[]);
 })();
 const addScene=()=>{if(!plan||plan.scenes.length>=(editorial?editorialShotLimit:4)||remainingCutSeconds<3)return;const n=plan.scenes.length,c=plan.animation.cast[0];change(p=>({...p,scenes:[...p.scenes,{...p.scenes[0],seconds:Math.min(6,remainingCutSeconds),visual:"لقطة ثابتة",caption:"",script:"",sound:"",camera:"wide",motion:"static"}],animation:{...p.animation,shots:[...p.animation.shots,{sceneIndex:n,background:brief.background,placements:[{characterId:c.id,position:"center",expression:"neutral",gesture:plan.animation.renderer==="layers-v1"?"idle":"explain",pose:"stand"}],dialogue:[{id:newId("l"),speakerId:c.id,text:"",pronunciation:"",start:.3}]}]}}));setActive(n);};
 const removeScene=()=>{if(!plan||plan.scenes.length<=1)return;change(p=>({...p,scenes:p.scenes.filter((_,i)=>i!==active),animation:{...p.animation,shots:p.animation.shots.filter((_,i)=>i!==active).map((s,i)=>({...s,sceneIndex:i}))}}));setActive(0);};
 const showCharacter=(c:Character,on:boolean)=>{if(!shot)return;if(!on&&shot.placements.length===1&&!editorial){setError("اختار بطل بديل قبل إزالة الشخصية الوحيدة.");return;}if(!on&&shot.dialogue.some(l=>l.speakerId===c.id)){setError("انقل حوار الشخصية قبل إزالتها من المشهد.");return;}const pl=on?[...shot.placements,{characterId:c.id,position:"center" as const,pose:"stand" as const,expression:"neutral" as const,gesture:"idle" as const}]:shot.placements.filter(p=>p.characterId!==c.id);changeShot({placements:pl.map((p,i)=>({...p,position:slot(pl.length,i)}))},on&&c.artwork?{kind:"hero",characterId:c.id,assetId:c.artwork.id}:undefined,defaultAssetEffect({kind:"hero",category:"animal",name:c.name}));};
 const ideaAssistant=()=> <>
 {(step===1||step===2)&&!libraryOpen&&<details key={step} open={step===2?true:undefined} className="admin-content-card cartoon-panel"><summary onClick={e=>{if(!suggestion&&!e.currentTarget.parentElement?.hasAttribute("open"))seedSuggestion();}}>مساعد إعداد الفكرة (اختياري)</summary><h3>اكتب فكرة الإعلان</h3><p>حدد البيانات الأساسية. المقترح المجاني يستخدم قوالب محلية؛ النموذج النصي المتصل اختياري ويستخدم رصيد API.</p><fieldset disabled={locked} className="cartoon-grid"><label className="admin-field cartoon-wide">المنتج أو فكرة الإعلان<textarea aria-label="المنتج أو فكرة الإعلان" rows={3} maxLength={180} value={brief.product} onChange={e=>setField("product",e.target.value)} placeholder="مثال: منصة لإدارة مشروعك"/></label><label className="admin-field">الجمهور المستهدف<input maxLength={240} value={brief.audience} onChange={e=>setField("audience",e.target.value)}/></label><label className="admin-field">القيمة أو الميزة الرئيسية<input maxLength={240} value={brief.benefit} onChange={e=>setField("benefit",e.target.value)}/></label><label className="admin-field">دعوة الإجراء<input maxLength={28} value={brief.cta} onChange={e=>setField("cta",e.target.value)}/></label><Select label="القالب الإعلاني" value={brief.style} choices={{story:"قصة قصيرة",problem:"مشكلة وحل",intro:"تعريف بالخدمة"}} onChange={v=>setField("style",v)}/><div className="cartoon-wide">
  <AssetPicker kind="background" label="خلفية الإعلان من المكتبة" disabled={locked} onPick={a=>{
   if(!a.payload.images[0]?.image){setError("الخلفية دي مفيهاش صورة جاهزة.");return;}
   setIdeaBackground(a);setSuggestion(null);setError("");
  }}/>
  {ideaBackground?<div><p>الخلفية المختارة: <strong>{ideaBackground.name}</strong></p>
    <img src={assetUrl(ideaBackground.payload.images[0].image)} alt="معاينة الخلفية المختارة للإعلان" style={{maxHeight:120,maxWidth:"100%",objectFit:"contain"}}/>
    <button type="button" disabled={locked} onClick={()=>{setIdeaBackground(null);setSuggestion(null);}}>إلغاء اختيار الخلفية</button>
  </div>:<Select label="خلفية أساسية عند عدم اختيار صورة" value={brief.background} choices={bg} onChange={v=>{setField("background",v);setSuggestion(null);}}/>}
 </div><label className="admin-field">المدة<select value={brief.seconds} onChange={e=>setField("seconds",Number(e.target.value))}>{[8,12,16,24,32].map(n=><option key={n} value={n}>{n} ثانية</option>)}</select></label><label className="admin-field">مين يختار الشخصيات؟
  <select value={usingExistingCast?"keep":manualIdeaCast?"manual":"auto"} onChange={e=>{setIdeaCastMode(e.target.value as "keep"|"manual"|"auto");setSuggestion(null);}}>
   {plan&&<option value="keep">استخدم أبطال مشروعي الحالي</option>}
   <option value="manual">أنا أختار من المكتبة</option><option value="auto">خلّي المساعد يقترح</option>
  </select>
 </label>
 <label className="admin-field">عدد الشخصيات<select disabled={usingExistingCast} value={ideaCount} onChange={e=>{setField("castCount",Number(e.target.value));setSuggestion(null);}}>{[1,2,3,4].map(n=><option key={n}>{n}</option>)}</select></label>
 {usingExistingCast&&<p className="cartoon-wide">الأبطال الحاليون: {plan!.animation.cast.map(c=>c.name).join("، ")}</p>}
 {manualIdeaCast&&Array.from({length:ideaCount},(_,i)=><div className="cartoon-placement" key={i}>
  <AssetPicker kind="hero" label={`اختار الشخصية ${i+1}`} disabled={locked} onPick={a=>{
   if(Object.entries(ideaHeroes).some(([j,x])=>Number(j)!==i&&Number(j)<ideaCount&&x.id===a.id)){setError("الشخصية دي مختارة بالفعل. اختار شخصية مختلفة.");return;}
   setIdeaHeroes(x=>({...x,[i]:a}));setSuggestion(null);setError("");
  }}/>
  {ideaHeroes[i]&&<small>الشخصية المختارة: {ideaHeroes[i].name}</small>}
 </div>)}
 </fieldset>
 {manualIdeaCast&&!ideaSelectionReady&&<small>اختار كل الشخصيات من المكتبة، أو بدّل لطريقة الاقتراح التلقائي.</small>}
<div className="cartoon-actions"><button className="button" disabled={locked||!ideaSelectionReady} onClick={local}>اقترح خطة مجانية</button></div><details className="cartoon-advanced"><summary>تخطيط إبداعي اختياري باستخدام النموذج الحالي</summary><label className="admin-field">ملف تكليف (اختياري)<input type="file" accept=".pdf,.doc,.docx,.txt,.md,.csv,.xlsx,.pptx" onChange={e=>setIdeaFile(e.target.files?.[0]||null)}/></label><label><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/> أوافق على إرسال الفكرة أو الملف إلى OpenAI واستخدام رصيد API.</label><button className="button button-outline" disabled={locked||!ideaSelectionReady||!service.ideaPreview||!service.aiConfigured||!consent||(!ideaFile&&brief.product.length<2)} onClick={()=>void ai()}>ولّد الفكرة والمشاهد والحوار</button></details></details>}
 {suggestion&&(step===1||step===2)&&!libraryOpen&&<section className="admin-content-card cartoon-panel" aria-label="معاينة الخطة المقترحة">
  <h3>معاينة الخطة المقترحة</h3>
  <p><strong>{suggestion.plan.title}</strong> · {suggestion.plan.campaign.totalDurationSeconds} ثانية</p>
  <p>{suggestion.plan.concept}</p>
  <p>الأبطال: {suggestion.plan.animation.cast.map(c=>c.name+(c.artwork?"":" (يحتاج اختيار من المكتبة)")+" — "+(isStudioCairoVoice(c.voice.voiceId)?voiceNames[c.voice.voiceId]+" ("+voiceStatusText[voiceStatus(voiceRoster,c.voice.voiceId)]+")":"اختار صوت قاهري")).join("، ")}</p>
  <button type="button" className="button button-outline" disabled={locked} onClick={()=>setVoiceCheck(n=>n+1)}>تحقق من الأصوات مرة تانية</button>
  {suggestion.libraryIssue&&<small>مش كل عناصر المكتبة اتحمّلت. راجع العناصر قبل الإنتاج.</small>}
  <div className="cartoon-grid">{suggestion.plan.scenes.map((sc,i)=>{
   const sh=suggestion.plan.animation.shots.find(x=>x.sceneIndex===i),camera=sceneCamera(sc.camera);
   if(!sh)return null;
   return <article key={i} className="cartoon-placement">
    <h4>المشهد {i+1} · {sc.seconds} ثانية</h4>
    {sh.artwork&&<img src={assetUrl(sh.artwork.image)} alt="خلفية المشهد المقترحة" style={{width:"100%",maxHeight:112,objectFit:"contain"}}/>}
    <p>{sc.script}</p><p>{sc.visual}</p>
    <p><strong>التصوير:</strong> {cameraAngles[camera.angle]} · {cameraDistances[camera.distance]} · {sc.motion==="static"?"ثابت":sc.motion==="zoom-in"?"تقريب تدريجي":"ابتعاد تدريجي"}</p>
    <p><strong>الخلفية:</strong> {sh.artwork?(suggestion.names[sh.artwork.id]||"صورة مخصصة"):bg[sh.background]} · <strong>المؤثر:</strong> {sh.effect?(suggestion.names[sh.effect.id]||"مؤثر من المكتبة"):"بدون مؤثر خاص"}</p>
    <p><strong>الحركة:</strong> {sh.placements.map(p=>{const c=suggestion.plan.animation.cast.find(x=>x.id===p.characterId);return (c?.name||"بطل")+": "+(p.action==="walk"?"مشي":gestures[p.gesture]);}).join("، ")}</p>
    <ul>{sh.dialogue.map(line=><li key={line.id}><strong>{suggestion.plan.animation.cast.find(c=>c.id===line.speakerId)?.name}:</strong> {line.text}</li>)}</ul>
   </article>;
  })}</div>
  <p>الموسيقى: {suggestion.plan.animation.musicTrack?suggestion.names[suggestion.plan.animation.musicTrack.id]||"من المكتبة":"من غير موسيقى"}</p>
  <p>الأداء: {suggestion.plan.animation.performancePolicy?.mode==="global"?performanceNames[suggestion.plan.animation.performancePolicy.performance]:"طبيعي"}</p>
  <div className="cartoon-actions"><button type="button" className="button" disabled={locked} onClick={acceptSuggestion}>استخدم الخطة واملأ الحقول</button><button type="button" className="button button-outline" disabled={locked} onClick={()=>setSuggestion(null)}>رجوع للفكرة</button></div>
 </section>}
 </>;
 return <div className="cartoon-studio" dir="rtl">
 <section className="cartoon-hero"><div><small>ATSH AI / CONTENT STUDIO</small><h2>استوديو إنتاج الفيديو</h2><p>من الفكرة إلى فيديو أفقي أو رأسي. شخصيات، مشاهد، أصوات وإخراج على السيرفر.</p></div><div className="cartoon-status"><span className={layered.online?"cs-ready":"cs-wait"}>{layered.online?"● الاستوديو متصل":layered.configured?"● العامل غير متصل":"● إعداد السيرفر مطلوب"}</span><small>الأنيميشن على السيرفر: {layered.online?"متصل":layered.configured?"بانتظار العامل":"غير مهيأ"}</small></div></section>
 <nav className="cartoon-steps" aria-label="أقسام الاستوديو">
   <button type="button" aria-pressed={libraryOpen} className={libraryOpen?"active":""} disabled={photoUploading} onClick={openLibrary}>المكتبة</button>
   <button type="button" aria-pressed={!libraryOpen} className={!libraryOpen?"active":""} onClick={()=>setLibraryOpen(false)}>مشروع</button>
 </nav>
 {libraryMounted&&<div hidden={!libraryOpen}><StudioAssets/></div>}
 {!libraryOpen&&<nav className="cartoon-mode" aria-label="مساحة المشروع">
  <button type="button" aria-pressed={step===0} className={step===0?"active":""} disabled={photoUploading} onClick={()=>setStep(0)}>المشروعات المحفوظة</button>
  <button type="button" aria-pressed={step!==0&&!pictureAd} className={step!==0&&!pictureAd?"active":""} disabled={pictureAd&&(locked||photoUploading)} onClick={()=>{if(pictureAd){if(dirty&&!window.confirm("تسيب تعديلات إعلان الصور من غير حفظ؟"))return;setPlan(null);setDraft(null);setDirty(false);setIdeaTitle("");resetVideo();setNewForm(true);setStep(1);return;}setStep(draft?.status==="generating"?4:ideaTitle?2:1);if(!plan&&!ideaTitle)setNewForm(true);}}>إنشاء إعلان</button>
  <button type="button" aria-pressed={step!==0&&pictureAd} className={step!==0&&pictureAd?"active":""} disabled={photoUploading||(locked&&!pictureAd)} onClick={()=>{if(pictureAd&&plan){setStep(locked?4:step===6?6:5);return;}if(dirty&&!window.confirm("تسيب تعديلات إعلان الشخصيات من غير حفظ؟"))return;setPlan(emptyPhotoAd());setPhotoStyles({});setDraft(null);setDirty(false);setIdeaTitle("");setSuggestion(null);setMsg("");setError("");resetVideo();setStep(6);}}>إعلان بالصور</button>
 </nav>}
 {!libraryOpen&&step===0&&layered.cinemaPilot&&<StudioCinemaReview key={layered.cinemaPilot.id} pilot={layered.cinemaPilot}/>}
 {!libraryOpen&&step===0&&<section className="admin-content-card cartoon-panel">
  <h3>المشروعات المحفوظة</h3>
  {!items.some(i=>i.studioSaved!==false)&&<p>مفيش مشروعات محفوظة لسه.</p>}
  <div className="cartoon-projects">{items.filter(i=>i.studioSaved!==false).map(i=><article key={i.id}>
    <strong>{i.title}</strong><small>{i.status==="video_ready"?"جاهز":i.status==="generating"?"قيد الإنتاج":"مسودة"}</small>
    <div className="cartoon-actions">
     <button type="button" onClick={()=>{if(draft?.id===i.id){setStep(draft?.has_video||draft?.status==="generating"?4:pictureAd?5:1);return;}if(!dirty||window.confirm("فتح مشروع آخر دون حفظ التعديلات؟"))void load(i.id)}} disabled={busy||draft?.status==="generating"&&draft?.id!==i.id}>فتح المشروع</button>
     {service.studioWorkspace&&<button type="button" disabled={locked||i.status==="generating"} onClick={()=>void deleteProject(i)}>حذف المشروع</button>}
    </div></article>)}</div>
 </section>}
 {!libraryOpen&&(step===1||step===3)&&<section className="admin-content-card cartoon-panel">
  <h3>إنشاء إعلان</h3>
  <p>اختار الأبطال من المكتبة، واكتب السيناريو والحوار وحدد المشهد قبل الإنتاج.</p>
  <div className="cartoon-actions">
   {plan&&<button type="button" className="button button-outline" disabled={locked} onClick={()=>setNewForm(v=>!v)}>مشروع جديد</button>}
   {draft?.has_video&&<button type="button" className="button button-outline" onClick={()=>setStep(4)}>الرجوع للمعاينة</button>}
  </div>
  {(!plan||newForm)&&<form className="cartoon-actions" onSubmit={e=>{e.preventDefault();startProject();}}>
   <label className="admin-field">اسم الإعلان<input value={newTitle} maxLength={180} onChange={e=>setNewTitle(e.target.value)} required/></label>
   <button className="button" disabled={locked||newTitle.trim().length<2}>ابدأ الإعلان</button>
  </form>}
 </section>}
 {error&&<p className="error-message" role="alert">{error}</p>}{msg&&<p className="success-message" role="status">{msg}</p>}
 {step===1&&!libraryOpen&&!plan&&<details className="admin-content-card cartoon-panel"><summary>لقطة سريعة (اختياري)</summary><h3>لقطة من سيناريو جاهز</h3><p>اختار الشخصية واكتب الحوار وحدد المدة. المكان والحركة اختياريين، ومش محتاج تظبط التوقيت بإيدك.</p>
 <fieldset disabled={locked} className="cartoon-grid">
 <AssetPicker kind="hero" label="شخصية اللقطة" disabled={locked} onPick={a=>{setQuickAsset(a);setQuickMove("");}}/>{quickAsset&&<p role="status">الشخصية المختارة: {quickAsset.name}</p>}
 <label className="admin-field">مدة اللقطة<select value={quickSeconds} onChange={e=>setQuickSeconds(Number(e.target.value))}>{[3,4,5,6,7,8].map(n=><option key={n} value={n}>{n} ثواني</option>)}</select></label>
 <Select label="مقاس اللقطة" value={quickFormat} choices={frameFormats} onChange={setQuickFormat}/>
 <Select label="مكان اللقطة" value={quickLocation} choices={{...cinematicSetChoices,library:"مكان من مكتبة الاستوديو",plain:"خلفية بسيطة"}} onChange={setQuickLocation}/>
 {quickLocation!=="plain"&&quickLocation!=="library"&&<img loading="lazy" src={"/studio-library/"+cinematicSets[quickLocation].frames[quickFormat].file} alt={cinematicSets[quickLocation].name+" — "+frameFormats[quickFormat]} style={{height:120,width:"100%",objectFit:"contain",borderRadius:8}}/>}
 {quickLocation==="library"&&<div className="cartoon-wide"><AssetPicker kind="background" label="مكان من المكتبة" disabled={locked} onPick={setQuickBackdrop}/>{quickBackdrop&&<p role="status">المكان المختار: {quickBackdrop.name}</p>}</div>}
 {quickAsset?.payload.rig?.length?<Select label="حركة الشخصية" value={quickMove} choices={{"":"وقوف وحديث",left:"خطوة واحدة ناحية يسار الشاشة",right:"خطوة واحدة ناحية يمين الشاشة","slow-left":"خطوة بطيئة ناحية يسار الشاشة","slow-right":"خطوة بطيئة ناحية يمين الشاشة",startle:"فزع — حركة جسم سريعة",dread:"رعب — حركة جسم هادية"}} onChange={setQuickMove}/>:null}
 <label className="admin-field cartoon-wide">السيناريو<textarea rows={3} maxLength={255} value={quickScript} onChange={e=>setQuickScript(e.target.value)} placeholder="ممكن نبدأ مع بعض؟"/></label>
 {hasPerformance&&<><Select label="طريقة إلقاء الحوار" value={quickPerformance} choices={styleChoices} onChange={setQuickPerformance}/>
 {quickAsset&&<DeliveryPreview key={JSON.stringify([quickVoice,quickScript,quickPerformance])} voice={quickVoice} text={quickSpokenText(quickScript)} performance={quickPerformance} disabled={locked} timing={{seconds:quickSeconds,onExtend:setQuickSeconds}}/>}</>}
 </fieldset><button className="button button-outline" disabled={locked||!quickAsset||!quickScript.trim()||(quickLocation==="library"&&!quickBackdrop)} onClick={quick}>جهز اللقطة للمراجعة</button></details>}
 {!plan&&step===2&&!libraryOpen&&<section className="admin-content-card cartoon-panel">
  <h3>{ideaTitle}</h3>
  <p>ابدأ بمساعد إعداد الفكرة، وراجع الخطة قبل ما تتملّى في الإعلان.</p>
 </section>}
 {!plan&&ideaAssistant()}
 {!plan&&step===2&&!libraryOpen&&<div><button type="button" className="button button-outline" disabled={locked} onClick={startManualProject}>كمّل من غير المساعد</button></div>}
 {plan&&step>0&&!libraryOpen&&<><section className="cartoon-project-summary"><strong>{plan.title}</strong><span>{pictureAd?"تعليق صوتي":plan.animation.cast.length+" شخصيات"}</span><span>{plan.scenes.length} مشاهد</span><span>{plan.scenes.reduce((n,s)=>n+s.seconds,0)} ثانية</span>{dirty&&<small>تعديلات لم تُحفظ</small>}</section>
 {step===6&&pictureAd&&<StudioPhotoAdStart plan={plan} onOpen={(p,styles)=>{if(p!==plan){change(()=>p);setPhotoStyles(old=>({...old,...styles}));}setStep(5);}}/>}
 {step===5&&pictureAd&&<><StudioPhotoAd plan={plan} onChange={p=>change(()=>p)} roster={voiceRoster} disabled={locked} onError={setError} styles={photoStyles} setStyles={setPhotoStyles} onUpload={setPhotoUploading}/><div className="cartoon-actions">
  <button type="button" className="button button-outline" disabled={locked||photoUploading} onClick={()=>setStep(6)}>مساعد الفكرة أو إكمال يدوي</button>
  <button type="button" className="button button-outline" disabled={locked||photoUploading} onClick={()=>{if(dirty&&!window.confirm("تبدأ إعلان صور جديد من غير حفظ التعديلات؟"))return;setPlan(emptyPhotoAd());setPhotoStyles({});setDraft(null);setDirty(false);resetVideo();setStep(6);}}>إعلان صور جديد</button>
 </div></>}
 {step===7&&pictureAd&&<section className="admin-content-card cartoon-panel"><h3>راجع إعلان الصور قبل الإنتاج</h3><StudioPhotoAdReview plan={plan}/><button type="button" className="button button-outline" onClick={()=>setStep(5)}>ارجع للبطاقات</button></section>}
 {step===1&&<section className="admin-content-card cartoon-panel"><h3>شخصيات الإعلان</h3><p>اختار البطل من المكتبة، وبعدها اختار صوته واسمعه من غير رفع أي ملف. صور البطل والمؤثرات إعدادات منفصلة.</p><details className="cartoon-advanced" open>
 <summary>الأصوات القاهرية الستة</summary>
 <p>{voiceRoster===null?"حالة الاتصال بالأصوات لم تتأكد بعد.":cairoStudioVoices.filter(([id])=>voiceStatus(voiceRoster,id)==="available").length+" من 6 متاحين للتوليد. الصوت اللي قيد التجهيز مش هيتشغّل بدل صوت تاني."}</p>
 <div className="cartoon-actions">{cairoStudioVoices.map(([id,label])=><span key={id} style={{border:"1px solid #ccd7df",borderRadius:8,padding:"4px 8px"}}>
 {label} · {voiceStatusText[voiceStatus(voiceRoster,id)]}
 </span>)}</div>
 </details><fieldset disabled={locked} className="cartoon-cast">{plan.animation.cast.map(c=><article className="cartoon-character" key={c.id}><header>{c.artwork?<img alt={"صورة "+c.name} src={assetUrl(c.artwork.images.find(i=>i.pose==="stand")?.image||c.artwork.images[0].image)} style={{width:56,height:56,objectFit:"contain",borderRadius:8}}/>:plan.animation.renderer==="layers-v1"?<span style={{width:56,height:56,display:"grid",placeItems:"center",border:"1px dashed #98a5b1",borderRadius:8,fontSize:12}}>صورة</span>:<div className="cartoon-avatar" style={{background:c.shirt}}><div style={{background:c.skin,borderTopColor:c.hairColor}}>{c.glasses?"◉–◉":"•  •"}</div></div>}<label className="admin-field">الاسم<input maxLength={30} value={c.name} onChange={e=>changeCharacter(c.id,{name:e.target.value})}/></label><button type="button" className="button button-outline" disabled={plan.animation.cast.length===1} onClick={()=>removeCast(c.id)}>حذف</button></header>{(layered.nativeModels||c.nativeModel)&&<div className="cartoon-actions" aria-label="شخصيات ثلاثية الأبعاد">
   <button type="button" className="button button-outline" aria-pressed={c.nativeModel==="adam-v3"} disabled={!layered.nativeModels} onClick={()=>changeCharacter(c.id,{name:"آدم",artwork:undefined,nativeModel:"adam-v3",voice:{...c.voice,voiceId:"egyptian-male"}})}>اختار آدم 3D</button>
   <button type="button" className="button button-outline" aria-pressed={c.nativeModel==="karim-v3"} disabled={!layered.nativeModels} onClick={()=>changeCharacter(c.id,{name:"كريم",artwork:undefined,nativeModel:"karim-v3",voice:{...c.voice,voiceId:"egyptian-male-2"}})}>اختار كريم 3D</button>
   {layered.nativeWomen&&<button type="button" className="button button-outline" aria-pressed={c.nativeModel==="hanaa-v1"} onClick={()=>changeCharacter(c.id,{name:"ريم",artwork:undefined,nativeModel:"hanaa-v1",voice:{...c.voice,voiceId:"egyptian-female"}})}>اختار ريم 3D</button>}
   {layered.nativeWomen&&<button type="button" className="button button-outline" aria-pressed={c.nativeModel==="sherin-v1"} onClick={()=>changeCharacter(c.id,{name:"ندا",artwork:undefined,nativeModel:"sherin-v1",voice:{...c.voice,voiceId:"egyptian-female-2"}})}>اختار ندا 3D</button>}
   {layered.nativeKids&&<button type="button" className="button button-outline" aria-pressed={c.nativeModel==="omar-v1"} onClick={()=>changeCharacter(c.id,{name:"عمر",artwork:undefined,nativeModel:"omar-v1",voice:{...c.voice,voiceId:"egyptian-child-male"}})}>اختار عمر 3D</button>}
   {layered.nativeKids&&<button type="button" className="button button-outline" aria-pressed={c.nativeModel==="salma-v1"} onClick={()=>changeCharacter(c.id,{name:"سلمى",artwork:undefined,nativeModel:"salma-v1",voice:{...c.voice,voiceId:"egyptian-child-female"}})}>اختار سلمى 3D</button>}
  </div>}<AssetPicker kind="hero" label="اختر بطلًا دائمًا" disabled={locked} onUseNativeVoice={voiceId=>changeCharacter(c.id,{voice:{...c.voice,voiceId}})} onPick={a=>changeCharacter(c.id,{name:a.name.slice(0,30),nativeModel:undefined,artwork:libraryArtSnapshot({id:a.id,revision:a.revision,images:a.payload.images,rig:a.payload.rig,walkCycles:a.payload.walkCycles,outfits:renderableOutfits(a.payload.outfits)}),voice:{engine:"tiny-ar-msa",...(a.payload.voice||c.voice)}},defaultAssetEffect({...a,category:a.payload.category||a.category}))}/><section className="cartoon-placement" aria-label={"صوت "+c.name}>
 <strong>اختيار صوت البطل وسماعه</strong>
 <p>ده صوت مولّد من النص. مش محتاج تختار ملف من جهازك.</p>
<VoiceIdentity roster={voiceRoster} onRefresh={()=>setVoiceCheck(n=>n+1)} voice={{voiceId:c.voice.voiceId,pitch:c.voice.pitch,speed:c.voice.speed,intonation:c.voice.intonation}} onChange={voiceId=>changeCharacter(c.id,{voice:{...c.voice,voiceId}})}/>
 <details><summary>إعدادات سرعة الحوار</summary><Range label="السرعة" value={c.voice.speed} min={.8} max={1.2} step={.05} onChange={n=>changeCharacter(c.id,{voice:{...c.voice,speed:n}})}/>{(!c.voice.voiceId||c.voice.voiceId==="local-msa")&&<Range label="التنغيم" value={c.voice.intonation} min={.8} max={1.2} step={.05} onChange={n=>changeCharacter(c.id,{voice:{...c.voice,intonation:n}})}/>}</details>
 </section>
 <details className="cartoon-advanced"><summary>صور البطل والوضعيات · اختياري للمشروع</summary>
<ImageInput label={"رفع صورة مباشرة — "+c.name} disabled={locked} onFile={f=>uploadCharacter(c,f)}/><small>لتركيب البطل فوق الخلفية استخدم PNG أو WebP شفافًا. لا تُزال الخلفية تلقائيًا.</small>{c.artwork&&<div><strong>صور وضعيات البطل ({c.artwork.images.length}/13)</strong>{c.artwork.images.map(i=><div key={i.pose} style={{display:"flex",alignItems:"center",gap:8,margin:"8px 0"}}><img alt={artPoses[i.pose]} src={assetUrl(i.image)} style={{height:85,maxWidth:"45%",objectFit:"contain"}}/><span>{artPoses[i.pose]}</span>{i.pose!=="stand"&&<button type="button" onClick={()=>changeCharacter(c.id,{artwork:{...c.artwork!,images:c.artwork!.images.filter(v=>v.pose!==i.pose)}})}>إزالة الوضعية</button>}</div>)}{c.artwork.images.length<13&&<details><summary>إضافة صور للحركة والحديث</summary>{(Object.keys(artPoses) as ArtPose[]).filter(p=>!["stand","closed","open"].includes(p)&&!c.artwork!.images.some(i=>i.pose===p)).map(p=><ImageInput key={p} label={artPoses[p]} disabled={locked} onFile={f=>uploadCharacter(c,f,p)}/>)}</details>}<button type="button" onClick={()=>changeCharacter(c.id,{artwork:undefined})}>{plan.animation.renderer==="layers-v1"?"إزالة صور البطل":"استخدام الرسم الكرتوني بدل الصورة"}</button></div>}{!c.artwork&&plan.animation.renderer!=="layers-v1"&&<div className="cartoon-grid">{(["skin","shirt","hairColor"] as const).map((k,i)=><label className="admin-field" key={k}>{["البشرة","الملابس","الشعر"][i]}<input type="color" value={c[k]} onChange={e=>changeCharacter(c.id,{[k]:e.target.value})}/></label>)}<Select label="تصفيفة الشعر" value={c.hair} choices={hair} onChange={v=>changeCharacter(c.id,{hair:v})}/><label><input type="checkbox" checked={c.glasses} onChange={e=>changeCharacter(c.id,{glasses:e.target.checked})}/> نظارة</label><label><input type="checkbox" checked={c.beard} onChange={e=>changeCharacter(c.id,{beard:e.target.checked})}/> لحية</label></div>}</details></article>)}<button type="button" className="cartoon-add" disabled={plan.animation.cast.length>=4} onClick={addCast}>+ إضافة شخصية (ثم رفع صورتها)</button></fieldset></section>}
 {step===1&&<section className="admin-content-card cartoon-panel" aria-label="متطلبات الإعلان"><h3>متطلبات الإعلان</h3>
 <fieldset className="cartoon-grid" disabled={locked}>
  <label className="admin-field">اسم المشروع<input maxLength={180} value={plan.title} onChange={e=>change(p=>({...p,title:e.target.value}))}/></label>
  <Select label="مقاس الفيديو" value={asFormat(plan.campaign.format)} choices={frameFormats} onChange={changeFormat}/>
  <label className="admin-field">هدف الإعلان<input maxLength={240} value={plan.campaign.objective} onChange={e=>change(p=>({...p,campaign:{...p.campaign,objective:e.target.value}}))}/></label>
  <label className="admin-field">الجمهور المستهدف<input maxLength={240} value={plan.campaign.audience} onChange={e=>change(p=>({...p,campaign:{...p.campaign,audience:e.target.value}}))}/></label>
  <label className="admin-field">الرسالة الأساسية<input maxLength={240} value={plan.campaign.keyMessage} onChange={e=>change(p=>({...p,campaign:{...p.campaign,keyMessage:e.target.value}}))}/></label>
  <label className="admin-field">الدعوة للإجراء<input maxLength={28} value={plan.cta} onChange={e=>change(p=>({...p,cta:e.target.value}))}/></label>
 </fieldset></section>}
 {step===1&&ideaAssistant()}
 {(step===1||step===3)&&shot&&scene&&<section ref={screenplayRef} tabIndex={-1} style={{scrollMarginTop:96}} className="admin-content-card cartoon-panel"><h3>السيناريو والمشاهد والحوار</h3>
 <fieldset disabled={locked}><label className="admin-field cartoon-wide">السيناريو العام<textarea aria-label="السيناريو العام" rows={3} maxLength={2500} value={plan.concept} onChange={e=>change(p=>({...p,concept:e.target.value}))}/></label></fieldset>{editorial?<StudioEditorialBoard plan={plan} active={active} disabled={locked} onSelect={setActive} onMove={moveShot} onInsert={()=>insertCutaway()} onAdd={addScene} onInsertCinema={layered.cinemaKit?()=>insertCutaway(false):undefined}/>:<div className="cartoon-scene-tabs">{plan.scenes.map((s,i)=><button key={i} type="button" className={active===i?"active":""} onClick={()=>setActive(i)}>مشهد {i+1} · {s.seconds}ث</button>)}<button type="button" disabled={locked||plan.scenes.length>=4||remainingCutSeconds<3} onClick={addScene}>+ مشهد</button></div>}<fieldset disabled={locked}>
 <section className="cartoon-placement" aria-label="تصوير المشهد">
  <strong>تصوير المشهد {active+1}</strong>
  <div className="cartoon-grid">
   <Select label="زاوية الكاميرا" value={sceneCamera(scene.camera).angle} choices={cameraAngles} onChange={angle=>change(p=>({...p,scenes:p.scenes.map((s,i)=>i===active?{...s,camera:sceneCameraValue(sceneCamera(s.camera).distance,angle)}:s)}))}/>
   <Select label="مسافة التصوير" value={sceneCamera(scene.camera).distance} choices={cameraDistances} onChange={distance=>change(p=>({...p,scenes:p.scenes.map((s,i)=>i===active?{...s,camera:sceneCameraValue(distance,sceneCamera(s.camera).angle)}:s)}))}/>
   {(!shot.cinemaKit||scene.motion!=="static")&&<Select label="حركة الكاميرا" value={scene.motion} choices={{"zoom-in":"تقريب","zoom-out":"ابتعاد",static:"ثابتة"}} onChange={v=>change(p=>({...p,scenes:p.scenes.map((s,i)=>i===active?{...s,motion:v}:s)}))}/>}
  </div>
  {shot.cinemaKit?<small>اختار الزاوية والمسافة لكاميرا Blender الفعلية. الكاميرا ثابتة داخل اللقطة؛ تغيّر الزاوية مش زووم متحرك. التركيب النهائي بيظهر بعد الرندر.</small>:<small>الزاوية بتغيّر إطار تصوير المشهد ثنائي الأبعاد، من غير ما تولّد جوانب غير موجودة في الصور. النتيجة النهائية بتبان بعد الإنتاج.</small>}
 </section>
 {((editorial&&layered.cinemaKit)||shot.cinemaKit)&&<StudioCinemaKit key={active} value={shot.cinemaKit} available={layered.cinemaKit===true} conflict={cinemaKitConflicts(shot)||scene.motion!=="static"} disabled={locked} onChange={cinemaKit=>{
  if(locked)return;
  const previous=shot.cinemaKit;
  setPlan(current=>{
   if(!current||current.animation.shots[active]?.cinemaKit!==previous)return current;
   return {...current,animation:reconcileEffects({...current.animation,shots:current.animation.shots.map((x,i)=>i===active?{...x,cinemaKit}:x)})};
  });
  setDirty(true);setConsent(false);
 }}/>}
 <details className="cartoon-advanced"><summary>{shot.cinemaKit?"النصوص وضبط اللقطة":"ضبط الحركة وتوزيع الأبطال"}</summary>{!shot.cinemaKit&&<>{duetCandidates.length>0&&<DuetStepControls key={active} options={duetCandidates} visual={scene.visual} disabled={locked} onChange={visual=>change(p=>({...p,scenes:p.scenes.map((s,i)=>i===active?{...s,visual}:s)}))}/>}{shot.placements.length===2&&!duetCandidates.length&&<small>لخطوة جانبية بين شخصيتين: استخدم فيديو أفقي وكادر كامل، حط كل شخصية في طرف، واختار وقوف من غير إشارة. الشخصية المتحركة والمتكلم لازم يكونوا مجهزين بطبقات التحريك.</small>}<Select label="المواقع السينمائية الجاهزة" value={sceneSet} choices={cinematicSetChoices} onChange={setSceneSet}/><button type="button" className="button button-outline" disabled={locked} onClick={()=>void run(async()=>{const artwork=await cinematicSnapshot(sceneSet,asFormat(plan.campaign.format));changeShot({artwork});})}>استخدم الموقع حسب المقاس</button><ImageInput label="رفع خلفية المشهد مباشرة من جهازك" disabled={locked} onFile={uploadBackground}/>{shot.artwork&&<div><img alt="المشهد المخصص" src={assetUrl(shot.artwork.image)} style={{width:"100%",maxHeight:260,objectFit:"contain"}}/><Select label="طريقة تركيب المشهد" value={shot.artwork.mode} choices={{full:"مشهد مصور كامل + تعليق صوتي",background:"خلفية مع أبطال منفصلين"}} onChange={v=>changeShot({artwork:{...shot.artwork!,mode:v}})}/><Select label="ملء الكادر" value={shot.artwork.framing||"fit"} choices={{fit:"إظهار الصورة كاملة",fill:"ملء الإطار (قص الأطراف)"}} onChange={v=>changeShot({artwork:{...shot.artwork!,framing:v}})}/><button type="button" onClick={()=>changeShot({artwork:undefined})}>إزالة صورة المشهد</button></div>}<details open={Boolean(shot.props?.length)}><summary>أشياء داخل المشهد: سيارة أو باب أو أثاث (PNG شفاف)</summary><AssetPicker kind="prop" label="أضف شيئًا من المكتبة" disabled={locked||(shot.props?.length||0)>=2} onPick={a=>changeShot({props:[...(shot.props||[]),{id:a.id,revision:a.revision,image:(a.payload.images.find(i=>i.pose==="closed")||a.payload.images.find(i=>i.pose==="stand")||a.payload.images[0]).image,stateImage:a.payload.images.find(i=>i.pose==="open")?.image,motion:a.payload.category==="vehicle"?"drive":a.payload.category==="door"&&a.payload.images.some(i=>i.pose==="open")?"open":"static",motionStart:0,x:.5,y:.74,size:.45,foreground:false}]},{kind:"prop",assetId:a.id},defaultAssetEffect({...a,category:a.payload.category||a.category}))}/><ImageInput label="رفع سيارة أو عنصر مباشرة (صورة شفافة)" disabled={locked||(shot.props?.length||0)>=2} onFile={uploadProp}/>{shot.props?.map((p,j)=><article key={j} className="cartoon-placement"><img alt="عنصر المشهد" src={assetUrl(p.image)} style={{maxHeight:90,maxWidth:"100%"}}/><Range label="الموضع الأفقي" min={0} max={1} step={.02} value={p.x} onChange={v=>changeShot({props:shot.props!.map((v0,i)=>i===j?{...v0,x:v}:v0)})}/><Range label="الموضع العمودي" min={0} max={1} step={.02} value={p.y} onChange={v=>changeShot({props:shot.props!.map((v0,i)=>i===j?{...v0,y:v}:v0)})}/><Select label="حركة العنصر" value={p.motion||"static"} choices={{static:"ثابت",open:"فتح",close:"إغلاق",drive:"تحرك المركبة"}} onChange={v=>changeShot({props:shot.props!.map((q,i)=>i===j?{...q,motion:v}:q)})}/><Range label="بداية الحركة" min={0} max={scene.seconds} step={.1} value={p.motionStart||0} onChange={v=>changeShot({props:shot.props!.map((q,i)=>i===j?{...q,motionStart:v}:q)})}/><Range label="الحجم" min={.1} max={1} step={.05} value={p.size} onChange={v=>changeShot({props:shot.props!.map((v0,i)=>i===j?{...v0,size:v}:v0)})}/><label><input type="checkbox" checked={p.foreground} onChange={e=>changeShot({props:shot.props!.map((v0,i)=>i===j?{...v0,foreground:e.target.checked}:v0)})}/> أمام الأبطال</label><button type="button" onClick={()=>changeShot({props:shot.props!.filter((_,i)=>i!==j)})}>إزالة العنصر</button></article>)}</details></>}<details open={Boolean(shot.screenTexts?.length)}><summary>نصوص ومعلومات تظهر بتوقيت محدد</summary>{shot.screenTexts?.map((t,j)=><article key={j} className="cartoon-placement"><label className="admin-field">النص<input value={t.text} maxLength={90} onChange={e=>changeShot({screenTexts:shot.screenTexts!.map((q,i)=>i===j?{...q,text:e.target.value}:q)})}/></label><div className="cartoon-grid"><Range label="بداية الظهور" min={0} max={scene.seconds} step={.1} value={t.start} onChange={v=>changeShot({screenTexts:shot.screenTexts!.map((q,i)=>i===j?{...q,start:v}:q)})}/><Range label="نهاية الظهور" min={0} max={scene.seconds} step={.1} value={t.end} onChange={v=>changeShot({screenTexts:shot.screenTexts!.map((q,i)=>i===j?{...q,end:v}:q)})}/><Select label="موضع النص" value={t.position} choices={{top:"أعلى",middle:"المنتصف",bottom:"أسفل"}} onChange={v=>changeShot({screenTexts:shot.screenTexts!.map((q,i)=>i===j?{...q,position:v}:q)})}/></div><button type="button" onClick={()=>changeShot({screenTexts:shot.screenTexts!.filter((_,i)=>i!==j)})}>إزالة النص</button></article>)}<button type="button" disabled={(shot.screenTexts?.length||0)>=3} onClick={()=>changeShot({screenTexts:[...(shot.screenTexts||[]),{text:"",start:0,end:scene.seconds,position:"top"}]})}>+ نص على الشاشة</button></details><div className="cartoon-grid">{!shot.cinemaKit&&<Select label="الخلفية المحلية" value={shot.background} choices={bg} onChange={v=>changeShot({background:v})}/>} <label className="admin-field">النص الظاهر على الشاشة<input maxLength={42} value={scene.caption} onChange={e=>change(p=>({...p,scenes:p.scenes.map((s,i)=>i===active?{...s,caption:e.target.value}:s)}))}/></label></div>{!shot.cinemaKit&&<><div className={"cartoon-stage bg-"+shot.background} style={shot.artwork?{backgroundImage:"url("+assetUrl(shot.artwork.image)+")",backgroundSize:shot.artwork.framing==="fill"?"cover":"contain",backgroundPosition:"center",backgroundRepeat:"no-repeat"}:undefined}><small>معاينة تركيب الصور وتوزيع الشخصيات — لا تمثل التحريك النهائي</small>{shot.artwork?.mode!=="full"&&shot.placements.map(p=>{const c=plan.animation.cast.find(c=>c.id===p.characterId);return <div key={p.characterId} className={"cartoon-person "+p.position+" "+p.pose} style={c?.artwork?{background:"transparent",borderColor:"transparent",backgroundImage:"url("+assetUrl(c.artwork.images.find(i=>i.pose==="stand")?.image||c.artwork.images[0].image)+")",backgroundSize:"contain",backgroundRepeat:"no-repeat",backgroundPosition:"center bottom"}:{background:c?.shirt,borderColor:c?.skin}}><span>{c?.name}</span></div>})}</div>{shot.artwork?.mode==="full"?<><p>مشهد مصور كامل: لا تُرسم الشخصيات فوق الصورة؛ تُستخدم الهوية لتحديد الصوت فقط.</p>{editorial&&<div className="cartoon-actions">{plan.animation.cast.map(c=><label key={c.id}><input type="checkbox" checked={shot.placements.some(p=>p.characterId===c.id)} onChange={e=>showCharacter(c,e.target.checked)}/>{c.name} · صوت</label>)}</div>}</>:<><strong>الشخصيات في الكادر</strong><div className="cartoon-actions">{plan.animation.cast.map(c=><label key={c.id}><input type="checkbox" checked={shot.placements.some(p=>p.characterId===c.id)} onChange={e=>showCharacter(c,e.target.checked)}/>{c.name}</label>)}</div>{shot.placements.map(p=><div key={p.characterId} className="cartoon-placement"><strong>{plan.animation.cast.find(c=>c.id===p.characterId)?.name}</strong><div className="cartoon-grid"><Select label="المكان" value={p.position} choices={pos} onChange={v=>changePlacement(p.characterId,{position:v})}/>{plan.animation.renderer!=="layers-v1"&&<Select label="وضع الجسم" value={p.pose||"stand"} choices={poses} onChange={v=>changePlacement(p.characterId,{pose:v})}/>}<label className="admin-field">ملابس البطل<select value={p.outfitId||""} onChange={e=>changePlacement(p.characterId,{outfitId:e.target.value||undefined,walkDirection:undefined,action:"stand",pose:"stand",gesture:"idle"})}><option value="">الأساسية</option>{plan.animation.cast.find(c=>c.id===p.characterId)?.artwork?.outfits?.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></label>{plan.animation.cast.find(c=>c.id===p.characterId)?.artwork&&shot.artwork?.mode!=="full"&&<Select label="حركة الصور" value={p.walkDirection?"stand":p.action||"stand"} choices={imageActions(plan.animation.cast.find(c=>c.id===p.characterId),p.outfitId)} onChange={v=>changePlacement(p.characterId,{action:v,walkDirection:undefined})}/>}{plan.animation.renderer==="layers-v1"&&shot.artwork?.mode!=="full"&&!p.outfitId&&(p.walkDirection||!shot.dialogue.some(l=>l.speakerId===p.characterId))&&walkOptions(plan.animation.cast.find(c=>c.id===p.characterId)?.artwork).length>0&&<Select<string> label="مشي من المكتبة في المكان" value={p.walkDirection||""} choices={{"": "غير مستخدم",...Object.fromEntries(walkOptions(plan.animation.cast.find(c=>c.id===p.characterId)?.artwork).map(d=>[d,walkDirections[d]]))}} onChange={v=>void chooseSceneWalk(p.characterId,v as WalkDirection|"")}/>}{plan.animation.renderer==="layers-v1"&&(()=>{const model=plan.animation.cast.find(c=>c.id===p.characterId)?.nativeModel;if(!model)return null;
 const child=model==="omar-v1"||model==="salma-v1", adult=model==="adam-v3"||model==="karim-v3";
 const choices:Partial<Record<"stand"|"walk"|"sit",string>>=adult?{stand:"وقوف",walk:"مشي"}:child&&layered.nativeKidsMotion?{stand:"وقوف",walk:"مشي في المكان",sit:"قعدة على كرسي"}:{stand:"وقوف"};
 return <label className="admin-field">حركة المجسّم 3D<select value={p.action||p.pose||"stand"} onChange={e=>{const v=e.target.value;if((v==="stand"||v==="walk"||v==="sit")&&choices[v]&&(!child||v==="stand"||scene.seconds<=4))changePlacement(p.characterId,{action:v,pose:"stand",walkDirection:undefined,outfitId:undefined,gesture:"idle"});}}>{Object.entries(choices).map(([key,label])=><option key={key} value={key} disabled={child&&key!=="stand"&&scene.seconds>4}>{label}</option>)}</select>{child&&layered.nativeKidsMotion&&<small>مشي وقعدة عمر وسلمى من ٣ إلى ٤ ثواني للّقطة.{scene.seconds>4?" قصّر المدة عشان تختارهم.":""}</small>}</label>;
 })()}<Select label="التعبير" value={p.expression} choices={expressions} onChange={v=>changePlacement(p.characterId,{expression:v})}/><Select label="الأطراف" value={p.gesture} choices={imageGestures(plan.animation.cast.find(c=>c.id===p.characterId),p.outfitId)} onChange={v=>changePlacement(p.characterId,{gesture:v,...(v!=="idle"&&p.walkDirection?{action:"stand",walkDirection:undefined}:{} )})}/></div></div>)}</>}</>}<button type="button" className="button button-outline" disabled={plan.scenes.length===1} onClick={removeScene}>حذف المشهد</button></details><>
 <div className="cartoon-grid">
  <label className="admin-field">مدة المشهد (3–8 ثوانٍ)<input type="number" min={3} max={Math.max(3,Math.min(8,remainingCutSeconds+scene.seconds))} value={scene.seconds} onChange={e=>change(p=>({...p,scenes:p.scenes.map((s,i)=>i===active?{...s,seconds:Math.max(3,Math.min(8,remainingCutSeconds+scene.seconds,Math.round(Number(e.target.value))))}:s)}))}/></label>
  <AssetPicker kind="background" label="خلفية المشهد من المكتبة" disabled={locked||!!shot.cinemaKit} onPick={a=>changeShot({artwork:{id:a.id,revision:a.revision,image:a.payload.images[0].image,mode:"background",framing:"fill"}})}/>
  {shot.artwork&&<img src={assetUrl(shot.artwork.image)} alt="الخلفية المختارة للمشهد" style={{maxHeight:94,maxWidth:"100%",objectFit:"contain"}}/>}
 </div>

 <label className="admin-field">توجيه المشهد والحركة<textarea rows={2} maxLength={600} value={scene.visual} onChange={e=>change(p=>({...p,scenes:p.scenes.map((item,i)=>i===active?{...item,visual:e.target.value}:item)}))}/></label>
 {supportsPolicy&&hasPerformance&&<section className="cartoon-placement" aria-label="أداء الإعلان">
  <h4>أداء الإعلان</h4>
  <Select label="تطبيق الأداء" value={policy.mode} choices={{none:"بدون أداء إضافي",global:"أداء عام للإعلان",line:"أداء لكل جملة"}}
   onChange={mode=>changeA(a=>({...a,performancePolicy:mode==="global"?{mode,performance:"natural"}:{mode}}))}/>
  {policy.mode==="global"&&<Select label="الأداء العام" value={policy.performance} choices={styleChoices}
   onChange={performance=>changeA(a=>({...a,performancePolicy:{mode:"global",performance}}))}/>}
  <small>الإعداد يغيّر الإلقاء من غير ما يغيّر الكلمات أو هوية الصوت. الأصوات اللي بتدعم السرعة بس هيتغيّر إيقاعها، مش طبقتها.</small>
 </section>}
 <p>حدد المتكلم ونص الجملة وبداية الكلام بالثانية. المحرك يتحقق من المدة والتداخل عند توليد الصوت.</p>{editorial&&shot.dialogue.length===0&&<p>اللقطة من غير حوار. ممكن تسيبها رد فعل بأبطال أو تختار صورة أو عنصر أو نص للتفاصيل. الموسيقى والمؤثرات تفضل شغالة حسب اختيارك.</p>}{shot.dialogue.map((l,i)=>{const speaker=plan.animation.cast.find(c=>c.id===l.speakerId);
 const placement=shot.placements.find(p=>p.characterId===l.speakerId);
 const art=placement?.outfitId?speaker?.artwork?.outfits?.find(o=>o.id===placement.outfitId):speaker?.artwork;
 const supportsMouth=layered.mouthCues&&shot.artwork?.mode!=="full"&&Boolean(art?.rig)&&!["eat","enter","exit","think","tablet"].includes(placement?.action||"");
 return <div className="cartoon-placement" key={l.id}><strong>الجملة {i+1}</strong><div className="cartoon-grid"><label className="admin-field">المتكلم<select value={l.speakerId} onChange={e=>changeLine(l.id,{speakerId:e.target.value})}>{shot.placements.map(p=><option key={p.characterId} value={p.characterId}>{plan.animation.cast.find(c=>c.id===p.characterId)?.name}</option>)}</select></label><label className="admin-field">بداية الكلام / ثانية<input type="number" min={0} max={scene.seconds-.1} step={.1} value={l.start} onChange={e=>changeLine(l.id,{start:Number(e.target.value)})}/></label><label className="admin-field cartoon-wide">الحوار<textarea rows={2} maxLength={plan.animation.renderer==="layers-v1"?90:180} value={l.text} onChange={e=>changeLine(l.id,{text:e.target.value})}/></label><label className="admin-field cartoon-wide">تصحيح النطق (اختياري)<input maxLength={plan.animation.renderer==="layers-v1"?90:180} value={l.pronunciation} onChange={e=>changeLine(l.id,{pronunciation:e.target.value})}/></label>{hasPerformance&&<>{(!supportsPolicy||policy.mode==="line")&&<Select label={"أداء الجملة "+(i+1)} value={l.performance||"natural"} choices={styleChoices} onChange={v=>changeLine(l.id,{performance:v==="natural"?undefined:v})}/>}
 {speaker&&<DeliveryPreview key={JSON.stringify([speaker.voice,l.text,l.pronunciation,effectivePerformance(supportsPolicy?policy:undefined,l.performance)])} voice={speaker.voice} text={l.text} pronunciation={l.pronunciation} performance={effectivePerformance(supportsPolicy?policy:undefined,l.performance)} disabled={locked} mouth={supportsMouth?{limit:Math.max(0,Math.round((scene.seconds-l.start)*1000)),cues:l.mouthCues||[],onInsert:cue=>changeLine(l.id,{mouthCues:[...(l.mouthCues||[]),cue].sort((a,b)=>a.startMs-b.startMs)})}:undefined}/>}</>}
 {supportsMouth?<MouthCueEditor cues={l.mouthCues||[]} limit={Math.max(0,Math.round((scene.seconds-l.start)*1000))} onChange={mouthCues=>changeLine(l.id,{mouthCues:mouthCues.length?mouthCues:undefined})}/>:!!l.mouthCues?.length&&<button type="button" className="button button-outline" onClick={()=>changeLine(l.id,{mouthCues:undefined})}>إزالة ضبط الفم غير المدعوم حاليًا</button>}
 </div><button className="button button-outline" type="button" disabled={!editorial&&shot.dialogue.length<=1} onClick={()=>changeShot({dialogue:shot.dialogue.filter(x=>x.id!==l.id)})}>{editorial&&shot.dialogue.length===1?"احذف الجملة وخلي اللقطة من غير حوار":"حذف الجملة"}</button></div>})}<button type="button" className="cartoon-add" disabled={shot.dialogue.length>=4||!shot.placements.length||plan.animation.shots.reduce((n,s)=>n+s.dialogue.length,0)>=12} onClick={()=>changeShot({dialogue:[...shot.dialogue,{id:newId("l"),speakerId:shot.placements[0].characterId,text:"",pronunciation:"",start:shot.dialogue.length===0?.3:Math.min(scene.seconds-.1,Math.max(...shot.dialogue.map(l=>l.start))+2)}]})}>+ إضافة جملة</button><h4>مكساج الصوت والنصوص</h4>{plan.animation.renderer==="layers-v1"&&<><StudioSfx key={active} cast={plan.animation.cast} shot={shot} disabled={locked} onPick={effect=>changeShot({effect})}/><AssetPicker kind="music" category="music" label="موسيقى تصويرية من المكتبة" onPick={a=>{if(a.payload.audio)changeA(x=>({...x,music:true,musicTrack:{id:a.id,revision:a.revision,audio:a.payload.audio!}}))}}/>{plan.animation.musicTrack&&<button type="button" onClick={()=>changeA(x=>({...x,music:false,musicTrack:undefined}))}>إزالة الموسيقى المختارة</button>}<AssetPicker kind="music" category="effect" label="مؤثر أو صوت حيوان للمشهد" onPick={a=>{if(a.payload.audio)changeShot({effect:{id:a.id,revision:a.revision,audio:a.payload.audio}})}}/>{shot.effect&&<button type="button" onClick={()=>changeShot({effect:undefined})}>إزالة المؤثر</button>}</>}<div className="cartoon-grid"><label><input type="checkbox" checked={plan.animation.subtitles} onChange={e=>changeA(a=>({...a,subtitles:e.target.checked}))}/> إظهار ترجمة الحوار</label><label><input type="checkbox" checked={plan.animation.music} disabled={!plan.animation.musicTrack&&!plan.animation.music} onChange={e=>changeA(a=>({...a,music:e.target.checked}))}/> موسيقى من مكتبة السينما</label><Range label="مستوى الموسيقى" value={plan.animation.musicVolume} min={0} max={.3} step={.01} onChange={n=>changeA(a=>({...a,musicVolume:n}))}/><Range label="مستوى الحوار" value={plan.animation.speechVolume} min={.5} max={1.5} step={.05} onChange={n=>changeA(a=>({...a,speechVolume:n}))}/><Range label="شدة حركة الفم" value={plan.animation.mouthIntensity} min={.5} max={1.5} step={.05} onChange={n=>changeA(a=>({...a,mouthIntensity:n}))}/></div></>
 </fieldset></section>}
 {step===4&&<section className="admin-content-card cartoon-panel"><h3>معاينة الفيديو</h3><p>{pictureAd?"ينتج السيرفر الصور بالترتيب المختار مع التعليق الصوتي القاهري.":"ينتج السيرفر المشاهد والصوت والموسيقى في فيديو واحد. المشهد المصور الكامل يستخدم تعليقًا صوتيًا؛ الأبطال يتحركون وفق الأصول المجهزة."}</p>{errors.length>0&&<ul className="cartoon-errors">{errors.map((x,i)=><li key={i}>{x}</li>)}</ul>}{draft?.status==="generating"?<><p role="status">{{layered_queued:"بانتظار عامل السيرفر",layered_running:"تهيئة الإنتاج",layered_voices:"توليد الأصوات",layered_rendering:"إخراج المشاهد"}[draft.progress as "layered_queued"|"layered_running"|"layered_voices"|"layered_rendering"]||"جارٍ الإنتاج"}</p><button className="button button-outline" disabled={busy||draft.cancelRequested} onClick={()=>void run(async()=>{await req("/"+draft.id+"/cancel","POST",{});setDraft({...draft,cancelRequested:true});setMsg("تم طلب الإلغاء.");})}>{draft.cancelRequested?"جارٍ الإلغاء":"إلغاء الإنتاج"}</button></>:<>{!video&&<p>{dirty?"دي إعدادات المشروع الحالية، والفيديو الجديد لسه ما اتعملش.":"الفيديو يظهر هنا بعد ما المحرك يخلّص."}</p>}{!pictureAd&&plan.scenes.length===1&&plan.animation.shots[0]?.artwork&&<figure style={{margin:"0 0 12px"}}>
  <img src={assetUrl(plan.animation.shots[0].artwork.image)} alt="خلفية اللقطة المختارة" style={{width:"auto",maxWidth:"100%",height:132,objectFit:"contain",borderRadius:8}}/>
  <figcaption>خلفية اللقطة قبل تركيب وتحريك الشخصية</figcaption>
 </figure>}<div className="cartoon-actions"><button type="button" className="button button-outline" onClick={()=>{setLibraryOpen(false);setStep(pictureAd?5:1)}}>تعديل الإعلان</button>{!pictureAd&&video&&previewPlan?.scenes.map((_,i)=><button key={i} type="button" className="button button-outline" onClick={()=>{setActive(i);setLibraryOpen(false);setStep(3);setScrollToScreenplay(true);}}>تعديل اللقطة {i+1}</button>)}</div></>}{video&&<div className="cartoon-result">{(dirty||!draft?.has_video||locked)&&<p>دي آخر نسخة متولّدة، قبل التعديلات الحالية.</p>}<video ref={videoPlayer} controls playsInline src={video}/>{videoFile.current&&<StudioPacingReview key={video} file={videoFile.current} player={videoPlayer} hasBackingTrack={Boolean(previewPlan?.animation.music||previewPlan?.animation.musicTrack||previewPlan?.animation.shots.some(shot=>shot.effect))}/>}<a className="button" href={video} download={(plan.title.trim().replace(/[<>:"/\\|?*\u0000-\u001f]/g,"-").slice(0,100)||"ATSH-cartoon")+".mp4"}>تنزيل الفيديو MP4</a>
 {service.studioWorkspace&&draft?.has_video&&!dirty&&<section className="cartoon-panel">
  <strong>نقل نسخة من الإعلان</strong>
  <div className="cartoon-actions"><button type="button" className="button button-outline" disabled={locked} onClick={queuePlatform}>إلى فيديوهات المنصة</button>
  <button type="button" className="button button-outline" disabled={locked} onClick={pickCustomer}>إلى مشروع عميل</button></div>
  {clientProjects&&<div className="cartoon-grid">
   <label className="admin-field">مشروع العميل<select value={customerProject} onChange={e=>setCustomerProject(e.target.value)} disabled={locked}>
    <option value="">اختار مشروعًا</option>{clientProjects.map(p=><option key={p.id} value={p.id}>{[p.customer_name,p.customer_email,p.template_id].filter(Boolean).join(" · ")}</option>)}
   </select></label><button type="button" className="button button-outline" disabled={locked||!customerProject} onClick={saveForCustomer}>احفظ نسخة خاصة للعميل</button>
  </div>}
 </section>}
 {service.studioWorkspace&&draft?.has_video&&!dirty&&<button type="button" className="button" disabled={locked||draft.studioSaved===true} onClick={()=>void preserveVideo()}>{draft.studioSaved===true?"الفيديو محفوظ":"حفظ الإعلان"}</button>}
 </div>}</section>}
 {(step===1||step===3||step===5||step===7)&&<section className="admin-content-card cartoon-panel">
  {pictureAd&&!layered.pictureAds&&<small>عامل إخراج إعلانات الصور مش متاح حاليًا. تقدر تجهّز وتحفظ المسودة.</small>}
  {[...errors,...productionErrors].length>0&&<ul className="cartoon-errors">{[...errors,...productionErrors].map((x,i)=><li key={i}>{x}</li>)}</ul>}
  {draft?.has_video&&<small>الإنتاج بيطلع معاينة مؤقتة. النسخة المحفوظة مش هتتغير إلا لما تضغط «حفظ الإعلان».</small>}
  {!service.studioWorkspace&&<small>المعاينة المؤقتة لسه بتتجهز على السيرفر؛ حدّث الصفحة بعد النشر.</small>}
  <div className="cartoon-actions">
   {!draft?.studioTargetId&&<button type="button" className="button button-outline" disabled={locked||(pictureAd&&photoUploading)||errors.length>0||!dirty} onClick={()=>void run(async()=>{await save("draft");setMsg("تم حفظ المشروع بطلبك.");})}>حفظ مسودة</button>}
   <button type="button" className="button" disabled={locked||photoUploading||errors.length>0||(!(pictureAd&&step===5)&&(!service.studioWorkspace||!layered.online||(pictureAd&&!layered.pictureAds)||productionErrors.length>0))} onClick={()=>pictureAd&&step===5?setStep(7):void produce(!pictureAd&&changedShot>=0)}>{pictureAd&&step===5?"التالي":!pictureAd&&changedShot>=0?"أعد إخراج اللقطة "+(changedShot+1):video||draft?.has_video||draft?.status==="video_ready"?"إعادة الإنتاج":"إنتاج"}</button>
   {(video||draft?.has_video)&&<button type="button" className="button button-outline" onClick={()=>setStep(4)}>فتح المعاينة</button>}
  </div>
 </section>}</>}

 </div>
}

