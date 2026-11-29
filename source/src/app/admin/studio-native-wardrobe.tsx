"use client";
import {useEffect,useState,type FormEvent} from "react";
import {voiceNames} from "./studio-voices";
import type {VoiceId} from "./cartoon-plan";

const base="/api/admin/studio-stockroom";
type File={file:string;label:string;angle?:number};
type Entry={id:string;name:string;role:string;note:string;caireneVoiceId?:VoiceId;outfits:{label:string;status:string}[];views:File[];cameraSlots?:number[];viewsNote:string;details?:File[];files:File[];autoRenderApproved:false;source:string;license:string;creditFiles?:File[]};
type Catalog={characters:Entry[];canRename:boolean};
const fileUrl=(f:File)=>base+"/asset/"+encodeURIComponent(f.file);

export function NativeWardrobe({compact=false,onUseVoice,voiceDisabled}:{compact?:boolean;onUseVoice?:(id:VoiceId)=>void;voiceDisabled?:boolean}){
 const [catalog,setCatalog]=useState<Catalog|null>(null),[disabled,setDisabled]=useState(false),[error,setError]=useState(""),[ok,setOk]=useState(""),[open,setOpen]=useState(!compact);
 useEffect(()=>{
  if(!open)return;
  const ctrl=new AbortController();
  void fetch(base+"/manifest",{credentials:"include",cache:"no-store",signal:ctrl.signal})
   .then(async r=>{if([401,403,404].includes(r.status)){setDisabled(true);return;}if(!r.ok)throw Error("تعذر فتح مكتبة شخصيات Blender.");setCatalog(await r.json());})
   .catch(e=>{if(!ctrl.signal.aborted)setError(String(e.message??e));});
  return()=>ctrl.abort();
 },[open]);
 async function rename(e:FormEvent<HTMLFormElement>,a:Entry){
  e.preventDefault();setError("");setOk("");
  const value=new FormData(e.currentTarget).get("displayName")?.toString().trim();
  if(!value||value===a.name)return;
  try{
   const r=await fetch(base+"/character/"+encodeURIComponent(a.id),{method:"PATCH",credentials:"include",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify({displayName:value})});
   const data=await r.json();
   if(!r.ok)throw Error(data.error||"تعذر حفظ اسم العرض.");
   setCatalog(prev=>prev?{...prev,characters:prev.characters.map(item=>item.id===a.id?{...item,name:data.name}:item)}:prev);
   setOk("تم حفظ اسم العرض: "+data.name);
  }catch(e){setError(e instanceof Error?e.message:String(e));}
 }
 const contents=disabled?<p>مكتبة Blender الخاصة غير متاحة في الحساب أو الإصدار الحالي.</p>:<div>
  <p>دي الشخصيات ثلاثية الأبعاد الأصلية للمعاينة والفتح في Blender. مش اختيارات لمحرك الرندر التلقائي.</p>
  <a href={base} target="_blank" rel="noreferrer">فتح مكتبة Blender الكاملة</a>
  {error&&<p role="alert">{error}</p>}{ok&&<p role="status">{ok}</p>}
  {catalog&&<div className="cartoon-projects">{catalog.characters.map(a=><article key={a.id}><h4>{a.name} <small>{a.role}</small></h4>
   {a.caireneVoiceId&&<div><p>الصوت القاهري: {voiceNames[a.caireneVoiceId]}</p>
    {onUseVoice&&<button type="button" className="button button-outline" disabled={voiceDisabled} onClick={()=>{if(a.caireneVoiceId)onUseVoice(a.caireneVoiceId)}}>استخدم صوت {a.name} في المشروع</button>}
   </div>}
   {compact?<>{<a href={base+"#"+a.id} target="_blank" rel="noreferrer">{a.cameraSlots?.length?a.cameraSlots.length+" كاميرات داخل Blender":a.views.length?a.views.length+" صور زوايا":"ملف Blender"} · تفاصيل الدولاب</a>}</>:<>
    <p>{a.note}</p><ul>{a.outfits.map(o=><li key={o.label}>{o.label}: {o.status}</li>)}</ul>
    <p>{a.viewsNote}</p><div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(85px,1fr))",gap:8}}>
     {[...a.views,...(a.details??[])].map(f=><a href={fileUrl(f)} key={f.file} target="_blank" rel="noreferrer"><img loading="lazy" alt={f.label} src={fileUrl(f)} style={{width:"100%",display:"block",borderRadius:6}}/>{f.label}</a>)}
    </div>
    <ul>{a.files.map(f=><li key={f.file}><a href={fileUrl(f)}>{f.label}</a></li>)}</ul>
    <p><a href={a.source} target="_blank" rel="noreferrer">{a.license}</a>{a.creditFiles?.map(f=><a key={f.file} href={fileUrl(f)}> · {f.label}</a>)}</p>
    {catalog.canRename&&<form key={a.name} onSubmit={e=>void rename(e,a)}><label>اسم العرض<input name="displayName" defaultValue={a.name} required maxLength={60}/></label><button className="button button-outline" type="submit">حفظ الاسم</button></form>}
   </>}
  </article>)}</div>}
 </div>;
 return compact?<details onToggle={e=>{if(e.currentTarget.open)setOpen(true);}}><summary>مكتبة Blender (معاينة فقط)</summary>{contents}</details>:<section className="cartoon-panel"><h4>شخصيات Blender الأصلية</h4>{contents}</section>;
}
