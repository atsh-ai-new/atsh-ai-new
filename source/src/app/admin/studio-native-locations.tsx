"use client";
import {useEffect,useMemo,useState} from "react";

const route="/api/admin/studio-stockroom";
type Location={id:string;title:string;category:string;asset:string;scene:string;collection:string;cameras:string[];lights:number};
type Resource={file:string;category:string;title:string;description:string};
type Catalog={categories:Record<string,string>;locations:Location[];resourceCategories:Record<string,string>;resources:Resource[]};
const search=(s:string)=>s.normalize("NFKD").toLowerCase().replace(/\p{M}/gu,"").replace(/[أإآ]/g,"ا").replace(/ى/g,"ي").trim();

export function StudioNativeLocations(){
 const [catalog,setCatalog]=useState<Catalog|null>(null),[category,setCategory]=useState("all"),[query,setQuery]=useState(""),[error,setError]=useState(""),[surface,setSurface]=useState<"places"|"tools">("places");
 useEffect(()=>{
  const request=new AbortController();
  void fetch(route+"/locations",{credentials:"include",cache:"no-store",signal:request.signal}).then(async response=>{
   if(!response.ok)throw Error([401,403].includes(response.status)?"المكتبة دي متاحة للحسابات اللي معاها صلاحية الاستوديو.":response.status===404?"أماكن التصوير لسه مش متفعّلة في الإصدار ده.":"تعذّر فتح أماكن التصوير.");
   setCatalog(await response.json());
  }).catch(e=>{if(!request.signal.aborted)setError(String(e.message??e))});
  return()=>request.abort();
 },[]);
 const entries=useMemo(()=>{
  const q=search(query);
  return catalog?.locations.filter(s=>(category==="all"||s.category===category)&&(!q||search(s.title+" "+catalog.categories[s.category]+" "+s.id.replaceAll("-"," ")).includes(q)))??[];
 },[catalog,category,query]);
 return <section dir="rtl" className="cartoon-panel" aria-label="مكتبة الإخراج السينمائي">
  <h4>مكتبة الإخراج السينمائي</h4><p>اختار المكان والأدوات المناسبة وقت الإعلان. مفيش مكان مربوط بمنتج أو نظام. الملفات القابلة للتعديل بتتفتح في Blender، مش محرك الرندر الآلي.</p>
  {error?<p role="alert">{error}</p>:!catalog?<p role="status">بنفتح مكتبة الأماكن…</p>:<>
   <nav className="cartoon-mode" aria-label="محتويات مكتبة الإخراج"><button type="button" aria-pressed={surface==="places"} onClick={()=>setSurface("places")}>أماكن التصوير</button><button type="button" aria-pressed={surface==="tools"} onClick={()=>setSurface("tools")}>معدات وحزم الإخراج</button></nav>
   {surface==="tools"?<div className="cartoon-projects">{Object.entries(catalog.resourceCategories).map(([id,label])=><section key={id}><h5>{label}</h5><ul>{catalog.resources.filter(f=>f.category===id).map(f=><li key={f.file}><a href={route+"/asset/"+encodeURIComponent(f.file)}>{f.title}</a><p>{f.description}</p></li>)}</ul></section>)}</div>:<>
   <div style={{display:"flex",flexWrap:"wrap",gap:12,marginBlock:12}}>
    <label>دَوّر على مكان <input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="مثال: عيادة أو مطعم"/></label>
    <label>القسم <select value={category} onChange={e=>setCategory(e.target.value)}><option value="all">كل الأقسام</option>{Object.entries(catalog.categories).map(([key,title])=><option key={key} value={key}>{title}</option>)}</select></label>
   </div>
   <p role="status">{entries.length} من {catalog.locations.length} مكان</p>
   {entries.length===0?<p>مفيش مكان مطابق. جرّب كلمة تانية أو اختار كل الأقسام.</p>:<div className="cartoon-projects" style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,240px),1fr))",gap:12}}>{entries.map(s=><article key={s.id} className="cartoon-panel" aria-label={s.title}>
    <small>{catalog.categories[s.category]}</small><h5>{s.title}</h5><p>{s.cameras.length} كاميرا محفوظة · {s.lights} إضاءات</p>
    <a className="button button-outline" href={route+"/asset/"+encodeURIComponent(s.asset)}>تنزيل ملف Blender</a>
    <details style={{marginBlockStart:8}}><summary>مكانه داخل الملف</summary>{s.scene&&<p>المشهد: <bdi>{s.scene}</bdi></p>}{s.collection&&<p>الإضافة: <bdi>File → Append → Collection → {s.collection}</bdi></p>}<ul>{s.cameras.map(c=><li key={c}><bdi>{c}</bdi></li>)}</ul></details>
   </article>)}</div>}</>}
  </>}
 </section>;
}
