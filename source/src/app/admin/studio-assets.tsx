"use client";
import {useEffect,useState} from "react";
import type {ArtImage,ArtPose,Voice,VoiceId,Outfit,RigPart,RigLayer} from "./cartoon-plan";
import {angles,parseReferencePack,parseRigPack,type ViewAngle,type AngleImage,type Accessory} from "./studio-reference-pack";
import {characterAssetCoverage} from "./studio-asset-coverage";
import {NativeWardrobe} from "./studio-native-wardrobe";
import {StudioNativeLocations} from "./studio-native-locations";
import VoiceIdentity from "./studio-voices";
import {starterArtwork,locations,type LocationType} from "./studio-starter";
import {nourMotionBoards} from "./studio-motion-boards";
import {WalkLibrary,HandLibrary,type WalkCycles,type HandCycles} from "./studio-walk-library";
export type AssetKind="hero"|"background"|"prop"|"music";
type CharacterTab="angles"|"wardrobe"|"poses"|"motions"|"walking"|"hands"|"accessories"|"voice";
const characterTabs:Record<CharacterTab,string>={angles:"الزوايا",wardrobe:"الملابس",poses:"الأوضاع",motions:"الحركات",walking:"المشي",hands:"حركة الإيدين",accessories:"الإكسسوارات",voice:"الصوت"};
const movementPoses:ReadonlySet<ArtPose>=new Set(["walk-a","walk-b","talk-open","enter","exit","eat","wave","point","explain"]);
export type AssetData={kind:AssetKind;name:string;images:ArtImage[];voice?:Omit<Voice,"engine">;category?:string;locationType?:LocationType;audio?:string;rig?:RigLayer[];outfits?:(Outfit&{referenceAngles?:AngleImage[]})[];referenceAngles?:AngleImage[];accessories?:Accessory[];walkCycles?:WalkCycles;handCycles?:HandCycles};
export function renderableOutfits(outfits:AssetData["outfits"]):Outfit[]|undefined {
 return outfits?.filter(o=>o.images.length>0).map(({id,name,images,rig})=>({id,name,images,...(rig?{rig}:{})}));
}
export type AssetEntry={id:string;name:string;kind:AssetKind;revision:number;archived:boolean;renderReady?:boolean;category?:string;locationType?:LocationType;payload?:AssetData};
const base="/api/admin/content-studio/assets";
export const assetUrl=(image:string)=>"data:image/webp;base64,"+image;
export async function libraryRequest<T>(path="",method="GET",data?:unknown):Promise<T>{
 const r=await fetch(base+path,{method,credentials:"include",cache:"no-store",headers:data?{"Content-Type":path.endsWith("/archive")?"application/json":"application/vnd.atsh-content-studio+json"}:undefined,body:data?JSON.stringify(data):undefined});const result=await r.json().catch(()=>({}));if(!r.ok)throw Error(result.error||"تعذر تنفيذ العملية في المكتبة.");return result;
}
const poses:Record<ArtPose,string>={stand:"واقفة / أساسية","walk-a":"خطوة أولى","walk-b":"خطوة ثانية","talk-open":"نفس الوقفة والفم مفتوح",sit:"جلوس",enter:"دخول / ركوب",exit:"خروج / نزول",eat:"أكل",wave:"تلويح",point:"إشارة",explain:"شرح",think:"تفكير",tablet:"حمل تابلت",closed:"مغلق",open:"مفتوح"};
const kinds:Record<AssetKind,string>={hero:"الأبطال",background:"الخلفيات والمشاهد",prop:"الأشياء والسيارات",music:"الموسيقى والمؤثرات"};
const initial=(kind:AssetKind):AssetData=>({kind,name:"",images:[],...(kind==="hero"?{voice:{pitch:0,speed:1,intonation:1}}:{})});
export async function encodeArt(file:File){if(!["image/png","image/jpeg","image/webp"].includes(file.type)||file.size>15*1024*1024)throw Error("اختر صورة PNG أو JPG أو WebP حتى 15 ميجابايت.");
 const bmp=await createImageBitmap(file);try{if(bmp.width*bmp.height>30000000)throw Error("أبعاد الصورة أكبر من الحد.");for(const max of [1920,1440,1080,768,512,384]){const f=Math.min(1,max/Math.max(bmp.width,bmp.height),Math.sqrt(2073600/(bmp.width*bmp.height)));const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(bmp.width*f));canvas.height=Math.max(1,Math.round(bmp.height*f));canvas.getContext("2d")!.drawImage(bmp,0,0,canvas.width,canvas.height);for(const quality of [.9,.8,.65,.5]){const url=canvas.toDataURL("image/webp",quality);if(url.startsWith("data:image/webp;base64,")&&url.length-23<=245760)return url.split(",")[1];}}throw Error("تعذر ضغط الصورة؛ جرّب صورة أصغر.");}finally{bmp.close()}}
