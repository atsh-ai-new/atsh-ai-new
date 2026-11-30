"use client";

import {useRef,useState} from "react";

type Receipt={state:"pending"|"unconfirmed"|"published"|null;postUrl:string|null};
type Preview=Receipt&{configured:boolean;expires:number;signature:string|null;page:{id:string;name:string};
 draft:{title:string;priceText:string;checkoutUrl:string;previewUrl:string;imageUrl:string;imageIsBrand:boolean;caption:string}};
const small="button button-small button-outline";

export default function FacebookPublicationButton({kind,id,name,eligible,disabled=false}:{
 kind:"package"|"system";id:string;name:string;eligible:boolean;disabled?:boolean;
}){
 const dialog=useRef<HTMLDialogElement>(null),inFlight=useRef(false);
 const [preview,setPreview]=useState<Preview|null>(null),[confirmed,setConfirmed]=useState(false);
 const [loading,setLoading]=useState(false),[publishing,setPublishing]=useState(false),[error,setError]=useState("");
 const url="/api/admin/facebook-publication/"+kind+"/"+encodeURIComponent(id);
 async function refresh(){
  if(inFlight.current)return;
  inFlight.current=true;
  setConfirmed(false);setLoading(true);setError("");
  try{
   const response=await fetch(url,{credentials:"same-origin",cache:"no-store"});
   if(!response.ok){
    if(response.status===404)throw Error("العرض مش محفوظ كعرض منشور ومتاح للعملاء.");
    throw Error("تعذر فتح المعاينة. راجع صلاحية النشر أو اتصال المنصة.");
   }
   setPreview(await response.json());
  }catch(e){setPreview(null);setError(e instanceof Error?e.message:"تعذر فتح المعاينة.");}
  finally{setLoading(false);inFlight.current=false;}
 }
 async function publish(){
  if(!preview?.configured||!preview.signature||preview.state||!confirmed||inFlight.current)return;
  inFlight.current=true;setPublishing(true);setError("");
  try{
   const response=await fetch(url,{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({confirmed:true,expires:preview.expires,signature:preview.signature})});
   if(response.status===409||response.status===404){
    setConfirmed(false);
    throw Error("بيانات العرض اتغيّرت. حدّث المعاينة قبل ما تؤكد النشر.");
   }
   if(!response.ok)throw Error(response.status===429?"وصلت لحد النشر بالساعة.":response.status===503?"ربط الصفحة أو صورة المنشور غير جاهزة.":"تعذر تأكيد النشر؛ حدّث الحالة قبل إعادة المحاولة.");
   const result=await response.json() as Receipt;
   setPreview({...preview,...result});setConfirmed(false);
  }catch(e){setConfirmed(false);setError(e instanceof Error?e.message:"تعذر تأكيد النشر. راجع الصفحة قبل أي محاولة جديدة.");}
  finally{setPublishing(false);inFlight.current=false;}
 }
 return <>
  <button type="button" className={small} disabled={disabled||!eligible}
   title={!eligible?"النشر متاح بعد حفظ العرض منشورًا للعملاء.":undefined}
   onClick={()=>{setPreview(null);dialog.current?.showModal();void refresh();}}>انشر على فيسبوك</button>
  <dialog dir="rtl" ref={dialog} aria-label={"معاينة منشور فيسبوك: "+name}
   onCancel={e=>{if(publishing)e.preventDefault();}}
   style={{width:"min(570px, calc(100% - 24px))",maxWidth:"100%",boxSizing:"border-box",maxHeight:"90dvh",padding:16,border:"1px solid #b6c4d6",borderRadius:12,overflow:"auto",overflowWrap:"anywhere"}}>
   <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,flexWrap:"wrap"}}>
    <h3 style={{margin:0}}>معاينة منشور فيسبوك</h3>
    <button type="button" className={small} disabled={publishing} onClick={()=>dialog.current?.close()}>إغلاق</button>
   </div>
   {loading&&<p role="status">جاري تحميل بيانات العرض المنشورة…</p>}
   {error&&<p role="alert">{error}</p>}
   {preview&&<>
    <p>الوجهة: صفحة <strong>{preview.page.name}</strong> · منشور عام عادي، من غير إعلان ممول.</p>
    <img alt={"صورة معاينة "+preview.draft.title} src={preview.draft.imageUrl} style={{width:"100%",maxHeight:220,objectFit:"contain",display:"block",borderRadius:8,background:"#f0f4f7"}}/>
    {preview.draft.imageIsBrand&&<small>صورة العلامة التجارية للمنصة.</small>}
    <pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere",font:"inherit"}}>{preview.draft.caption}</pre>
    <div style={{display:"flex",flexWrap:"wrap",gap:10}}>
     <a href={preview.draft.checkoutUrl} target="_blank" rel="noopener noreferrer">الرابط الرسمي للشراء والتخصيص</a>
     {preview.draft.previewUrl!==preview.draft.checkoutUrl&&<a href={preview.draft.previewUrl} target="_blank" rel="noopener noreferrer">افتح المعاينة الرسمية</a>}
    </div>
    {!preview.configured&&<p role="status">معاينة فقط. ربط صفحة فيسبوك لسه مش متفعّل، ومفيش نشر.</p>}
    {preview.state==="published"&&<p role="status">المنشور ده اتنشر بالفعل. {preview.postUrl&&<a href={preview.postUrl} target="_blank" rel="noopener noreferrer">افتح المنشور</a>}</p>}
    {preview.state==="pending"&&<p role="status">الطلب مسجل ونتيجته قيد التحقق. حدّث الحالة قبل أي محاولة تانية.</p>}
    {preview.state==="unconfirmed"&&<p role="status">فيسبوك ما أكدش النشر. راجع الصفحة؛ إعادة نشر نفس النسخة مقفولة عشان ما تتكررش.</p>}
    {preview.configured&&!preview.state&&<label style={{display:"flex",gap:8,marginBlock:12}}>
     <input type="checkbox" checked={confirmed} disabled={publishing} onChange={e=>setConfirmed(e.target.checked)}/>
     أؤكد نشر المعاينة دي للعلن على صفحة ATSH AI.
    </label>}
   </>}
   <div style={{display:"flex",flexWrap:"wrap",gap:8,marginBlockStart:12}}>
    <button type="button" className="button button-small" disabled={!preview?.configured||!!preview.state||!confirmed||publishing||loading} onClick={()=>void publish()}>
     {publishing?"جاري التحقق والنشر…":"أكد النشر على فيسبوك"}
    </button>
    <button type="button" className={small} disabled={loading||publishing} onClick={()=>void refresh()}>حدّث المعاينة والحالة</button>
   </div>
  </dialog>
 </>;
}
