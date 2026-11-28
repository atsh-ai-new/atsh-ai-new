"use client";
import {useEffect,useRef,useState} from "react";

const walkDirections={right:"ناحية يمين الشاشة",left:"ناحية شمال الشاشة",front:"قدام · ناحية الكاميرا",back:"ورا · بعيد عن الكاميرا"} as const;
const walkPhases={contactA:"١. أول ملامسة للأرض",passA:"٢. مرور الرجل التانية",contactB:"٣. ملامسة بالرجل التانية",passB:"٤. مرور الرجل الأولى"} as const;
const hands={right:"الإيد اليمين",left:"الإيد الشمال"} as const;
const handPhases={rest:"١. راحة",lift:"٢. رفع",gesture:"٣. تلويح",lower:"٤. نزول"} as const;
export type Frames<D extends string,P extends string>=Partial<Record<D,Partial<Record<P,string>>>>;
export type WalkCycles=Frames<keyof typeof walkDirections,keyof typeof walkPhases>;
export type HandCycles=Frames<keyof typeof hands,keyof typeof handPhases>;
type Props<D extends string,P extends string>={
 value:Frames<D,P>;onEdit:(next:Frames<D,P>)=>void;
 encode:(file:File)=>Promise<string>;onError:(message:string)=>void;nour?:boolean;standing?:string;
};
type SequenceProps<D extends string,P extends string>=Props<D,P>&{
 directions:Record<D,string>;phases:Record<P,string>;label:string;asset:string;directionLabel:string;curatedPrefix?:string
};
export function WalkLibrary(props:Props<keyof typeof walkDirections,keyof typeof walkPhases>){
 return <SequenceLibrary {...props} directions={walkDirections} phases={walkPhases} label="المشي" directionLabel="اتجاهات المشي" asset="walk"/>;
}
// Compare the saved standing art, not the name; a custom character with the
// same name must never be offered someone else's hand frames.
const verifiedHandAssets:Record<string,string>={
  "9e2e66ef6d63ed3b5460d21b47983186f0ec7061ac793afac3261f45641e6f6b": "karim",
  "6fdf5dc5d4fdd7d31ed9dd9789482cb703861d970b2c566ec8aea13b4b1daa1e": "hala",
  "54df3c0b2794aa2f0bd10f662e6e17441e8e8e7802169a0f1c4086d038d85d1b": "adam",
  "9b1721e1988e33da2844feb454397a5e6e10a0d3e0d45cbd8bc2657b7bb1fc8c": "salma"
};
export function HandLibrary(props:Props<keyof typeof hands,keyof typeof handPhases>){
 const [verified,setVerified]=useState<{standing:string;pack:string}>();
 useEffect(()=>{
  const standing=props.standing;if(!standing||!globalThis.crypto?.subtle)return;
  let current=true;
  void crypto.subtle.digest("SHA-256",new TextEncoder().encode(standing)).then(raw=>{
   if(!current)return;
   const hash=Array.from(new Uint8Array(raw),v=>v.toString(16).padStart(2,"0")).join("");
   const pack=verifiedHandAssets[hash];setVerified(pack?{standing,pack}:undefined);
  }).catch(()=>{if(current)setVerified(undefined);});
  return()=>{current=false;};
 },[props.standing]);
 const prefix=verified&&verified.standing===props.standing?verified.pack+"-hands-13":undefined;
 return <SequenceLibrary {...props} directions={hands} phases={handPhases} label="حركة الإيدين" directionLabel="الإيد في الحركة" asset="hands" curatedPrefix={prefix}/>;
}
function SequenceLibrary<D extends string,P extends string>({value,onEdit,encode,onError,nour=false,directions,phases,label,asset,directionLabel,curatedPrefix}:SequenceProps<D,P>){
 const prefix=curatedPrefix||(nour?"nour-"+asset+"-09":undefined);
 const directionKeys=Object.keys(directions) as D[],phaseKeys=Object.keys(phases) as P[];
 const [direction,setDirection]=useState<D>(directionKeys[0]),[phase,setPhase]=useState<P>(phaseKeys[0]);
 const [loading,setLoading]=useState(false),[playing,setPlaying]=useState(false);
 const alive=useRef(true);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false};},[]);
 const current=value[direction]||({} as Partial<Record<P,string>>),ready=phaseKeys.every(k=>Boolean(current[k]));
 const image=current[phase],hasGaps=directionKeys.some(d=>phaseKeys.some(p=>!value[d]?.[p]));
 useEffect(()=>{
  if(!playing||!ready)return;
  const steps=Object.keys(phases) as P[];
  const timer=window.setInterval(()=>setPhase(p=>steps[(steps.indexOf(p)+1)%steps.length]),210);
  return()=>window.clearInterval(timer);
 },[playing,ready,direction,phases]);
 function mergeFrame(d:D,p:P,image?:string,next:Frames<D,P>=value){
  const updated={...next};
  const frames:Partial<Record<P,string>>={...(updated[d]||{})};
  if(image)frames[p]=image;else delete frames[p];
  if(Object.keys(frames).length)updated[d]=frames;else delete updated[d];
  return updated;
 }
 async function work(fn:()=>Promise<Frames<D,P>>){
  setLoading(true);
  try{const next=await fn();if(alive.current)onEdit(next);}
  catch(e){if(alive.current)onError(e instanceof Error?e.message:String(e));}
  finally{if(alive.current)setLoading(false);}
 }
 async function fetchFrame(d:D,p:P){
  if(!prefix)throw Error("مفيش صور جاهزة للشخصية دي.");
  const name=prefix+"-"+d+"-"+p+".webp";
  const r=await fetch("/studio-library/"+name,{cache:"force-cache"});
  if(!r.ok)throw Error("صورة الحركة مش متاحة دلوقتي.");
  const blob=await r.blob();
  if(blob.type!=="image/webp"||!blob.size||blob.size>184320)throw Error("صيغة الصورة غير صالحة.");
  const result=await new Promise<string>((resolve,reject)=>{
   const reader=new FileReader();
   reader.onerror=()=>reject(Error("تعذر قراءة الصورة."));
   reader.onload=()=>resolve(String(reader.result).split(",")[1]);reader.readAsDataURL(blob);
  });
  return result;
 }
 return <section className="cartoon-panel" style={{gridColumn:"1 / -1"}}>
  <h4>{label} · صور مستقلة</h4>
  <p>أربع مراحل للجسم كامل. تقدر تفتح أو تستبدل أي مرحلة لوحدها. العرض المتتابع هنا لمراجعة الصور، مش إنتاج الفيديو.</p>
  {prefix&&hasGaps&&<button type="button" className="button button-outline" disabled={loading||playing} onClick={()=>void work(async()=>{
   let next=value;
   for(const d of directionKeys)for(const p of phaseKeys)if(!next[d]?.[p])next=mergeFrame(d,p,await fetchFrame(d,p),next);
   return next;
  })}>{loading?"جارٍ تجهيز الصور":"أضف الصور الجاهزة للمراحل الفاضية"}</button>}
  <nav aria-label={directionLabel} className="cartoon-mode">
   {directionKeys.map(d=><button type="button" key={d} className={direction===d?"active":""} disabled={loading} aria-pressed={direction===d}
    onClick={()=>{setDirection(d);setPhase(phaseKeys[0]);setPlaying(false);}}>{directions[d]} · {phaseKeys.filter(k=>value[d]?.[k]).length}/4</button>)}
  </nav>
  <nav aria-label={"مراحل "+label} className="cartoon-mode">
   {phaseKeys.map(k=><button type="button" key={k} aria-pressed={phase===k} className={phase===k?"active":""} disabled={loading}
    onClick={()=>{setPhase(k);setPlaying(false);}}>{phases[k]}{current[k]?" ✓":""}</button>)}
  </nav>
  <article className="cartoon-placement">
   <strong>{directions[direction]} · {phases[phase]}</strong>
   {image?<img src={"data:image/webp;base64,"+image} alt={directions[direction]+" · "+phases[phase]} style={{display:"block",margin:"8px auto",height:270,maxWidth:"100%",objectFit:"contain",background:"#e8eef1",borderRadius:8}}/>:<p>المرحلة دي مفيهاش صورة لسه.</p>}
   <div className="cartoon-actions">
    {ready&&<button type="button" className="button button-outline" disabled={loading} onClick={()=>setPlaying(v=>!v)}>{playing?"وقف التتابع":"اعرض التتابع"}</button>}
    {image&&<a className="button button-outline" href={"data:image/webp;base64,"+image} download={asset+"-"+direction+"-"+phase+".webp"}>نزّل الصورة</a>}
    {image&&<button type="button" className="button button-outline" disabled={loading||playing} onClick={()=>onEdit(mergeFrame(direction,phase))}>إزالة الصورة</button>}
   </div>
   <label className="admin-field">{image?"استبدل الصورة":"ارفع صورة المرحلة"}<input type="file" accept="image/png,image/jpeg,image/webp" disabled={loading||playing} onChange={e=>{
    const file=e.target.files?.[0];e.target.value="";if(file)void work(async()=>mergeFrame(direction,phase,await encode(file)));
   }}/></label>
   {prefix&&!image&&<button type="button" className="button button-outline" disabled={loading||playing} onClick={()=>void work(async()=>mergeFrame(direction,phase,await fetchFrame(direction,phase)))}>استخدم الصورة الجاهزة للمرحلة</button>}
  </article>
 </section>;
}
