"use client";

import {useEffect,useRef,useState,type FormEvent} from "react";

type ChannelId="inApp"|"email"|"whatsapp"|"messenger";
type Channel={id:ChannelId;label:string;available:boolean;destination?:string;reason?:string;confirmation?:string;sender?:{email:string;name:string};subject?:string};
type Menu={issuedAt:number;channels:Channel[]};
type Outcomes=Partial<Record<ChannelId,string>>;
const outcomeLabels:Record<string,string>={
 recorded:"اتسجلت في محادثة العميل داخل المنصة.",
 accepted:"خدمة البريد قبلتها للإرسال؛ الوصول للإيميل لسه غير مؤكد.",
 pending:"النتيجة لسه قيد التحقق، ما تبعتش رسالة مكررة.",
 changed:"بيانات القناة اتغيّرت قبل الإرسال؛ ما اتبعتتش عليها.",
 limited:"تم بلوغ حد إرسال البريد؛ ما اتبعتتش على القناة دي.",
 unconfirmed:"ماقدرناش نأكد النتيجة. راجع قبل ما تعيد الإرسال.",
};
const names:Record<ChannelId,string>={inApp:"داخل المنصة",email:"البريد الإلكتروني",whatsapp:"واتساب",messenger:"ماسنجر"};

export default function JourneyChatComposer({projectId,text,setText,legacySend,onRecorded,disabled}:{
 projectId:string;text:string;setText:(body:string)=>void;legacySend:(event:FormEvent<HTMLFormElement>)=>void;onRecorded:()=>void;disabled:boolean;
}){
 const base="/api/admin/journey/projects/"+encodeURIComponent(projectId);
 const [menu,setMenu]=useState<Menu|null>(null),[channels,setChannels]=useState<ChannelId[]>([]);
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const [review,setReview]=useState<{id:string;issuedAt:number;body:string;channels:Channel[]}|null>(null),[outcomes,setOutcomes]=useState<Outcomes|null>(null);
 const [attempted,setAttempted]=useState(false);
 const sending=useRef(false);
 const available=menu?.channels.filter(c=>c.available)??[];
 const noRoutedChannel=!loading&&available.length===0;

 async function loadMenu(signal?:AbortSignal){
  setLoading(true);
  try{
   const response=await fetch(base+"/message-channels",{credentials:"same-origin",cache:"no-store",signal});
   if(!response.ok)throw Error();
   const data=await response.json() as Menu;
   if(!signal?.aborted){setMenu(data);setChannels(data.channels.filter(c=>c.available).map(c=>c.id));}
  }catch{
   if(!signal?.aborted){setMenu(null);setChannels([]);}
  }finally{if(!signal?.aborted)setLoading(false);}
 }
 useEffect(()=>{
  const controller=new AbortController();void loadMenu(controller.signal);return()=>controller.abort();
 // This component is keyed by project; re-read only if that endpoint changes.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[base]);

 function prepare(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(disabled||busy||review||text.trim().length<2)return;
  if(noRoutedChannel){legacySend(event);return;}
  const selected=available.filter(c=>channels.includes(c.id)&&c.confirmation);
  if(!menu||!selected.length)return;
  setError("");setOutcomes(null);setAttempted(false);
  setReview({id:crypto.randomUUID(),issuedAt:menu.issuedAt,body:text.trim(),channels:selected});
 }
 async function confirm(){
  if(!review||sending.current||disabled)return;
  sending.current=true;setBusy(true);setAttempted(true);setError("");
  try{
   const response=await fetch(base+"/message-dispatch",{method:"POST",credentials:"same-origin",cache:"no-store",
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify({id:review.id,issuedAt:review.issuedAt,body:review.body,
     channels:review.channels.map(c=>({id:c.id,confirmation:c.confirmation}))})});
   if(response.status===409){
    setReview(null);setAttempted(false);setError("القنوات أو العناوين اتغيّرت. راجعها قبل الإرسال.");void loadMenu();return;
   }
   if(response.status===429){
    setReview(null);setAttempted(false);setError("وصلت لحد إرسال الرسائل. استنى شوية قبل المحاولة.");return;
   }
   if(response.status===401||response.status===403||response.status===404){
    setReview(null);setAttempted(false);setError("إرسال الرسالة مش متاح للجلسة أو للطلب ده.");return;
   }
   if(!response.ok)throw Error();
   const data=await response.json() as {results:Outcomes};
   setOutcomes(data.results);
   if(Object.values(data.results).includes("pending"))return;
   if(data.results.inApp==="recorded")onRecorded();
   if(data.results.inApp==="recorded"||data.results.email==="accepted")setText("");
   setReview(null);setAttempted(false);
  }catch{setError("ماقدرناش نأكد النتيجة. اضغط «تحقق من حالة الإرسال» بدل ما تبعت نسخة جديدة.");}
  finally{sending.current=false;setBusy(false);}
 }

 return <form aria-label="إرسال رسالة العميل" onSubmit={prepare} style={{flex:"0 1 auto",minHeight:0,maxHeight:"55dvh",overflow:"auto",padding:"9px 12px",borderTop:"1px solid #d9e2ed",background:"#fff",display:"grid",gap:8,overflowWrap:"anywhere"}}>
  <textarea aria-label="رد الإدارة أو طلب تأكيد العميل" placeholder="اكتب رسالة..." rows={review?1:2} maxLength={2000}
   value={text} onChange={e=>setText(e.target.value)} required minLength={2} readOnly={!!review} style={{minWidth:0,width:"100%",boxSizing:"border-box"}}/>
  {loading&&<small>جاري التحقق من قنوات العميل…</small>}
  {!review&&menu&&<fieldset style={{border:0,padding:0,margin:0,minWidth:0,display:"flex",gap:"4px 12px",flexWrap:"wrap"}}>
   <legend>القنوات</legend>
   {menu.channels.map(c=><label key={c.id} title={c.reason??undefined} style={{display:"inline-flex",alignItems:"center",gap:5}}>
    <input type="checkbox" checked={channels.includes(c.id)} disabled={!c.available||disabled}
     onChange={e=>setChannels(e.target.checked?[...channels,c.id]:channels.filter(id=>id!==c.id))}/>
    <span>{c.label}{!c.available?" (غير متاح)":""}</span>
   </label>)}
  </fieldset>}
  {!review&&menu?.channels.some(c=>!c.available)&&<small>
   {menu.channels.filter(c=>!c.available).map(c=>c.label+": "+c.reason).join(" · ")}
  </small>}
  {noRoutedChannel&&!menu&&<small>القنوات الإضافية مش متاحة هنا. تقدر ترد في المحادثة المعتادة.</small>}
  {!review&&<div>
   <button className="button button-small" type="submit" disabled={disabled||busy||loading||text.trim().length<2||(!noRoutedChannel&&!channels.length)}>
    {noRoutedChannel?"أرسل في المحادثة":"راجع الإرسال"}
   </button>
  </div>}
  {review&&<div role="group" aria-label="تأكيد قنوات الإرسال" style={{display:"grid",gap:8}}>
   <strong>الرسالة هتروح لـ:</strong>
   <ul style={{margin:0,paddingInlineStart:22}}>{review.channels.map(c=><li key={c.id}>
    {c.label}: <bdi>{c.destination}</bdi>{c.sender&&<> · من <bdi>{c.sender.email}</bdi> · {c.sender.name}</>}
    {c.subject&&<small style={{display:"block"}}>عنوان البريد: {c.subject}</small>}
   </li>)}</ul>
   <div style={{display:"flex",flexWrap:"wrap",gap:8}}>
    <button type="button" className="button button-small" disabled={disabled||busy} onClick={()=>void confirm()}>
     {busy?"جاري المعالجة…":attempted?"تحقق من حالة الإرسال":"أكد الإرسال"}
    </button>
    {!attempted&&<button type="button" className="button button-outline button-small" disabled={busy} onClick={()=>setReview(null)}>ارجع للتعديل</button>}
   </div>
  </div>}
  {error&&<p role="alert" style={{margin:0}}>{error}</p>}
  {outcomes&&<ul aria-label="نتيجة الإرسال حسب القناة" role="status" style={{margin:0,paddingInlineStart:22}}>
   {Object.entries(outcomes).map(([id,status])=><li key={id}>{names[id as ChannelId]}: {outcomeLabels[status]??outcomeLabels.unconfirmed}</li>)}
  </ul>}
 </form>;
}
