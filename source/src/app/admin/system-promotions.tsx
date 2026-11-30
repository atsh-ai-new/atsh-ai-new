"use client";
import {useEffect,useState,type FormEvent} from "react";
import {cairoOfferEnd} from "@/components/system-promotion-price";

type Target={slug:string;name:string;archived:boolean};
type Promotion={target:string;discount_percent:number|string;ends_at:string};
const endpoint="/api/admin/system-promotions";
export default function SystemPromotions({items,selected,onSelect}:{items:Target[];selected:string;onSelect:(slug:string)=>void}){
 const systems=items.filter(item=>!item.archived&&item.slug!=="commerce-engine");
 const names=new Map(systems.map(item=>[item.slug,item.name]));
 const [rows,setRows]=useState<Promotion[]>([]),[percent,setPercent]=useState(""),[duration,setDuration]=useState("");
 const [unit,setUnit]=useState("24"),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 useEffect(()=>{
  const controller=new AbortController();
  fetch(endpoint,{cache:"no-store",credentials:"include",signal:controller.signal}).then(async response=>{
   if(!response.ok)throw Error();return response.json();
  }).then(data=>setRows(Array.isArray(data.promotions)?data.promotions:[]))
  .catch(()=>{if(!controller.signal.aborted)setError("تعذر تحميل العروض الحالية.");});
  return()=>controller.abort();
 },[]);
 useEffect(()=>{
  setPercent("");setDuration("");
 },[selected]);
 const name=(key:string)=>key==="*"?"كل الأنظمة":names.get(key)??key;
 const current=selected==="*"||names.has(selected)?selected:"*";
 const save=async(event:FormEvent)=>{
  event.preventDefault();setError("");setNotice("");
  const discountPercent=Number(percent),durationHours=Number(duration)*Number(unit);
  if(discountPercent<=0||discountPercent>100||!Number.isFinite(discountPercent)||!Number.isInteger(durationHours)||durationHours<1||durationHours>8760){setError("أدخل نسبة من 0.01 إلى 100 ومدة من ساعة إلى سنة.");return;}
  if(!window.confirm(`تفعيل خصم ${discountPercent}% على ${name(current)} لمدة ${durationHours} ساعة؟`))return;
  setBusy(true);
  try{
   const response=await fetch(endpoint,{method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},body:JSON.stringify({target:current,discountPercent,durationHours})});
   const data=await response.json();if(!response.ok)throw Error(data.error||"تعذر حفظ العرض.");
   setRows(existing=>[...existing.filter(p=>p.target!==current),data.promotion]);setNotice("تم حفظ العرض. ينتهي تلقائيًا في "+cairoOfferEnd(data.promotion.ends_at,"ar")+" بتوقيت القاهرة.");
  }catch(e){setError(e instanceof Error?e.message:"تعذر حفظ العرض.");}finally{setBusy(false);}
 };
 const cancel=async(key:string)=>{
  if(!window.confirm(`إلغاء العرض على ${name(key)} الآن؟`))return;
  setBusy(true);setNotice("");setError("");
  try{
   const response=await fetch(endpoint+"/"+encodeURIComponent(key==="*"?"_all":key),{method:"DELETE",credentials:"include"});
   if(!response.ok)throw Error();
   setRows(existing=>existing.filter(p=>p.target!==key));setNotice("تم إلغاء العرض.");
  }catch{setError("تعذر إلغاء العرض.");}finally{setBusy(false);}
 };
 return <section id="system-promotions" tabIndex={-1} aria-label="عروض وخصومات الأنظمة" style={{margin:"16px 0",padding:12,border:"1px solid #dce4ee",borderRadius:10}}>
  <h3>عروض وخصومات الأنظمة</h3>
  <p>حدد نسبة ومدة تبدأ من الحفظ. العرض المخصص لنظام واحد له الأولوية على العرض العام ولا يتراكم معه. لا تتغير الأسعار الأصلية أو الباقات أو الطلبات السابقة.</p>
  <form className="admin-actions" onSubmit={save}>
   <label className="admin-field">تطبيق العرض على<select value={current} onChange={event=>onSelect(event.target.value)} disabled={busy}><option value="*">كل الأنظمة</option>{systems.map(item=><option key={item.slug} value={item.slug}>{item.name}</option>)}</select></label>
   <label className="admin-field">نسبة الخصم (%)<input type="number" min=".01" max="100" step=".01" value={percent} required onChange={event=>setPercent(event.target.value)} disabled={busy}/></label>
   <label className="admin-field">المدة<input type="number" min="1" max={unit==="24"?365:8760} step="1" value={duration} required onChange={event=>setDuration(event.target.value)} disabled={busy}/></label>
   <label className="admin-field">وحدة المدة<select value={unit} onChange={event=>setUnit(event.target.value)} disabled={busy}><option value="24">يوم</option><option value="1">ساعة</option></select></label>
   <button type="submit" className="button button-small" disabled={busy||systems.length===0}>تفعيل عرض الأنظمة</button>
  </form>
  {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
  {rows.length>0&&<ul style={{paddingInlineStart:22}}>{rows.map(row=><li key={row.target}>{name(row.target)}: {row.discount_percent}% · ينتهي <time dateTime={row.ends_at}>{cairoOfferEnd(row.ends_at,"ar")}</time> (القاهرة) <button type="button" className="inline-add" disabled={busy} onClick={()=>void cancel(row.target)}>إلغاء العرض</button></li>)}</ul>}
 </section>;
}
