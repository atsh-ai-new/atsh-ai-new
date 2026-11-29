"use client";

import {useEffect,useRef,useState} from "react";
type Contact={whatsappNumber:string;whatsappConsent:boolean};
export default function JourneyCustomerContact({projectId}:{projectId:string}){
 const [contact,setContact]=useState<Contact|null>(null),[loaded,setLoaded]=useState(false),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const active=useRef<AbortController|null>(null);
 useEffect(()=>()=>active.current?.abort(),[]);
 async function read(){
  if(active.current)return;
  const controller=new AbortController();
  active.current=controller;setBusy(true);setError("");
  try{
   const response=await fetch("/api/admin/journey/projects/"+encodeURIComponent(projectId)+"/contact-preferences",{credentials:"same-origin",cache:"no-store",signal:controller.signal});
   if(!response.ok)throw Error(response.status===401||response.status===403||response.status===404?"مش متاح لحسابك عرض بيانات التواصل للطلب ده.":"تعذر التحقق من وسيلة التواصل دلوقتي.");
   const next=(await response.json()).contact;
   if(!controller.signal.aborted){setLoaded(true);setContact(next?.whatsappConsent===true?next:null);}
  }catch(e){
   if(!controller.signal.aborted){setContact(null);setError(e instanceof Error?e.message:"تعذر فتح وسيلة التواصل.");}
  }finally{active.current=null;if(!controller.signal.aborted)setBusy(false);}
 }
 return <section aria-label="وسيلة التواصل الاختيارية للعميل" style={{padding:12,border:"1px solid #d4e2ef",borderRadius:10,marginBlock:12,minWidth:0,overflowWrap:"anywhere"}}>
  <strong>وسيلة التواصل الاختيارية للعميل</strong>
  <div><button type="button" className="button button-outline button-small" disabled={busy} onClick={()=>void read()}>{loaded?"حدّث حالة التواصل":"اعرض وسيلة التواصل"}</button></div>
  {busy&&<p role="status">جارٍ التحقق…</p>}
  {error&&<p role="alert">{error}</p>}
  {loaded&&!contact&&!error&&<p>مفيش موافقة محفوظة على واتساب للطلب ده.</p>}
  {contact&&<><p>واتساب بموافقة العميل: <bdi>{contact.whatsappNumber}</bdi></p><small style={{display:"block"}}>الرقم محفوظ، لكن إرسال واتساب من اللوحة مش متفعّل.</small></>}
 </section>;
}
