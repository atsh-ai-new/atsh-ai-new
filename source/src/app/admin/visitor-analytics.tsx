"use client";
import {useEffect,useState} from "react";
type EventRow={path:string;kind:string;label:string;active_seconds?:number;created_at:string};
type PageTime={path:string;entered:string;seconds:number;opens:number};
type VisitType="first"|"returning"|"unknown";
type Journey={visit_id:string;visitor_id:string;started:string;last_seen:string;active_seconds:number;interactions:number;pages:number;device:string;source:string;online:boolean;events:EventRow[]|null;first_seen?:string;visit_type?:VisitType;page_times?:PageTime[];last_action?:EventRow|null};
type Stats={journeys?:Journey[];journeyPagination?:{page:number;matched:number;pageSize:number;snapshot:string};online:number;daily:number;monthly:number;total:number;week:{day:string;visitors:number}[];pages:{path:string;views:number}[];sources:{label:string;visitors:number}[];devices:{label:string;visitors:number}[]};
export function VisitorAnalyticsOverview({onOpen}:{onOpen:()=>void}){
 const [counts,setCounts]=useState<{daily:number;monthly:number}|null>(null);
 const [error,setError]=useState(false);
 useEffect(()=>{
  let active=true;let busy=false;
  const load=async()=>{
   if(busy||document.visibilityState!=="visible")return;
   busy=true;
   try{
    const res=await fetch("/api/visitor/monthly-count",{cache:"no-store"});
    if(!res.ok)throw Error("Visitor counts");
    const value=await res.json();
    if(!Number.isFinite(value.daily)||!Number.isFinite(value.monthly))throw Error("Visitor counts");
    if(active){setCounts(value);setError(false);}
   }catch{if(active)setError(true);}
   finally{busy=false;}
  };
  void load();const timer=setInterval(load,60000);
  return()=>{active=false;clearInterval(timer);};
 },[]);
 return <article className="admin-stat admin-visitor-overview">
  <span>زيارات الموقع</span>
  <div className="admin-visitor-overview-values">
   <div><strong>{counts?.daily??"—"}</strong><small>اليوم</small></div>
   <div><strong>{counts?.monthly??"—"}</strong><small>الشهر</small></div>
  </div>
  {error&&<small role="status">تعذر تحديث أعداد الزوار.</small>}
  <button type="button" className="inline-add" onClick={onOpen}>افتح تحليل الزوار ←</button>
 </article>;
}
export default function VisitorAnalyticsPanel({canReadJourneys}:{canReadJourneys:boolean}){
 const [data,setData]=useState<Stats|null>(null);
 const [error,setError]=useState("");
 const [selected,setSelected]=useState("");
 const [filter,setFilter]=useState("all");
 const [device,setDevice]=useState("all");
 const [day,setDay]=useState("");
 const [visitType,setVisitType]=useState("all");
 const [page,setPage]=useState("");
 const [pagination,setPagination]=useState({number:1,snapshot:""});
 const [loading,setLoading]=useState(true);
 function clearPage(){
  setPagination({number:1,snapshot:""});setSelected("");
 }
 useEffect(()=>{
  let active=true;let busy=false;
  const load=async()=>{
   if(busy)return;busy=true;
   const query=new URLSearchParams();
   if(canReadJourneys){
    query.set("journeyLean","1");
    query.set("journeyPage",String(pagination.number));
    query.set("journeyStatus",filter);query.set("journeyDevice",device);query.set("journeyType",visitType);
    if(day)query.set("journeyDay",day);
    if(page.trim())query.set("journeyPath",page.trim());
    if(pagination.snapshot)query.set("journeySnapshot",pagination.snapshot);
    if(selected)query.set("journeyDetail",selected.split(":")[1]);
   }
   try{
    const suffix=query.size?"?"+query.toString():"";
    const r=await fetch("/api/admin/visitor-analytics"+suffix,{cache:"no-store",credentials:"same-origin"});
    if(!r.ok)throw Error(String(r.status));
    const d=await r.json();
    if(!["online","daily","monthly","total"].every(k=>typeof d[k]==="number"))throw Error("invalid");
    if(active){setData(d);setError("");}
   }catch(e){if(active)setError(e instanceof Error&&/^\d{3}$/.test(e.message)?e.message:"network");}
   finally{busy=false;if(active)setLoading(false);}
  };
  setLoading(true);
  const initial=window.setTimeout(load,page?220:0);
  const timer=pagination.snapshot?undefined:window.setInterval(load,30000);
  return()=>{active=false;window.clearTimeout(initial);window.clearInterval(timer);};
 },[canReadJourneys,device,filter,visitType,day,page,pagination,selected]);
 const detailsPage=data?.journeyPagination;
 const hasArchive=Boolean(detailsPage);
 const lastPage=detailsPage?Math.max(1,Math.min(1000,Math.ceil(detailsPage.matched/detailsPage.pageSize))):1;
 function changePage(next:number){
  if(!detailsPage)return;
  setSelected("");
  setPagination({number:next,snapshot:detailsPage.snapshot});
 }
 const duration=(n:number)=>Math.floor(n/60)+" د "+n%60+" ث";
 const time=(v:string)=>new Date(v).toLocaleString("ar-EG",{timeZone:"Africa/Cairo"});
 const labels:Record<string,string>={start_order:"بدء تكوين الطلب",order_form:"نموذج الطلب",domain_check:"فحص توفر الدومين",domain_select:"اختيار دومين",assistant:"المساعد الذكي",send:"إرسال",preview:"معاينة",domain:"دومين",next:"التالي",confirm:"تأكيد",add:"إضافة",catalog:"الأنظمة",order:"تكوين الطلب",pricing:"الأسعار",search:"بحث",button:"زر",a:"رابط",input:"اختيار",select:"قائمة",form:"نموذج"};
 const journeys=(data?.journeys||[]).filter(j=>hasArchive||((filter==="all"||(filter==="online"?j.online:!j.online))&&(device==="all"||j.device===device)&&(!day||new Intl.DateTimeFormat("sv-SE",{timeZone:"Africa/Cairo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(j.started))===day)&&(visitType==="all"||j.visit_type===visitType)&&(!page||(j.page_times??j.events??[]).some(e=>e.path.includes(page)))));
 const current=journeys.find(j=>j.visitor_id+":"+j.visit_id===selected);
 const visitLabel=(type?:VisitType)=>type==="first"?"أول زيارة":type==="returning"?"زائر راجع":"سجل الزيارة الأولى غير متاح";
 const totals=new Map<string,PageTime>();
 for(const e of current?.events??[]){
   const item=totals.get(e.path)??{path:e.path,entered:e.created_at,seconds:0,opens:0};
   item.seconds+=e.active_seconds??0;
   if(e.kind==="page")item.opens++;
   totals.set(e.path,item);
 }
 const pageTimes=current?.page_times??[...totals.values()];
 const assistantActions:Record<string,string>={assistant_open:"فتح المساعد",assistant_message_sent:"أرسل رسالة للمساعد",assistant_gpt_replied:"تلقى ردًّا من GPT",assistant_saved_replied:"تلقى ردًّا محفوظًا",assistant_fallback:"عرض المساعد ردًّا إرشاديًا بدل GPT"};
 const eventLabel=(e:EventRow)=>{
   if(e.kind==="page")return e.label==="demo_open"?"فتح المعاينة التفاعلية":"فتح الصفحة";
   if(e.kind==="scroll")return "تمرير "+e.label+"%";
   if(e.kind==="submit")return "محاولة إرسال "+(labels[e.label]||"نموذج");
   if(e.kind==="result"){
    if(Object.hasOwn(assistantActions,e.label))return assistantActions[e.label];
    const match=e.label.match(/^(.*)_(http_ok|http_error|network_error)$/);
    if(!match)return "نتيجة إجراء";
    const outcome=match[2]==="http_ok"?"الخادم ردّ بنجاح":match[2]==="network_error"?"خطأ اتصال":"الخادم ردّ بخطأ";
    return (labels[match[1]]||"إجراء")+" · "+outcome;
   }
   return "ضغط: "+(labels[e.label]||"عنصر");
 };
 const cards=[["المتصلون الآن",data?.online],["زوار اليوم",data?.daily],["زوار الشهر",data?.monthly],["إجمالي الزوار",data?.total]] as const;
 return <section className="admin-analytics-report">
 <div className="admin-content-title"><div><h2>تحليل الزوار</h2><p>ملخص الزيارات وفصل تفاصيل الرحلات عن نظرة عامة.</p></div></div>
 <div className="admin-stats">{cards.map(([label,value])=><article className="admin-stat" key={label}><span>{label}</span><strong>{value??"—"}</strong><small>{error?`تعذر التحديث (${error==="network"?"اتصال":error})`:data?"تحديث كل 30 ثانية":"جاري التحميل"}</small></article>)}</div>{data&&<details className="admin-content-card" style={{gridColumn:"1 / -1"}}><summary>تفاصيل زيارات الموقع</summary><small>تقديرات حسب المتصفح • توقيت القاهرة • الاتصال خلال 90 ثانية</small><h3>آخر 7 أيام</h3>{data.week.map(d=><div key={d.day} style={{display:"flex",gap:8,alignItems:"center",marginBlock:6}}><span>{d.day}</span><progress max={Math.max(1,...data.week.map(x=>x.visitors))} value={d.visitors} style={{flex:1}}/><b>{d.visitors}</b></div>)}<h3>أكثر الصفحات زيارة</h3>{data.pages.map(p=><p key={p.path}>{p.path} — {p.views}</p>)}<h3>مصادر الزيارات</h3>{data.sources.map(s=><p key={s.label}>{s.label} — {s.visitors}</p>)}<h3>الأجهزة</h3>{data.devices.map(s=><p key={s.label}>{s.label==="mobile"?"موبايل":"كمبيوتر"} — {s.visitors}</p>)}</details>}{canReadJourneys&&data?.journeys&&<details open className="admin-content-card" style={{gridColumn:"1 / -1"}}><summary style={{fontWeight:800,cursor:"pointer"}}>سجل رحلات الزوار ({data.journeys.length})</summary><p><small>{hasArchive?"الجلسات المرصودة خلال آخر 30 يومًا":"السجل الحالي يعرض أحدث 50 جلسة"} · حتى 200 حدث للجلسة · الوقت تقدير للنشاط على الصفحة · بتوقيت القاهرة</small></p><div style={{display:"flex",flexWrap:"wrap",gap:8,marginBlock:12}}><label>الاتصال <select value={filter} onChange={e=>{setFilter(e.target.value);clearPage();}}><option value="all">الكل</option><option value="online">نشط مؤخرًا</option><option value="offline">غير نشط</option></select></label><label>الجهاز <select value={device} onChange={e=>{setDevice(e.target.value);clearPage();}}><option value="all">الكل</option><option value="mobile">موبايل</option><option value="desktop">كمبيوتر</option></select></label><label>نوع الزيارة <select value={visitType} onChange={e=>{setVisitType(e.target.value);clearPage();}}><option value="all">الكل</option><option value="first">أول زيارة</option><option value="returning">زائر راجع</option><option value="unknown">غير متاح</option></select></label><label>التاريخ <input type="date" value={day} onChange={e=>{setDay(e.target.value);clearPage();}}/></label><label>الصفحة <input value={page} onChange={e=>{setPage(e.target.value);clearPage();}} placeholder="مسار الصفحة" maxLength={200}/></label></div><div style={{display:"grid",gap:6,maxHeight:320,overflowY:"auto"}}>{journeys.map(j=><button type="button" key={j.visitor_id+":"+j.visit_id} onClick={()=>setSelected(current===j?"":j.visitor_id+":"+j.visit_id)} aria-expanded={current===j} style={{display:"flex",flexWrap:"wrap",justifyContent:"space-between",gap:8,padding:10,border:"1px solid #dce4ef",borderRadius:8,background:current===j?"#e8f0f7":"transparent",color:"inherit",textAlign:"start"}}><strong>زائر {j.visitor_id.slice(0,8)}</strong><span>{visitLabel(j.visit_type)} · {j.device==="mobile"?"موبايل":"كمبيوتر"} · {j.pages} فتح صفحة · {j.interactions} تفاعل</span><span>{duration(j.active_seconds)} · {j.online?"نشط مؤخرًا":"غير نشط"}</span></button>)}{!loading&&!journeys.length&&<p>لا توجد زيارات مطابقة.</p>}</div>
 {detailsPage&&<div className="admin-actions">
  <button type="button" className="button button-outline button-small" disabled={loading||pagination.number<=1} onClick={()=>changePage(pagination.number-1)}>السابقة</button>
  <small>صفحة {pagination.number} من {Math.max(pagination.number,lastPage)} · {detailsPage.matched} جلسة مطابقة</small>
  <button type="button" className="button button-outline button-small" disabled={loading||pagination.number>=lastPage} onClick={()=>changePage(pagination.number+1)}>التالية</button>
  <button type="button" className="inline-add" disabled={loading} onClick={clearPage}>أحدث الجلسات</button>
 </div>}
 {current&&current.events===null&&<p role="status">{loading?"جارٍ تحميل تفاصيل الجلسة…":"تعذر تحميل تفاصيل الجلسة."}</p>}
 {current&&current.events!==null&&<section style={{marginTop:12,borderTop:"1px solid #dce4ef",paddingTop:12}}><h3>رحلة الزائر {current.visitor_id.slice(0,8)}</h3><p><small>الدخول: {time(current.started)} · آخر حدث: {time(current.last_seen)} · النشاط: {duration(current.active_seconds)}</small></p><p>{visitLabel(current.visit_type)}{current.first_seen&&<> · أول ظهور للمتصفح: {time(current.first_seen)}</>} · مصدر أول وصول: {current.source==="Direct"?"مباشر":current.source==="Other"?"أخرى":current.source}</p>{current.last_action&&<p><strong>آخر خطوة مرصودة:</strong> {eventLabel(current.last_action)} · <bdi>{current.last_action.path}</bdi> · {time(current.last_action.created_at)}</p>}<h4>الوقت النشط حسب الصفحة</h4>{pageTimes.map(p=><div key={p.path} style={{display:"flex",gap:8,alignItems:"center",flexWrap:"wrap",marginBlock:5}}><bdi style={{overflowWrap:"anywhere",flex:1}}>{p.path}</bdi><progress aria-label={"وقت النشاط في "+p.path} max={Math.max(1,...pageTimes.map(x=>x.seconds))} value={p.seconds} style={{width:"25%"}}/><small>{duration(p.seconds)} · فتح {p.opens} · {time(p.entered)}</small></div>)}<h4>التسلسل الزمني</h4><div style={{maxHeight:360,overflowY:"auto"}}>{current.events.filter(e=>e.kind!=="activity").map((e,i)=><div key={i} style={{display:"grid",gap:3,padding:8,borderBottom:"1px solid #dce4ef"}}><small>{time(e.created_at)}</small><strong style={{overflowWrap:"anywhere"}}>{e.path}</strong><span>{eventLabel(e)}</span></div>)}</div></section>}</details>}
 {data&&!canReadJourneys&&<p className="field-hint">تفاصيل الرحلات الفردية متاحة لحساب المالك فقط.</p>}
 {data&&canReadJourneys&&!Array.isArray(data.journeys)&&<p role="status">الخادم لم يرسل سجل الرحلات. أعد تحميل الصفحة للتحقق.</p>}
 </section>;
}
