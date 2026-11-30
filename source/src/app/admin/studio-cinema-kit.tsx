"use client";
import {useEffect,useRef,useState} from "react";
import {encodeArt} from "./studio-assets";
import {cinemaKitIds,cinemaKitSlots,isCinemaKitScreen,type CinemaKitId,type CinemaKitSlot,type Shot} from "./cartoon-plan";

export const cinemaKitLabels:Record<CinemaKitId,string>={
 "plinth-round":"منصّة دائرية","plinth-rect":"منصّة مستطيلة",
 "screen-phone":"موبايل ثلاثي الأبعاد","screen-desktop":"شاشة مكتب ثلاثية الأبعاد","screen-laptop":"لابتوب ثلاثي الأبعاد",
 table:"ترابيزة",shelves:"رفوف",cabinet:"خزانة",plant:"نبات ديكور",box:"صندوق عرض",
};
const slotLabels:Record<CinemaKitSlot,string>={left:"شمال",center:"وسط",right:"يمين"};
export function StudioCinemaKit({value,available,conflict,disabled,onChange}:{
 value:Shot["cinemaKit"];available:boolean;conflict:boolean;disabled:boolean;onChange:(value:Shot["cinemaKit"])=>void
}){
 const [preferred,setPreferred]=useState<CinemaKitSlot|null>(null),[working,setWorking]=useState(false),[issue,setIssue]=useState("");
 const mounted=useRef(false), uploadBlocked=useRef(false);
 useEffect(()=>{uploadBlocked.current=!available||conflict||disabled},[available,conflict,disabled]);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false};},[]);
 const devices=(value?.items??[]).filter(item=>isCinemaKitScreen(item.id));
 const target=devices.find(i=>i.slot===preferred)?.slot??value?.screen?.slot??devices[0]?.slot;
 async function loadScreen(file:File){
  if(!target||!value||!available||conflict||disabled||working)return;
  setWorking(true);setIssue("");
  try{
   const image=await encodeArt(file);
   if(mounted.current&&!uploadBlocked.current)onChange({...value,screen:{slot:target,image}});
  }catch(e){if(mounted.current)setIssue(e instanceof Error?e.message:"تعذّر قراءة الصورة.");}
  finally{if(mounted.current)setWorking(false);}
 }
 const read=(slot:CinemaKitSlot)=>value?.items?.find(x=>x.slot===slot)?.id??"";
 const select=(slot:CinemaKitSlot,id:string)=>{
  if(disabled||!available||conflict||working)return;
  if(id!==""&&!cinemaKitIds.includes(id as CinemaKitId))return;
  const others=(value?.items??[]).filter(x=>x.slot!==slot);
  if(id&&others.some(x=>x.id===id))return;
  const items=id?[...others,{id:id as CinemaKitId,slot}]:others;
  items.sort((a,b)=>cinemaKitSlots.indexOf(a.slot)-cinemaKitSlots.indexOf(b.slot));
  const current=value?.screen;
  const screen=current&&items.some(item=>item.slot===current.slot&&isCinemaKitScreen(item.id))?current:undefined;
  onChange(items.length?{stage:"sweep",lighting:value?.lighting??"neutral",world:value?.world??"soft-white",items,...(screen?{screen}:{})}:undefined);
 };
 const blocked=disabled||!available||conflict||working;
 return <section className="cartoon-placement" aria-label="مكتبة Blender للّقطة">
  <h4>مكتبة Blender للّقطة</h4>
  <p>اختياري للقطات عرض المنتجات والديكور من غير شخصيات أو حوار. اختار عنصرًا إلى ثلاثة في استوديو بخلفية منحنية. العناصر مجسّمات فعلية، مش صور ثابتة.</p>
  {conflict&&<small role="status">ابدأ بلقطة Blender فاضية، أو استخدم كاميرا ثابتة من غير شخصيات أو حوار أو خلفية مصوّرة أو عناصر 2D. النصوص المكتوبة بتفضل متاحة.</small>}
  {!available&&<small role="status">عامل مكتبة Blender مش متصل دلوقتي. الاختيارات المحفوظة مش هتتبدّل تلقائيًا.</small>}
  <div className="cartoon-grid">{cinemaKitSlots.map(slot=><label className="admin-field" key={slot}>عنصر {slotLabels[slot]}
   <select disabled={blocked} value={read(slot)} onChange={e=>select(slot,e.target.value)}>
    <option value="">من غير عنصر</option>
    {cinemaKitIds.map(id=><option key={id} value={id} disabled={value?.items?.some(x=>x.id===id&&x.slot!==slot)}>{cinemaKitLabels[id]}</option>)}
   </select>
  </label>)}</div>
  {value&&<>
   <div className="cartoon-grid">
    <label className="admin-field">إضاءة Blender<select disabled={blocked} value={value.lighting} onChange={e=>{if(!blocked&&(e.target.value==="neutral"||e.target.value==="contrast"))onChange({...value,lighting:e.target.value});}}>
     <option value="neutral">ناعمة ومحايدة</option><option value="contrast">بتباين أعلى</option>
    </select></label>
    <label className="admin-field">بيئة وانعكاسات Blender<select disabled={blocked} value={value.world} onChange={e=>{if(!blocked&&(e.target.value==="soft-white"||e.target.value==="studio-reflections"))onChange({...value,world:e.target.value});}}>
     <option value="soft-white">بيئة بيضا ناعمة</option><option value="studio-reflections">انعكاسات استوديو</option>
    </select></label>
   </div>
   <small>الشاشات مجسّمات فعلية. ممكن تحط صورة من منتجك على شاشة واحدة؛ مش بث مباشر ولا صفحة تفاعلية. للموبايل استخدم صورة رأسية عشان تملأ الشاشة.</small>
   {devices.length>0&&<div className="cartoon-grid">
    <label className="admin-field">الجهاز اللي هتظهر عليه الصورة<select disabled={blocked} value={target??""} onChange={e=>{
     const slot=devices.find(d=>d.slot===e.target.value)?.slot;
     if(!slot||blocked)return;
     setPreferred(slot);
     if(value.screen&&value.screen.slot!==slot)onChange({...value,screen:{...value.screen,slot}});
    }}>{devices.map(d=><option key={d.slot} value={d.slot}>{cinemaKitLabels[d.id]} · {slotLabels[d.slot]}</option>)}</select></label>
    <label className="admin-field">صورة المنتج على الشاشة (اختياري)<input type="file" accept="image/png,image/jpeg,image/webp" disabled={blocked||!target} onChange={e=>{const file=e.target.files?.[0];e.target.value="";if(file)void loadScreen(file);}}/></label>
   </div>}
   {working&&<small role="status">بنجهّز الصورة للشاشة…</small>}
   {issue&&<small role="alert">{issue}</small>}
   {value.screen&&<p role="status">الصورة محفوظة داخل اللقطة · {slotLabels[value.screen.slot]}. <button type="button" disabled={disabled||working} onClick={()=>{const {screen,...rest}=value;void screen;onChange(rest);}}>إزالة صورة الشاشة</button></p>}
   <button type="button" className="button button-outline" disabled={disabled||working} onClick={()=>onChange(undefined)}>إزالة مكتبة Blender من اللقطة</button>
  </>}
 </section>;
}
