"use client";
import {useEffect,useState,useRef,type FormEvent} from "react";

type Preference={whatsappNumber:string;whatsappConsent:boolean};
type Locale="ar"|"en";
const empty:Preference={whatsappNumber:"",whatsappConsent:false};
const t=(locale:Locale,ar:string,en:string)=>locale==="en"?en:ar;

export function OptionalContactHint({locale}:{locale:Locale}){
 return <small id="optional-contact-hint" style={{fontSize:"0.875rem",display:"block",marginBlock:"0 0.75rem",color:"#4b6079"}}>{t(locale,
  "إضافة وسيلة تواصل اختيارية بتساعدنا نردّ عليك أسرع ونتابع طلبك على القناة اللي تفضّلها.",
  "Adding an optional contact method helps us reply faster and follow up on your request on your preferred channel.")}</small>;
}

export function WhatsAppPreferenceFields({value,onChange,locale,disabled=false}:{value:Preference;onChange:(data:Preference)=>void;locale:Locale;disabled?:boolean}){
 const [hydrated,setHydrated]=useState(false);
 useEffect(()=>setHydrated(true),[]);
 return <fieldset disabled={disabled||!hydrated} style={{minWidth:0,border:"1px solid #ccd9e7",padding:12,borderRadius:10,marginBlock:12}}>
  <legend>{t(locale,"واتساب (اختياري)","WhatsApp (optional)")}</legend>
  <label>{t(locale,"رقم واتساب (اختياري)","WhatsApp number (optional)")}
   <input type="tel" name="optional-whatsapp" dir="ltr" autoComplete="tel" maxLength={40} placeholder="+20 1XXXXXXXXX"
    value={value.whatsappNumber} onChange={e=>onChange({whatsappNumber:e.target.value,whatsappConsent:!!e.target.value.trim()&&value.whatsappConsent})}
    style={{display:"block",width:"100%",boxSizing:"border-box"}}/>
  </label>
  <label style={{display:"flex",gap:8,alignItems:"flex-start",marginBlock:"0.5rem",lineHeight:1.5}}>
   <input type="checkbox" style={{width:18,height:18,flexShrink:0,marginTop:2}}
    disabled={!value.whatsappNumber.trim()} checked={value.whatsappConsent} onChange={e=>onChange({...value,whatsappConsent:e.target.checked})}/>
   <span>{t(locale,"أوافق إن ATSH AI يتواصل معايا على واتساب لمتابعة طلبي. أقدر ألغي الموافقة من حسابي في أي وقت.","I agree to let ATSH AI contact me on WhatsApp about my request. I can withdraw consent in my account anytime.")}</span>
  </label>
  <small>{t(locale,"الرقم مش هيتحفظ لو ما وافقتش.","We won’t save the number without your consent.")}</small>
 </fieldset>;
}

export function ManualMessengerOption({locale}:{locale:Locale}){
 return <small style={{display:"block",marginBlock:"0.5rem"}}>
  <a href="https://m.me/61587637301618" target="_blank" rel="noopener noreferrer">{t(locale,"افتح صفحة الشركة على ماسنجر","Open the company’s Messenger")}</a>
  {" · "}{t(locale,"بتبدأ المحادثة بنفسك؛ ماسنجر مش مربوط بحسابك هنا.","Start the conversation yourself; Messenger isn’t linked to this account.")}
 </small>;
}

export default function CustomerContactPreferences({locale}:{locale:Locale}){
 const [value,setValue]=useState<Preference>(empty),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[open,setOpen]=useState(false);
 const [notice,setNotice]=useState(""),[error,setError]=useState("");
 const inFlight=useRef(false);
 const url="/api/customer/auth/contact-preferences";
 async function refresh(){
  if(inFlight.current)return;
  inFlight.current=true;setBusy(true);setError("");setNotice("");
  try{
   const response=await fetch(url,{credentials:"same-origin",cache:"no-store"});
   if(!response.ok)throw Error();
   const {contact}=await response.json();
   setValue({whatsappNumber:contact.whatsappNumber??"",whatsappConsent:contact.whatsappConsent===true});setReady(true);
  }catch{setError(t(locale,"تعذر فتح تفضيلات التواصل.","Couldn’t load contact preferences."));}
  finally{setBusy(false);inFlight.current=false;}
 }
 async function save(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(!ready||inFlight.current)return;
  inFlight.current=true;setBusy(true);setError("");setNotice("");
  try{
   const body=value.whatsappConsent?value:{whatsappConsent:false};
   const response=await fetch(url,{method:"PATCH",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
   if(response.status===400){setError(t(locale,"راجع رقم واتساب أو شيل علامة الموافقة لحذف الرقم.","Check the WhatsApp number or clear consent to remove it."));return;}
   if(!response.ok)throw Error();
   const {contact}=await response.json();
   setValue({whatsappNumber:contact.whatsappNumber??"",whatsappConsent:contact.whatsappConsent===true});
   setNotice(contact.whatsappConsent?t(locale,"تم حفظ تفضيل واتساب.","WhatsApp preference saved."):t(locale,"اتشال رقم واتساب واتلغت الموافقة.","WhatsApp number and consent removed."));
  }catch{setError(t(locale,"تعذر حفظ تفضيلات التواصل.","Couldn’t save contact preferences."));}
  finally{setBusy(false);inFlight.current=false;}
 }
 return <section aria-label={t(locale,"تفضيلات التواصل","Contact preferences")} style={{minWidth:0,padding:12,border:"1px solid #ccd9e7",borderRadius:10,background:"#fff",marginBlock:12}}>
  <button type="button" className="button button-outline" aria-expanded={open} aria-controls="customer-contact-settings" onClick={()=>{setOpen(!open);if(!open&&!ready)void refresh();}}>{t(locale,"تفضيلات التواصل","Contact preferences")}</button>
  <div id="customer-contact-settings" hidden={!open}>
  {error&&<p role="alert">{error}</p>}
  {busy&&!ready&&<p role="status">{t(locale,"جاري التحميل…","Loading…")}</p>}
  {!ready&&!busy&&error&&<button type="button" onClick={()=>void refresh()}>{t(locale,"حاول تاني","Try again")}</button>}
  {ready&&<form onSubmit={e=>void save(e)}><WhatsAppPreferenceFields value={value} onChange={setValue} locale={locale} disabled={busy}/>
   <button type="submit" className="button button-outline" disabled={busy}>{t(locale,"احفظ تفضيلات التواصل","Save contact preferences")}</button>
  </form>}
  {notice&&<p role="status">{notice}</p>}
  <ManualMessengerOption locale={locale}/>
  </div>
 </section>;
}
