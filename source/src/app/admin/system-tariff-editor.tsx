"use client";
import {useEffect,useState} from "react";

const modes=["rent","copy","code"] as const;
type Mode=typeof modes[number];
const names:Record<Mode,string>={rent:"سعر الإيجار السنوي",copy:"سعر النسخة التشغيلية",code:"سعر ملكية الكود"};
type Tariff={list_price:number;discount_percent:number;online:boolean;version:string};
type Rows=Record<Mode,Tariff|null>;
const emptyStrings={rent:"",copy:"",code:""};

export default function SystemTariffEditor({slug}:{slug:string}){
 const endpoint="/api/admin/system-tariffs/"+encodeURIComponent(slug);
 const [rows,setRows]=useState<Rows|null>(null),[values,setValues]=useState({...emptyStrings});
 const [edited,setEdited]=useState<Partial<Record<Mode,boolean>>>({});
 const [featured,setFeatured]=useState<Mode>("copy"),[savedFeatured,setSavedFeatured]=useState<Mode>("copy");
 const [busy,setBusy]=useState(true),[message,setMessage]=useState(""),[error,setError]=useState(""),[load,setLoad]=useState(0);
 const accept=(data:Rows)=>{
  setRows(data);
  setValues(Object.fromEntries(modes.map(mode=>[mode,data[mode]===null?"":String(data[mode].list_price)])) as Record<Mode,string>);
  setEdited({});
 };
 useEffect(()=>{
  const controller=new AbortController();
  setBusy(true);setError("");setMessage("");
  fetch(endpoint,{credentials:"include",cache:"no-store",signal:controller.signal})
  .then(async response=>{
   const data=await response.json();
   if(!response.ok||!data.prices)throw Error(data.error||"تعذر قراءة أسعار النظام.");
   if(!controller.signal.aborted){accept(data.prices);const mode=modes.includes(data.featuredMode)?data.featuredMode:"copy";setFeatured(mode);setSavedFeatured(mode);}
  }).catch(cause=>{if(!controller.signal.aborted)setError(cause instanceof Error?cause.message:"تعذر قراءة الأسعار.");})
  .finally(()=>{if(!controller.signal.aborted)setBusy(false);});
  return()=>controller.abort();
 },[endpoint,load]);

 const save=async()=>{
  if(!rows||busy)return;
  setError("");setMessage("");
  const changes:Partial<Record<Mode,{listPrice:number;version:string|null}>>={};
  for(const mode of modes){
   if(!edited[mode])continue;
   const raw=values[mode].trim(),amount=Number(raw);
   if(!/^\d+(?:\.\d{1,2})?$/.test(raw)||!Number.isFinite(amount)||amount>99999999){setError(names[mode]+": أدخل رقم صحيح بجنيه مصري وبحد أقصى منزلتين عشريتين.");return;}
   if(rows[mode]?.online&&rows[mode].list_price===amount)continue;
   changes[mode]={listPrice:amount,version:rows[mode]?.version??null};
  }
  if(Object.keys(changes).length===0){setMessage("مفيش أسعار متغيّرة.");return;}
  setBusy(true);
  try{
   const response=await fetch(endpoint,{method:"PATCH",credentials:"include",headers:{"Content-Type":"application/json"},body:JSON.stringify(changes)});
   const data=await response.json();
   if(!response.ok||!data.prices)throw Error(data.error||"تعذر حفظ الأسعار.");
   accept(data.prices);setMessage("تم حفظ الأسعار اللي عدّلتها.");
  }catch(cause){setError(cause instanceof Error?cause.message:"تعذر حفظ الأسعار.");}finally{setBusy(false);}
 };
 const saveFeatured=async()=>{
  if(busy||featured===savedFeatured)return;
  setBusy(true);setError("");setMessage("");
  try{
   const response=await fetch(endpoint+"/featured",{method:"PUT",credentials:"include",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({mode:featured,previousMode:savedFeatured})});
   const data=await response.json();
   if(!response.ok||!modes.includes(data.featuredMode))throw Error(data.error||"تعذر حفظ اختيار سعر البطاقة.");
   setSavedFeatured(data.featuredMode);setFeatured(data.featuredMode);setMessage("تم حفظ السعر اللي هيظهر على البطاقة. باقي الاختيارات زي ما هي.");
  }catch(cause){setError(cause instanceof Error?cause.message:"تعذر حفظ اختيار البطاقة.");}finally{setBusy(false);}
 };
 const decideReload=()=>{
  if((Object.values(edited).some(Boolean)||featured!==savedFeatured)&&!window.confirm("تجاهل تغييرات الأسعار غير المحفوظة؟"))return;
  setLoad(value=>value+1);
 };
 return <section aria-label="أسعار بيع النظام" style={{gridColumn:"1 / -1",border:"1px solid #dce4ee",borderRadius:10,padding:12}}>
  <h3>أسعار بيع النظام</h3>
  <p>٣ أسعار مستقلة بالجنيه المصري، قبل الخصم والضريبة. الحفظ بيحدّث الخانات اللي عدّلتها بس، من غير تغيير الخصومات أو الفواتير السابقة.</p>
  {!rows&&busy&&<p role="status">جارٍ تحميل الأسعار الحالية…</p>}
  {rows&&<div className="admin-form-grid">{modes.map(mode=><label className="admin-field" key={mode}>{names[mode]}
   <input value={values[mode]} type="number" min="0" max="99999999" step="0.01" inputMode="decimal" placeholder="غير محدد" disabled={busy} onChange={event=>{
    const v=event.target.value;setValues(prev=>({...prev,[mode]:v}));setEdited(prev=>({...prev,[mode]:true}));
   }} onKeyDown={event=>{if(event.key==="Enter"){event.preventDefault();void save();}}}/>
   {rows[mode]&&!rows[mode].online&&<small>السعر ده محفوظ قديمًا ومش متاح للشراء قبل اعتماده هنا.</small>}
   {rows[mode]?.discount_percent?<small>الخصم الأساسي المحفوظ: {rows[mode].discount_percent}٪، وبيتدار بشكل منفصل.</small>:null}
  </label>)}</div>}
  <div className="admin-actions">
   {rows&&<button type="button" className="button button-small" disabled={busy||!Object.values(edited).some(Boolean)} onClick={()=>void save()}>حفظ أسعار النظام</button>}
   <button type="button" className="button button-outline button-small" disabled={busy} onClick={decideReload}>تحديث من الأسعار المحفوظة</button>
  </div>
  {rows&&<div style={{borderTop:"1px solid #dce4ee",marginTop:12,paddingTop:12}}>
   <div className="admin-field"><label htmlFor="system-card-tariff-mode">السعر اللي يظهر على بطاقة النظام</label>
    <select id="system-card-tariff-mode" value={featured} disabled={busy} onChange={event=>setFeatured(event.target.value as Mode)}>
     {modes.map(mode=><option key={mode} value={mode} disabled={mode!=="copy"&&!rows[mode]?.online&&mode!==savedFeatured}>{names[mode]}{mode==="copy"?" (الافتراضي)":""}</option>)}
    </select>
   </div>
   <small>اختار السعر اللي الناس تشوفه من برّه. جوّه النظام يقدروا يغيّروا طريقة التسعير من الاختيارات المتاحة.</small>
   <div className="admin-actions"><button type="button" className="button button-outline button-small" disabled={busy||featured===savedFeatured} onClick={()=>void saveFeatured()}>حفظ اختيار سعر البطاقة</button></div>
  </div>}
  {error&&<p role="alert" className="error-message">{error}</p>}
  {message&&<p role="status" className="success-message">{message}</p>}
 </section>;
}
