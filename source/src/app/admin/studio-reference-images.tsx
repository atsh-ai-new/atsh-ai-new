"use client";

import {useEffect,useState,type FormEvent} from "react";

const angles=["أمام","أمام مائل","جانب","خلف مائل","خلف","خلف مائل","جانب","أمام مائل"];
const accepted=["image/png","image/jpeg","image/webp"];
const sizeLimit=5*1024*1024;
type Angle={angle:number;original:string|null;custom:string|null};
type Outfit={slot:number;label:string;angles:Angle[]};
const endpoint=(id:string)=>"/api/admin/studio-stockroom/character/"+encodeURIComponent(id)+"/references";
const grid={display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%, 200px),1fr))",gap:12};
const button="button button-outline";

async function request<T>(url:string,options:RequestInit={}):Promise<T>{
 const response=await fetch(url,{...options,credentials:"same-origin",cache:"no-store"});
 if(!response.ok){
  const json=await response.json().catch(()=>null);
  throw new Error(json?.error??json?.message??"تعذر فتح أو حفظ صور المرجع.");
 }
 return response.json();
}

export function StudioReferenceImages({id,view,onBaseImagesChange}:{id:string;view:"angles"|"wardrobe";onBaseImagesChange:(url:string|null)=>void}){
 const url=endpoint(id);
 const [outfits,setOutfits]=useState<Outfit[]|null>(null),[reload,setReload]=useState(0);
 const [selected,setSelected]=useState(0),[name,setName]=useState(""),[creating,setCreating]=useState(false);
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[status,setStatus]=useState("");
 const outfit=outfits?.find(o=>o.slot===selected)??outfits?.[0];
 useEffect(()=>{
  const ctrl=new AbortController();
  void request<{outfits:Outfit[]}>(url,{signal:ctrl.signal})
   .then(data=>{if(!ctrl.signal.aborted)setOutfits(data.outfits);})
   .catch(e=>{if(!ctrl.signal.aborted)setError(e.message);});
  return ()=>ctrl.abort();
 },[url,reload]);

 async function changePicture(angle:Angle,file?:globalThis.File){
  if(!outfit||busy)return;
  if(file&&(!accepted.includes(file.type)||file.size>sizeLimit||!file.size)){
   setStatus("");setError("اختار صورة PNG أو JPG أو WebP بحجم لحد ٥ ميجابايت.");return;
  }
  setBusy(true);setStatus("");setError("");
  try{
   await request(url+"/"+outfit.slot+"/"+angle.angle,file?
    {method:"PUT",headers:{"Content-Type":file.type},body:file}:{method:"DELETE"});
   const refreshed=(await request<{outfits:Outfit[]}>(url)).outfits;
   setOutfits(refreshed);
   if(outfit.slot===0){
    const base=refreshed[0].angles;
    onBaseImagesChange(base.find(a=>a.angle===45)?.custom??base.find(a=>a.angle===0)?.custom??null);
   }
   setStatus(file?"تم حفظ صورة الزاوية.":angle.original?"رجعت الصورة الأصلية.":"تمت إزالة الصورة من الزاوية.");
  }catch(e){setError(e instanceof Error?e.message:"تعذر حفظ الصورة.");}finally{setBusy(false);}
 }
 async function createOutfit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();
  if(busy)return;
  setBusy(true);setStatus("");setError("");
  try{
   const added=await request<{slot:number}>(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({label:name})});
   setOutfits((await request<{outfits:Outfit[]}>(url)).outfits);
   setSelected(added.slot);setName("");setCreating(false);setStatus("تم حفظ طقم اللبس كمسودة صور. ارفع الصور المتاحة دلوقتي وكمل الباقي بعدين.");
  }catch(e){setError(e instanceof Error?e.message:"تعذر إنشاء الطقم.");}finally{setBusy(false);}
 }
 return <section aria-label="صور مرجع الشخصية" dir="rtl" style={{minWidth:0,maxWidth:"100%",overflowWrap:"anywhere"}}>
  <h5>صور المعاينة والمرجع</h5>
  <p>نزّل أي صورة عشان تعدّلها وارفعها لنفس الزاوية. الصور دي للمعاينة بس؛ مش بتغيّر مجسّم Blender أو لبسه الحقيقي أو إعدادات الرندر.</p>
  {error&&<p role="alert">{error}{!outfits&&<> <button className={button} type="button" onClick={()=>{setError("");setReload(n=>n+1);}}>حاول تاني</button></>}</p>}
  {(status||busy)&&<p role="status">{busy?"جاري الحفظ…":status}</p>}
  {!outfits&&!error&&<p role="status">جاري تحميل صور الزوايا…</p>}
  {outfits&&outfit&&<>
   <div style={{display:"flex",flexWrap:"wrap",alignItems:"center",gap:10}}>
    {view==="wardrobe"&&<label>طقم صور المرجع <select value={outfit.slot} disabled={busy} onChange={e=>{setSelected(Number(e.target.value));setStatus("");setError("");}}>
     {outfits.map(o=><option key={o.slot} value={o.slot}>{o.label}</option>)}
    </select></label>}
    {view==="wardrobe"&&!creating&&<button type="button" className={button} disabled={busy||outfits.length>=5} onClick={()=>{setCreating(true);setError("");setStatus("");}}>أضف طقم لبس بالصور</button>}
   </div>
   {view==="wardrobe"&&creating&&<form onSubmit={e=>void createOutfit(e)} style={{display:"flex",flexWrap:"wrap",gap:8,marginBlock:"0.75rem"}}>
    <label>اسم الطقم <input name="outfitName" value={name} onChange={e=>setName(e.target.value)} maxLength={60} required disabled={busy}/></label>
    <button className={button} type="submit" disabled={busy}>احفظ الطقم</button>
    <button className={button} type="button" disabled={busy} onClick={()=>{setCreating(false);setName("");}}>إلغاء</button>
   </form>}
   {view==="wardrobe"&&outfits.length>=5&&<small>متاح ٤ أطقم صور إضافية لكل شخصية.</small>}
   {outfit.slot!==0&&<p>{outfit.angles.filter(a=>a.custom).length} من ٨ صور{outfit.angles.some(a=>!a.custom)?" · مسودة غير مكتملة":""}. الصور الأساسية بتفضل منفصلة.</p>}
   <div style={grid} aria-label={outfit.label}>
    {outfit.angles.map(a=>{
     const angle=a.angle+"° · "+angles[a.angle/45],image=a.custom??a.original;
     return <article key={a.angle} aria-label={angle} style={{display:"grid",gap:8,alignContent:"start",gridTemplateColumns:"minmax(0, 1fr)",minWidth:0,border:"1px solid #aab2bd",borderRadius:8,padding:8}}>
      <strong>{angle}</strong>
      {image?<img loading="lazy" alt={"معاينة "+angle} src={image} style={{width:"100%",maxHeight:224,objectFit:"contain",background:"#e8edf3",borderRadius:6}}/>:<small>{outfit.slot===0?"مفيش صورة أصلية محفوظة للزاوية دي.":"لسه مفيش صورة للطقم من الزاوية دي."}</small>}
      {image&&<a href={image} download={id+"-"+outfit.slot+"-"+a.angle+(a.custom?".webp":".png")}>نزّل الصورة الحالية</a>}
      {a.original&&a.custom&&<a href={a.original} download={id+"-original-"+a.angle+".png"}>نزّل الصورة الأصلية</a>}
      <label>{image?"استبدل الصورة":"ارفع صورة"}<input aria-label={"رفع صورة "+angle} style={{display:"block",width:"100%",minWidth:0,maxWidth:"100%",boxSizing:"border-box"}} type="file" accept={accepted.join(",")} disabled={busy} onChange={e=>{
       const file=e.currentTarget.files?.[0];e.currentTarget.value="";
       if(file)void changePicture(a,file);
      }}/></label>
      {a.custom&&<button type="button" className={button} disabled={busy} onClick={()=>void changePicture(a)}>{a.original?"ارجع للأصل":"شيل الصورة المرفوعة"}</button>}
     </article>;
    })}
   </div>
  </>}
 </section>;
}
