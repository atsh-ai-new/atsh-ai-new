"use client";
import {useEffect,useState,type FormEvent} from "react";
import {StudioReferenceImages} from "./studio-reference-images";
import {voiceNames} from "./studio-voices";
import type {VoiceId} from "./cartoon-plan";

const base="/api/admin/studio-stockroom";
type File={file:string;label:string;angle?:number};
type Entry={id:string;name:string;role:string;note:string;caireneVoiceId?:VoiceId;outfits:{label:string;status:string}[];views:File[];cameraSlots?:number[];referenceCover?:string|null;viewsNote:string;details?:File[];files:File[];autoRenderApproved:false;source:string;license:string;creditFiles?:File[]};
type Catalog={characters:Entry[];canRename:boolean;canEditReferences?:boolean};
const fileUrl=(f:File)=>base+"/asset/"+encodeURIComponent(f.file);
const sections={angles:"الزوايا",wardrobe:"الملابس",poses:"الأوضاع",motions:"الحركات",walking:"المشي",hands:"حركة الإيدين",accessories:"الإكسسوارات",voice:"الصوت"} as const;
type Section=keyof typeof sections;
const columns={display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%, 170px),1fr))",gap:12};
const cover=(a:Entry)=>a.views.find(v=>v.angle===45)??a.views.find(v=>v.angle===0)??a.views[0];
const detailsFor=(a:Entry,pattern:RegExp)=>(a.details??[]).filter(f=>pattern.test(f.label+" "+f.file));
function Pictures({files}: {files:File[]}) {
 return <div style={columns}>{files.map(f=><a href={fileUrl(f)} key={f.file} target="_blank" rel="noreferrer"><img loading="lazy" alt={f.label} src={fileUrl(f)} style={{width:"100%",maxHeight:250,objectFit:"contain",display:"block",borderRadius:8,background:"#e8edf3"}}/>{f.label}</a>)}</div>;
}
export function NativeWardrobe({compact=false,onUseVoice,voiceDisabled,initialSection="angles"}:{compact?:boolean;onUseVoice?:(id:VoiceId)=>void;voiceDisabled?:boolean;initialSection?:Section}){
 const [catalog,setCatalog]=useState<Catalog|null>(null),[error,setError]=useState(""),[ok,setOk]=useState(""),[open,setOpen]=useState(!compact);
 const [selected,setSelected]=useState(""),[section,setSection]=useState<Section>(initialSection);
 const setReferenceCover=(id:string,url:string|null)=>setCatalog(prev=>prev?{...prev,characters:prev.characters.map(a=>a.id===id?{...a,referenceCover:url}:a)}:prev);
 const a=catalog?.characters.find(c=>c.id===selected)??catalog?.characters[0];
 useEffect(()=>{
  if(!open)return;
  const ctrl=new AbortController();
  void fetch(base+"/manifest",{credentials:"include",cache:"no-store",signal:ctrl.signal})
   .then(async r=>{if([401,403].includes(r.status))throw Error("مكتبة الشخصيات متاحة للحسابات اللي معاها صلاحية الاستوديو.");if(r.status===404)throw Error("مكتبة الشخصيات الأصلية لسه مش متفعّلة في الإصدار ده.");if(!r.ok)throw Error("تعذر فتح مكتبة الشخصيات.");setCatalog(await r.json());})
   .catch(e=>{if(!ctrl.signal.aborted)setError(String(e.message??e));});
  return()=>ctrl.abort();
 },[open]);
 async function rename(e:FormEvent<HTMLFormElement>,entry:Entry){
  e.preventDefault();setError("");setOk("");
  const value=new FormData(e.currentTarget).get("displayName")?.toString().trim();
  if(!value||value===entry.name)return;
  try{
   const r=await fetch(base+"/character/"+encodeURIComponent(entry.id),{method:"PATCH",credentials:"include",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify({displayName:value})});
   const data=await r.json();
   if(!r.ok)throw Error(data.error||"تعذر حفظ اسم العرض.");
   setCatalog(prev=>prev?{...prev,characters:prev.characters.map(item=>item.id===entry.id?{...item,name:data.name}:item)}:prev);
   setOk("تم حفظ اسم العرض: "+data.name);
  }catch(e){setError(e instanceof Error?e.message:String(e));}
 }
 const status=error?<p role="alert">{error}</p>:!catalog?<p role="status">جاري تحميل الشخصيات…</p>:null;
 if(compact)return <details onToggle={e=>{if(e.currentTarget.open)setOpen(true);}}><summary>شخصيات Blender · المعاينة والصوت</summary>
 {open&&status}
 {catalog&&<div style={columns}>{catalog.characters.map(c=><article key={c.id}>
  <h4>{c.name}</h4><a href={base+"#"+c.id} target="_blank" rel="noreferrer">دولاب الشخصية</a>
  {onUseVoice&&c.caireneVoiceId&&<button type="button" className="button button-outline" disabled={voiceDisabled} onClick={()=>onUseVoice(c.caireneVoiceId!)}>استخدم صوت {c.name} في المشروع</button>}
 </article>)}</div>}
 </details>;
 return <section className="cartoon-panel" aria-label="الشخصيات"><h4>الشخصيات</h4>
 <p>اختار شخصية عشان تفتح دولابها. ملفات المجسّمات بتتفتح في Blender، وعرضها هنا مش تفعيل للرندر الآلي.</p>
 {status}{ok&&<p role="status">{ok}</p>}
 {catalog&&<div style={{...columns,gridTemplateColumns:"repeat(auto-fill,minmax(min(100%, 150px),1fr))"}} aria-label="بطاقات الشخصيات">
 {catalog.characters.map(c=>{const f=cover(c),src=c.referenceCover??(f?fileUrl(f):null);return <button key={c.id} type="button" className="button button-outline" aria-pressed={a?.id===c.id} onClick={()=>setSelected(c.id)} style={{display:"grid",gap:8,justifyItems:"stretch",textAlign:"start"}}>
 {src?<img alt={"معاينة "+c.name} loading="eager" width={240} height={175} src={src} style={{width:"100%",height:175,objectFit:"contain",borderRadius:8,background:"#e8edf3"}}/>:<span style={{minHeight:110,display:"grid",placeItems:"center"}}>المعاينة داخل Blender</span>}
 <strong>{c.name}</strong><small>{c.role}</small></button>;})}
 </div>}
 {a&&<article aria-label={"دولاب "+a.name}><h4>{a.name} · الدولاب</h4>
 <nav className="cartoon-mode" aria-label="أقسام دولاب الشخصية" style={{flexWrap:"wrap"}}>
 {(Object.keys(sections) as Section[]).map(k=><button type="button" key={k} className={section===k?"active":""} aria-pressed={section===k} onClick={()=>setSection(k)}>{sections[k]}</button>)}
 </nav>
 {section==="angles"&&<><p>{a.viewsNote}</p>{catalog?.canEditReferences?<StudioReferenceImages key={a.id+"-angles"} id={a.id} view="angles" onBaseImagesChange={url=>setReferenceCover(a.id,url)}/>:<Pictures files={a.views}/>}{a.cameraSlots&&<p>{a.cameraSlots.length} زوايا محفوظة في ملف Blender.</p>}</>}
 {section==="wardrobe"&&<><ul>{a.outfits.map(o=><li key={o.label}><strong>{o.label}</strong>: {o.status}</li>)}</ul>{catalog?.canEditReferences&&<StudioReferenceImages key={a.id+"-wardrobe"} id={a.id} view="wardrobe" onBaseImagesChange={url=>setReferenceCover(a.id,url)}/>}</>}
 {section==="poses"&&<><p>الوضعيات المحفوظة متاحة في الملف الأصلي.</p><Pictures files={detailsFor(a,/قعد|جلوس|وضعية|sit|pose/i)}/></>}
 {section==="motions"&&<><p>{a.note}</p><Pictures files={detailsFor(a,/مشي|حركة|walk|sit|pose/i)}/></>}
 {section==="walking"&&<><p>افتح ملف الشخصية لتراجع حركة المشي المحفوظة.</p><Pictures files={detailsFor(a,/مشي|خطوة|walk/i)}/></>}
 {section==="hands"&&<><p>تحكم الإيدين من هيكل المجسّم داخل Blender. مش معاينة للحركة الآلية.</p><Pictures files={detailsFor(a,/إيد|يد|hand/i)}/></>}
 {section==="accessories"&&<><ul>{a.outfits.map(o=><li key={o.label}>{o.label}: {o.status}</li>)}</ul><Pictures files={detailsFor(a,/ملابس|لبس|سماعة|نظارة|wearables|accessor/i)}/></>}
 {section==="voice"&&<p>{a.caireneVoiceId?"الصوت القاهري: "+voiceNames[a.caireneVoiceId]:"مفيش صوت معيّن للشخصية."}</p>}
 <ul>{a.files.map(f=><li key={f.file}><a href={fileUrl(f)}>{f.label}</a></li>)}</ul>
 <p><a href={a.source} target="_blank" rel="noreferrer">{a.license}</a>{a.creditFiles?.map(f=><a key={f.file} href={fileUrl(f)}> · {f.label}</a>)}</p>
 {catalog?.canRename&&<form key={a.name} onSubmit={e=>void rename(e,a)}><label>اسم العرض<input name="displayName" defaultValue={a.name} required maxLength={60}/></label><button className="button button-outline" type="submit">حفظ الاسم</button></form>}
 </article>}
 </section>;
}