export function AssetPicker({kind,onPick,label,disabled,category,onUseNativeVoice}:{kind:AssetKind;category?:string;onPick:(a:AssetEntry&{payload:AssetData})=>void;label:string;disabled?:boolean;onUseNativeVoice?:(id:VoiceId)=>void}){
 const [entries,setEntries]=useState<AssetEntry[]>([]),[error,setError]=useState(""),[busy,setBusy]=useState(false),[location,setLocation]=useState<LocationType|"">("");
 async function refresh(){try{const r=await libraryRequest<{assets:AssetEntry[]}>();setEntries(r.assets.filter(x=>x.kind===kind&&!x.archived&&x.renderReady!==false&&(!category||(x.category||(x.kind==="hero"?"human":x.kind==="prop"?"object":x.kind==="music"?"music":"background"))===category)));}catch(e){setError(String(e))}}
 useEffect(()=>{void refresh()},[kind,category]);
 return <div className="admin-field"><>{kind==="background"&&<label>نوع المكان<select value={location} onChange={e=>setLocation(e.target.value as LocationType|"")}><option value="">كل المواقع</option>{Object.entries(locations).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>}</><label>{label}<select disabled={disabled||busy} value="" onFocus={()=>void refresh()} onChange={async e=>{if(!e.target.value)return;setBusy(true);try{const r=await libraryRequest<{asset:AssetEntry&{payload:AssetData}}>("/"+e.target.value);if(r.asset.archived)throw Error("أصل مؤرشف");if(kind==="hero"&&!r.asset.payload.images.length)throw Error("الشخصية مرجع فقط؛ أضف وضعية قبل استخدامها.");onPick(r.asset);setError("")}catch(e){setError(String(e))}finally{setBusy(false)}}}><option value="">اختر من المكتبة</option>{entries.filter(a=>!location||kind!=="background"||a.locationType===location).map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>{error&&<small role="alert">{error}</small>}{kind==="hero"&&<NativeWardrobe compact onUseVoice={onUseNativeVoice} voiceDisabled={disabled||busy}/>}</div>
}
const categories=[["human","الشخصيات المحفوظة","hero"],["animal","الحيوانات","hero"],["background","المواقع والخلفيات","background"],["vehicle","المركبات","prop"],["door","الأبواب","prop"],["object","العناصر والأثاث","prop"],["music","الموسيقى التصويرية","music"],["effect","المؤثرات وأصوات الحيوانات","music"]] as const;
const partLabels:Record<RigPart,string>={torso:"الجذع",head:"الرأس","left-arm":"الذراع الأيسر","right-arm":"الذراع الأيمن","left-leg":"الساق اليسرى","right-leg":"الساق اليمنى","mouth-open":"الفم المفتوح","eyes-closed":"العينان مغلقتان"};
function RigEditor({layers,onChange}:{layers:RigLayer[];onChange:(r:RigLayer[]|undefined)=>void}){return <details><summary>طبقات التحريك الاحترافية (اختياري)</summary><p>كل الطبقات PNG شفافة بنفس الكادر والأبعاد، مع محور دوران بين 0 و1. الجسم والرأس والأطراف والفم إلزامية عند استعمال الهيكل.</p>{Object.entries(partLabels).map(([part,label])=>{const l=layers.find(p=>p.part===part);return <div key={part} className="admin-field"><label>{label}<input type="file" accept="image/png,image/webp" onChange={async e=>{const file=e.target.files?.[0];if(!file)return;try{const image=await encodeArt(file);onChange([...layers.filter(x=>x.part!==part),{part:part as RigPart,image,pivotX:l?.pivotX??.5,pivotY:l?.pivotY??.5}])}catch(err){window.alert(String(err))}}}/></label>{l&&<><img src={assetUrl(l.image)} alt={label} style={{maxHeight:100}}/>{(["pivotX","pivotY"] as const).map(k=><label key={k}>{k==="pivotX"?"محور أفقي":"محور عمودي"}<input type="number" min={0} max={1} step={.01} value={l[k]} onChange={e=>onChange(layers.map(x=>x.part===part?{...x,[k]:Number(e.target.value)}:x))}/></label>)}<button type="button" onClick={()=>onChange(layers.filter(x=>x.part!==part))}>إزالة الطبقة</button></>}</div>})}<button type="button" onClick={()=>onChange(undefined)}>إلغاء الهيكل الحركي</button></details>}
function AngleEditor({items,onChange,onError}:{
 items:AngleImage[];onChange:(value:AngleImage[])=>void;onError:(msg:string)=>void;
}){
 return <div className="cartoon-projects" style={{gridColumn:"1 / -1"}} aria-label="مراجع الزوايا">
 {Object.entries(angles).map(([key,label])=>{
  const angle=key as ViewAngle,item=items.find(v=>v.angle===angle);
  return <article key={key}><strong>{label}</strong>{item&&<>
   <img src={assetUrl(item.image)} alt={label} style={{width:"100%",maxHeight:180,objectFit:"contain"}}/>
   <button type="button" onClick={()=>onChange(items.filter(v=>v.angle!==angle))}>إزالة</button>
  </>}
  <label className="admin-field">{item?"استبدل":"أضف"} صورة {label}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={async e=>{
   const file=e.target.files?.[0];e.target.value="";if(!file)return;
   try{const image=await encodeArt(file);onChange([...items.filter(v=>v.angle!==angle),{angle,image}]);}
   catch(err){onError(err instanceof Error?err.message:String(err));}
  }}/></label></article>;
 })}
 </div>;
}
function AccessoryEditor({items,onChange,onError}:{
 items:Accessory[];onChange:(value:Accessory[])=>void;onError:(msg:string)=>void;
}){
 const [name,setName]=useState("");
 return <div className="cartoon-grid">
 <p>صور مستقلة للقطع الاختيارية، مثل نظارة النظر ونظارة الشمس والسماعة الطبية. تُحفظ مع الشخصية، ولا تضاف تلقائيًا في الفيديو.</p>
 {items.map(item=><article key={item.id}><strong>{item.name}</strong><img src={assetUrl(item.image)} alt={item.name} style={{width:"100%",maxHeight:160,objectFit:"contain"}}/><button type="button" onClick={()=>onChange(items.filter(v=>v.id!==item.id))}>إزالة</button></article>)}
 <label className="admin-field">اسم الإكسسوار<input maxLength={40} value={name} onChange={e=>setName(e.target.value)} placeholder="مثال: نظارة نظر"/></label>
 <label className="admin-field">صورة الإكسسوار<input type="file" accept="image/png,image/jpeg,image/webp" disabled={!name.trim()||items.length>=12} onChange={async e=>{
  const file=e.target.files?.[0];e.target.value="";if(!file||!name.trim()||items.length>=12)return;
  try{const image=await encodeArt(file);onChange([...items,{id:crypto.randomUUID(),name:name.trim(),image}]);setName("");}
  catch(err){onError(err instanceof Error?err.message:String(err));}
 }}/></label></div>;
}
async function seedImages(files:readonly {pose:ArtPose;file:string}[]):Promise<ArtImage[]>{
 const images:ArtImage[]=[];
 for(const {pose,file} of files){
  const r=await fetch("/studio-library/"+file,{cache:"force-cache"});
  if(!r.ok)throw Error("تعذر تحميل صورة المكتبة: "+file);
  const bytes=new Uint8Array(await r.arrayBuffer());
  if(bytes.length>184320||bytes.length<30||String.fromCharCode(...bytes.slice(0,4))!=="RIFF"||String.fromCharCode(...bytes.slice(8,12))!=="WEBP")throw Error("ملف صورة غير صالح: "+file);
  let raw="";for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));
  images.push({pose,image:btoa(raw)});
 }
 return images;
}
async function installStarter(asset:ReturnType<typeof starterArtwork>[number]){
 const {files,outfits:clothes,voiceId,...meta}=asset;
 const images=await seedImages(files);
 const outfits=clothes?await Promise.all(clothes.map(async o=>({id:crypto.randomUUID(),name:o.name,images:await seedImages(o.files)}))):undefined;
 await libraryRequest("","POST",{...meta,images,...(asset.kind==="hero"?{voice:{...(voiceId?{voiceId}:{}),pitch:0,speed:1,intonation:1},...(outfits?{outfits}:{})}:{})});
}
export default function StudioAssets(){
 const [kind,setKind]=useState<AssetKind>("hero"),[list,setList]=useState<AssetEntry[]>([]),[data,setData]=useState<AssetData>(initial("hero")),[id,setId]=useState(""),[busy,setBusy]=useState(false),[status,setStatus]=useState(""),[error,setError]=useState(""),[showArchive,setShowArchive]=useState(false);
 const [category,setCategory]=useState("human"),[outfit,setOutfit]=useState(""),[view,setView]=useState<"assets"|"clothes"|"voices"|"native"|"studio-locations">("assets"),[locationFilter,setLocationFilter]=useState<LocationType|"">(""),[voice,setVoice]=useState<Omit<Voice,"engine">>({voiceId:"egyptian-male",pitch:0,speed:1,intonation:1});
 const [editorOpen,setEditorOpen]=useState(false),[motionFrames,setMotionFrames]=useState(false);
 const [characterTab,setCharacterTab]=useState<CharacterTab>("angles");
 const coverage=kind==="hero"?characterAssetCoverage(data):null;
 const chosen=data.outfits?.find(o=>o.id===outfit), art=chosen||data;
 const showPoseEditor=kind!=="hero"||characterTab==="poses"||characterTab==="motions";
 const allowedPoses=(Object.keys(poses) as ArtPose[]).filter(p=>kind==="hero"?!["closed","open"].includes(p)&&(movementPoses.has(p)===(characterTab==="motions")):kind==="prop"?["stand","closed","open"].includes(p):p==="stand");
 const setArt=(patch:Partial<Pick<AssetData,"images"|"rig"|"referenceAngles">>)=>setData(v=>outfit?{...v,outfits:v.outfits?.map(o=>o.id===outfit?{...o,...patch}:o)}:{...v,...patch});
 const reload=async()=>{const result=await libraryRequest<{assets:AssetEntry[];capabilities?:{motionFrames?:boolean}}>();setList(result.assets);setMotionFrames(result.capabilities?.motionFrames===true);};
 const run=async(work:()=>Promise<void>)=>{setBusy(true);setError("");setStatus("");try{await work()}catch(e){setError(e instanceof Error?e.message:String(e))}finally{setBusy(false)}};
 useEffect(()=>{void run(reload)},[]);
 const reset=(k:AssetKind,cat=category)=>{setKind(k);setCategory(cat);setOutfit("");setCharacterTab("angles");setId("");setData({...initial(k),category:cat,...(k==="background"?{locationType:locationFilter||"other"}:{})})};
 return <section className="admin-content-card cartoon-panel" dir="rtl"><h3>المكتبة</h3><p>أصول دائمة قابلة لإعادة الاستخدام. استخدم صور PNG بخلفية شفافة للأبطال، وصورة كاملة للخلفيات. كل مشروع يحتفظ بنسخة مستقلة من الأصول التي اخترتها.</p>
 <nav className="cartoon-mode" aria-label="فئات المكتبة" style={{flexWrap:"wrap"}}>{categories.map(([cat,t,k])=><button key={cat} type="button" aria-pressed={view==="assets"&&category===cat} className={view==="assets"&&category===cat?"active":""} disabled={busy} onClick={()=>{setView("assets");setEditorOpen(false);reset(k,cat)}}>{t}</button>)}<button type="button" className={view==="clothes"?"active":""} disabled={busy} onClick={()=>{setView("clothes");setEditorOpen(false);reset("hero","human");setCharacterTab("wardrobe")}}>الملابس</button><button type="button" className={view==="voices"?"active":""} disabled={busy} onClick={()=>setView("voices")}>الأصوات واللهجات</button><button type="button" className={view==="native"?"active":""} aria-pressed={view==="native"} onClick={()=>setView("native")}>شخصيات Blender الأصلية</button><button type="button" className={view==="studio-locations"?"active":""} aria-pressed={view==="studio-locations"} onClick={()=>setView("studio-locations")}>مكتبة الإخراج السينمائي</button></nav>
 {view==="studio-locations"?<StudioNativeLocations/>:view==="native"?<NativeWardrobe/>:view==="voices"?<div className="cartoon-panel"><h4>مكتبة الأصوات</h4><p>الأصوات المصرية الحالية تجريبية مؤقتًا، وستُستبدل بمراجع أصلية عند توفرها. يظهر الصوت متاحًا فقط عند اتصال المحرك.</p><VoiceIdentity voice={voice} onChange={voiceId=>setVoice(v=>({...v,voiceId}))}/></div>:<>
 <div className="cartoon-actions">{view==="assets"&&<button type="button" className="button" disabled={busy} onClick={()=>{reset(kind);setEditorOpen(true);if(kind==="hero")setCharacterTab("poses");}}>
 {kind==="hero"?(category==="animal"?"إضافة شخصية حيوان":"إضافة شخصية"):kind==="background"?"إضافة خلفية":kind==="music"?"إضافة صوت":"إضافة عنصر"}
 </button>}<button type="button" className="button button-outline" disabled={busy} onClick={()=>void run(async()=>{const existing=(await libraryRequest<{assets:AssetEntry[]}>()).assets;const keys=new Set(existing.map(a=>a.kind+":"+a.name));let n=0;const starters=starterArtwork();for(const asset of starters){if(keys.has(asset.kind+":"+asset.name))continue;setStatus("تجهيز "+asset.name+" ("+(n+1)+")");await installStarter(asset);keys.add(asset.kind+":"+asset.name);n++;}await reload();setStatus(n?("تمت إضافة "+n+" أصلًا من مكتبة ATSH AI السينمائية."):"المكتبة الاحترافية موجودة بالفعل.")})}>تجهيز المكتبة السينمائية</button><button type="button" className="button button-outline" onClick={()=>setShowArchive(v=>!v)}>{showArchive?"إخفاء المؤرشف":"عرض المؤرشف"}</button></div>
 {view==="assets"&&<details open={!list.some(a=>a.kind===kind&&a.category===category)}><summary>معاينة الأصول السينمائية الجاهزة</summary><div className="cartoon-projects">{starterArtwork().filter(a=>a.kind===kind&&a.category===category&&(!locationFilter||kind!=="background"||a.locationType===locationFilter)).map(a=><article key={a.name}><img loading="lazy" src={"/studio-library/"+a.files[0].file} alt={a.name} style={{width:"100%",height:140,objectFit:"contain",background:"#e7edef",borderRadius:8}}/><strong>{a.name}</strong>{a.kind==="hero"&&<small>{a.files.length} وضعيات · {(a.outfits?.length||0)+1} مجموعة ملابس</small>}
 <button type="button" className="button button-outline button-small" disabled={busy||list.some(item=>item.kind===a.kind&&item.name===a.name)}
 onClick={()=>void run(async()=>{
  const {assets}=await libraryRequest<{assets:AssetEntry[]}>();
  if(assets.some(item=>item.kind===a.kind&&item.name===a.name)){await reload();setStatus("الأصل موجود بالفعل: "+a.name);return;}
  await installStarter(a);await reload();setStatus("تمت إضافة "+a.name+" إلى المكتبة.");
 })}>{list.some(item=>item.kind===a.kind&&item.name===a.name)?"موجود في المكتبة":"أضف للمكتبة"}</button>
 </article>)}</div><small>أضف كل أصل لوحده، أو جهّز المكتبة كلها مرة واحدة. الأصول الموجودة مش هتتبدل.</small></details>}
 {view==="assets"&&kind==="hero"&&category==="human"&&<details><summary>نور: قوالب تجهيز الحركة</summary>
 <p>مراجع الجسم والإيد لتجهيز اللقطة وربطها بالأداء. ما بتغيرش الشخصية المحفوظة أو صوتها.</p>
 <div className="cartoon-projects">{nourMotionBoards.map(board=><article key={board.id}>
 <h4>{board.title}</h4><small>{board.active?"حركة متاحة للشخصيات المجهزة":"مرجع وضعيات فقط"}</small>
 <a href={"/studio-library/"+board.file} target="_blank" rel="noreferrer"><img loading="lazy" src={"/studio-library/"+board.file} alt={"افتح بالحجم الكامل: "+board.title} style={{width:"100%",height:150,objectFit:"contain",background:"#172132",borderRadius:8}}/></a>
 <p>{board.note}</p></article>)}</div></details>}
 {view==="clothes"&&<p>اختر بطلًا محفوظًا ثم أضف مجموعة ملابس متوافقة مع وضعياته. الملابس ترتبط بالبطل وتُحفظ معه.</p>}
 {kind==="background"&&<label className="admin-field">نوع المكان<select value={locationFilter} onChange={e=>setLocationFilter(e.target.value as LocationType|"")}><option value="">كل المواقع</option>{Object.entries(locations).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>}
 
 {error&&<p role="alert" className="error-message">{error}</p>}{status&&<p role="status">{status}</p>}
 <div className="cartoon-projects">{list.filter(a=>a.kind===kind&&(a.category||(a.kind==="hero"?"human":a.kind==="prop"?"object":a.kind==="music"?"music":"background"))===category&&(showArchive||!a.archived)&&(!locationFilter||kind!=="background"||a.locationType===locationFilter)).map(a=><article key={a.id}>{a.kind!=="music"&&<img loading="lazy" src={base+"/"+a.id+"/thumbnail?v="+a.revision} alt={a.name} style={{width:"100%",height:108,objectFit:"contain",background:"#e7edef",borderRadius:8}}/>}<strong>{a.name}</strong> <small>الإصدار {a.revision} {a.archived?"· مؤرشف":""}{a.renderReady===false?" · مسودة زوايا":""}</small><div className="cartoon-actions"><button disabled={busy} onClick={()=>void run(async()=>{const r=await libraryRequest<{asset:AssetEntry&{payload:AssetData}}>("/"+a.id);setData(r.asset.payload);setEditorOpen(true);setCharacterTab(view==="clothes"?"wardrobe":"angles");setOutfit(view==="clothes"?(r.asset.payload.outfits?.[0]?.id||""):"");setId(a.id)})}>تعديل</button><button disabled={busy} onClick={()=>void run(async()=>{await libraryRequest("/"+a.id+"/archive","POST",{archived:!a.archived});await reload()})}>{a.archived?"استعادة":"أرشفة"}</button><button disabled={busy} onClick={()=>{if(window.confirm("حذف الأصل من المكتبة؟ المشروعات المحفوظة لن تتأثر."))void run(async()=>{await libraryRequest("/"+a.id,"DELETE");if(id===a.id){reset(kind);setEditorOpen(false);}await reload();setStatus("تم حذف الأصل.")})}}>حذف</button></div></article>)}</div>
 {editorOpen&&<><fieldset disabled={busy} className="cartoon-grid"><legend>{id?"تعديل الأصل":kind==="hero"?"إضافة شخصية":"أصل جديد"}</legend>{kind==="background"&&<label className="admin-field">تصنيف موقع التصوير<select value={data.locationType||"other"} onChange={e=>setData({...data,locationType:e.target.value as LocationType})}>{Object.entries(locations).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>}<label className="admin-field">الاسم<input value={data.name} maxLength={80} onChange={e=>setData({...data,name:e.target.value})}/></label>

 {coverage&&<section className="cartoon-placement" aria-label="تجهيز الشخصية" style={{gridColumn:"1 / -1"}}>
  <strong>تجهيز الشخصية</strong>
  <p>{coverage.angles}/8 زوايا · {coverage.poses} وضعيات{motionFrames&&<> · {coverage.walking}/16 صور مشي · {coverage.hands}/8 صور لحركة الإيدين</>}</p>
  <small>{!coverage.hasStand?"ناقص صورة الوقوف الأساسية.":coverage.rigComplete?"طبقات التحريك موجودة؛ راجع الحركة والصوت في المعاينة.":"صورة الوقوف جاهزة. طبقات التحريك لسه ناقصة."}</small>
  {motionFrames&&<p><small>صور الحركة مراجع منفصلة. اكتمال الصور مش معناه إن المحرك بيستخدمها في الفيديو.</small></p>}
 </section>}
 {kind==="hero"&&<nav className="cartoon-mode" aria-label="أقسام الشخصية" style={{flexWrap:"wrap",gridColumn:"1 / -1"}}>{Object.entries(characterTabs).filter(([key])=>motionFrames||!["walking","hands"].includes(key)).map(([key,title])=><button key={key} type="button" className={characterTab===key?"active":""} aria-pressed={characterTab===key} onClick={()=>setCharacterTab(key as CharacterTab)}>{title}</button>)}</nav>}
 {kind==="hero"&&characterTab==="voice"&&<><VoiceIdentity voice={data.voice||{pitch:0,speed:1,intonation:1}} onChange={voiceId=>setData({...data,voice:{...data.voice||{pitch:0,speed:1,intonation:1},voiceId}})}/><label className="admin-field">طبقة الصوت (الصوت المحلي الأساسي)<input type="number" min={-3} max={3} step={.5} value={data.voice?.pitch??0} onChange={e=>setData({...data,voice:{...data.voice!,pitch:Number(e.target.value)}})}/></label><label className="admin-field">سرعة الصوت<input type="number" min={.8} max={1.2} step={.05} value={data.voice?.speed??1} onChange={e=>setData({...data,voice:{...data.voice!,speed:Number(e.target.value)}})}/></label><label className="admin-field">تنغيم الصوت<input type="number" min={.8} max={1.2} step={.05} value={data.voice?.intonation??1} onChange={e=>setData({...data,voice:{...data.voice!,intonation:Number(e.target.value)}})}/></label></>}
 {kind==="hero"&&characterTab==="angles"&&<><p>مراجع شكل الشخصية، منفصلة عن صور الحركة المستخدمة في الفيديو.</p>
 {(!id&&!data.name&&!data.referenceAngles?.length)&&<label className="admin-field">فتح حزمة شخصية أو تحريك (.json)<input type="file" accept=".json,application/json" onChange={e=>{
  const file=e.target.files?.[0];e.target.value="";if(!file)return;
  void run(async()=>{if(file.size>3400000)throw Error("حزمة الشخصية أكبر من الحد.");
   const value:unknown=JSON.parse(await file.text());
   const art=typeof value==="object"&&value!==null&&"format" in value&&value.format==="atsh-character-rig-v1"?parseRigPack(value):parseReferencePack(value);
   setData({...initial("hero"),category:"human",...art});setOutfit("");setStatus("تم تجهيز الحزمة للمعاينة. اضغط حفظ الأصل لإضافتها إلى المكتبة.");
  });
 }}/></label>}
<AngleEditor items={data.referenceAngles||[]} onChange={referenceAngles=>setData(v=>({...v,referenceAngles}))} onError={setError}/></>}
 {kind==="hero"&&characterTab==="walking"&&<WalkLibrary key={id||"new"} value={data.walkCycles||{}} encode={encodeArt} onError={setError}
  nour={data.name.trim()==="نور"} onEdit={walkCycles=>setData(v=>({...v,walkCycles:Object.keys(walkCycles).length?walkCycles:undefined}))}/>}
 {kind==="hero"&&characterTab==="hands"&&<HandLibrary key={id||"new"} value={data.handCycles||{}} encode={encodeArt} onError={setError} standing={data.images.find(i=>i.pose==="stand")?.image}
  nour={data.name.trim()==="نور"} onEdit={handCycles=>setData(v=>({...v,handCycles:Object.keys(handCycles).length?handCycles:undefined}))}/>}
 {kind==="hero"&&characterTab==="accessories"&&<AccessoryEditor items={data.accessories||[]} onChange={accessories=>setData(v=>({...v,accessories}))} onError={setError}/>}
 {kind==="hero"&&["wardrobe","poses","motions"].includes(characterTab)&&<div className="admin-field"><label>مجموعة الملابس<select value={outfit} onChange={e=>setOutfit(e.target.value)}><option value="">الملابس الأساسية</option>{data.outfits?.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></label>{characterTab==="wardrobe"&&<button type="button" disabled={(data.outfits?.length||0)>=3} onClick={()=>{const name=window.prompt("اسم مجموعة الملابس");if(!name?.trim())return;const id=crypto.randomUUID();setData(v=>({...v,outfits:[...(v.outfits||[]),{id,name:name.slice(0,40),images:[]}]}));setOutfit(id)}}>إضافة ملابس</button>}{chosen&&characterTab==="wardrobe"&&<button type="button" onClick={()=>{setData(v=>({...v,outfits:v.outfits?.filter(o=>o.id!==outfit)}));setOutfit("")}}>إزالة مجموعة الملابس</button>}{characterTab==="motions"&&<RigEditor layers={art.rig||[]} onChange={rig=>setArt({rig})}/>} {characterTab==="wardrobe"&&<p>اختر الطقم ثم افتح الأوضاع أو الحركات لإضافة صوره من غير استبدال الطقم الأساسي.</p>}</div>}
 {kind==="hero"&&characterTab==="wardrobe"&&chosen&&<AngleEditor items={chosen.referenceAngles||[]} onChange={referenceAngles=>setArt({referenceAngles})} onError={setError}/>}
 {kind==="music"?<div className="admin-field"><label>ملف صوتي WAV أو MP3 (حتى 1 ميجابايت)<input type="file" accept="audio/wav,audio/mpeg,.wav,.mp3" onChange={e=>{const f=e.target.files?.[0];if(!f)return;void run(async()=>{if(f.size>1050000)throw Error("الملف أكبر من الحد");const bytes=new Uint8Array(await f.arrayBuffer());let raw="";for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));setData(v=>({...v,audio:btoa(raw)}))})}}/></label>{data.audio&&<audio controls src={"data:audio/"+(data.audio.startsWith("UklG")?"wav":"mpeg")+";base64,"+data.audio}/>}</div>:<>
 {showPoseEditor&&art.images.map((im,i)=>allowedPoses.includes(im.pose)&&<article key={i}><img alt={"صورة "+(i+1)} src={assetUrl(im.image)} style={{width:"100%",maxHeight:180,objectFit:"contain",background:"#dce5e8"}}/>{kind!=="background"&&<label className="admin-field">الوضعية<select value={im.pose} onChange={e=>setArt({images:art.images.map((v,j)=> j===i?{...v,pose:e.target.value as ArtPose}:v)})}>{Object.entries(poses).filter(([k])=>allowedPoses.includes(k as ArtPose)).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>}<button type="button" onClick={()=>setArt({images:art.images.filter((_,j)=>j!==i)})}>إزالة الصورة</button></article>)}
 {showPoseEditor&&<label className="admin-field">رفع صورة ({art.images.filter(i=>allowedPoses.includes(i.pose)).length}/{allowedPoses.length})<input type="file" accept="image/png,image/jpeg,image/webp" disabled={allowedPoses.every(p=>art.images.some(i=>i.pose===p))} onChange={e=>{const file=e.target.files?.[0];e.target.value="";if(!file)return;void run(async()=>{const image=await encodeArt(file);const pose=allowedPoses.find(p=>!art.images.some(i=>i.pose===p));if(!pose)throw Error("كل الوضعيات مضافة");setArt({images:[...art.images,{pose,image}]})});}}/></label>}
 {kind==="hero"&&!data.images.length&&<small>يمكن حفظ الزوايا كمسودة. لن تظهر الشخصية في اختيار أبطال الفيديو قبل إضافة صور الأوضاع.</small>}
 </>}</fieldset><div className="cartoon-actions"><button className="button" disabled={busy||!data.name.trim()||!(kind==="music"?data.audio:data.images.length||(kind==="hero"&&data.referenceAngles?.length))||(view==="clothes"&&!id)} onClick={()=>void run(async()=>{await libraryRequest(id?"/"+id:"",id?"PATCH":"POST",{...data,category});reset(kind);setEditorOpen(false);await reload();setStatus("تم حفظ الأصل في المكتبة.")})}>حفظ الأصل</button><button className="button button-outline" disabled={busy} onClick={()=>reset(kind)}>إضافة جديدة</button><button type="button" className="button button-outline" disabled={busy} onClick={()=>{setEditorOpen(false);reset(kind)}}>إغلاق المحرر</button></div></>}</>}</section>
}

