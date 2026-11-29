"use client";

import {useEffect,useState} from "react";

export type StudioCinemaPilot={id:string;online:boolean};
type CinemaDraft={title:string;status:string;has_video:boolean;productionError?:string|null};
const base="/api/admin/content-studio";
async function privateFetch(path:string,init?:RequestInit){
 const response=await fetch(base+path,{credentials:"include",cache:"no-store",...init});
 if(!response.ok){
  const problem=await response.json().catch(()=>null);
  throw Error(problem?.error||"تعذر فتح النسخة الخاصة.");
 }
 return response;
}

export default function StudioCinemaReview({pilot}:{pilot:StudioCinemaPilot}){
 const [open,setOpen]=useState(false),[draft,setDraft]=useState<CinemaDraft|null>(null),[source,setSource]=useState(""),
       [error,setError]=useState(""),[busy,setBusy]=useState(false),[attempt,setAttempt]=useState(0);
 const path="/"+encodeURIComponent(pilot.id);
 useEffect(()=>{
  if(!open)return;
  const controller=new AbortController();
  let objectUrl="",timer:ReturnType<typeof setTimeout>|undefined;
  async function poll(){
   try{
    const result=await privateFetch(path,{signal:controller.signal});
    const {draft:current}=await result.json() as {draft:CinemaDraft};
    if(controller.signal.aborted)return;
    setDraft(current);
    if(current.status==="generating")timer=setTimeout(()=>void poll(),4000);
    else if(current.status==="video_ready"&&current.has_video){
     const video=await privateFetch(path+"/video",{signal:controller.signal});
     if(video.headers.get("Content-Type")?.split(";")[0]!=="video/mp4")throw Error("النسخة المستلمة مش فيديو صالح.");
     const data=await video.blob();
     if(controller.signal.aborted)return;
     objectUrl=URL.createObjectURL(data);
     setSource(objectUrl);
    }else if(current.productionError)setError(current.productionError==="character_cancelled"?"الإنتاج اتلغى.":"إخراج النسخة الخاصة ما اكتملش.");
   }catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:"تعذر فتح النسخة الخاصة.");}
  }
  void poll();
  return ()=>{controller.abort();clearTimeout(timer);if(objectUrl)URL.revokeObjectURL(objectUrl);};
 },[open,path,attempt]);
 async function produce(){
  if(busy||draft?.status!=="reviewed"||!pilot.online)return;
  setBusy(true);setError("");setSource("");
  try{
   await privateFetch(path+"/layered",{method:"POST",headers:{"Content-Type":"application/json"},body:"{}"});
   setDraft({...draft,status:"generating"});
   setAttempt(n=>n+1);
  }catch(e){setError(e instanceof Error?e.message:"تعذر بدء الإخراج.");}
  finally{setBusy(false);}
 }
 return <section className="admin-content-card cartoon-panel" aria-label="مراجعة سينمائية خاصة">
  <h3>مراجعة الفيلم السينمائي</h3>
  {!open?<button type="button" className="button button-outline" onClick={()=>{setOpen(true);setError("");setSource("");setDraft(null);}}>افتح النسخة الخاصة</button>:
  <>
   <p>{draft?.title||"جارٍ فتح النسخة الخاصة..."}</p>
   <p>النسخة دي للمشاهدة والتنزيل فقط. مش بتظهر في المشروعات العامة ولا بتتنشر تلقائيًا.</p>
   {error&&<p role="alert">{error}</p>}
   {draft?.status==="generating"&&<p role="status">الاستوديو بيجمع اللقطات والصوت. تقدر تقفل المراجعة وترجع لها.</p>}
   {draft?.status==="reviewed"&&!pilot.online&&<p>عامل الإخراج الخاص مش متصل دلوقتي.</p>}
   {draft?.status==="reviewed"&&<button type="button" className="button" disabled={busy||!pilot.online} onClick={()=>void produce()}>أنتج نسخة المراجعة</button>}
   {source&&<div className="cartoon-result"><video src={source} controls playsInline/><a className="button" href={source} download="ATSH-Studio-Cinema.mp4">نزّل الفيلم MP4</a></div>}
   <button type="button" className="button button-outline" disabled={busy} onClick={()=>setOpen(false)}>اقفل المراجعة</button>
  </>}
 </section>;
}
