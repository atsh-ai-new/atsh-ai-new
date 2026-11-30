"use client";

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import { siteCopyDefaults } from "@/lib/site-copy";
import { siteCopyEn } from "@/lib/site-copy-en";
import { isolatedDemoHtml, MAX_DEMO_HTML_BYTES, MAX_DEMO_PAGE_BYTES } from "@/lib/sector-catalog";
import { createPagePreviewUrl } from "@/lib/page-preview";
import { NewsTickerPositionEditor } from "./news-ticker-position-editor";
import { normalizeNewsTickerPosition,type NewsTickerPosition } from "@/lib/news-ticker-position";

import {normalizeCatalogSectors,resolvePlacement,type CatalogSector} from "@/lib/catalog-sectors";
import {HOME_SYSTEM_SLOT_COUNT,homeSystemSlots,homeSystemVisibility} from "@/lib/home-system-slots";
function EditCard({title,children,className="",bodyClassName=""}:{title:ReactNode;children:ReactNode;className?:string;bodyClassName?:string}){
  return <details data-cms-fold className={["cms-edit-fold",className].filter(Boolean).join(" ")}>
    <summary className="cms-edit-fold-label"><span>{title}</span><span aria-hidden="true" className="cms-edit-fold-chevron">⌄</span></summary>
    <div className={["cms-edit-fold-body",bodyClassName].filter(Boolean).join(" ")}>{children}</div>
  </details>;
}

type FeaturedOption={slug:string;name:string;sectorId:string;subcategoryId:string};
function FeaturedSystemPicker({value,options,sectors,disabledIds,onChange}:{value:string;options:FeaturedOption[];sectors:CatalogSector[];disabledIds:string[];onChange:(slug:string)=>void}){
 const selected=options.find(x=>x.slug===value);
 const [sector,setSector]=useState(selected?.sectorId||"");
 const [sub,setSub]=useState(selected?.subcategoryId||"");
 useEffect(()=>{if(selected){setSector(selected.sectorId);setSub(selected.subcategoryId);}},[selected?.sectorId,selected?.subcategoryId,value]);
 const current=sectors.find(x=>x.id===sector);
 const matches=options.filter(x=>x.sectorId===sector&&x.subcategoryId===sub);
 return <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",gap:8}}>
 <label className="admin-field">القطاع الرئيسي<select value={sector} onChange={e=>{setSector(e.target.value);setSub("");}}><option value="">اختر القطاع</option>{sectors.filter(x=>x.isPublished).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
 <label className="admin-field">التخصص الفرعي<select value={sub} disabled={!current} onChange={e=>setSub(e.target.value)}><option value="">اختر التخصص</option>{current?.subcategories.filter(x=>x.isPublished).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}{current&&options.some(x=>x.sectorId===sector&&x.subcategoryId==="general")&&<option value="general">عام</option>}</select></label>
 <label className="admin-field">النظام<select value={matches.some(x=>x.slug===value)?value:""} disabled={!sub} onChange={e=>onChange(e.target.value)}><option value="">اختر النظام</option>{matches.map(x=><option key={x.slug} value={x.slug} disabled={disabledIds.includes(x.slug)}>{x.name}</option>)}</select></label>
 <div><small>{selected?"المعين حاليًا: "+selected.name:"لا يوجد نظام معين"}</small></div></div>;
}

type PageRecord = { slug: string; locale: string; content: Record<string, unknown>; is_published: boolean; updated_at?: string };
type CMSCard = { id: string; title: string; description: string; imageUrl: string; href: string; linkLabel: string; icon?: string };
type CMSSection = { id: string; eyebrow: string; title: string; body: string; titleFontSize?: number; bodyFontSize?: number; layout: "text" | "cards"; backgroundColor: string; textColor: string; columns: number; align: "right" | "center"; isVisible: boolean; cards: CMSCard[] };
type Project = { id: string; title: string; client: string; category: string; description: string; imageUrl: string; projectUrl: string; isPublished: boolean; sortOrder: number };

const defaultBenefits = [1, 2, 3, 4].map((n) => ({ id: `benefit-${n}`, title: siteCopyDefaults[`benefit${n}Title`], description: siteCopyDefaults[`benefit${n}Description`], imageUrl: "", href: "", linkLabel: "", icon: String(n).padStart(2, "0") }));
const defaultSteps = [1, 2, 3].map((n) => ({ id: `step-${n}`, title: siteCopyDefaults[`step${n}Title`], description: siteCopyDefaults[`step${n}Description`], imageUrl: "", href: "", linkLabel: "", icon: String(n).padStart(2, "0") }));
const defaultFaq = [1, 2, 3, 4, 5].map((n) => ({ id: `faq-${n}`, title: siteCopyDefaults[`faq${n}Question`], description: siteCopyDefaults[`faq${n}Answer`], imageUrl: "", href: "", linkLabel: "" }));
const defaultHeroTrust = [1,2,3].map((n) => ({ id: `hero-trust-${n}`, title: siteCopyDefaults[`heroTrust${n}`], description: "", imageUrl: "", href: "", linkLabel: "" }));
const newId = () => globalThis.crypto?.randomUUID?.() ?? `item-${Date.now()}-${Math.random().toString(16).slice(2)}`;
const asRecord = (value: unknown): Record<string, unknown> => value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
const asString = (value: unknown, fallback = "") => typeof value === "string" ? value : fallback;
const normalizeCard = (value: unknown, index: number): CMSCard => {
  const item = asRecord(value);
  return { id: asString(item.id, `card-${index + 1}`), title: asString(item.title), description: asString(item.description), imageUrl: asString(item.imageUrl), href: asString(item.href), linkLabel: asString(item.linkLabel), icon: asString(item.icon) };
};
const normalizeProject = (value: unknown, index: number): Project => {
  const item = asRecord(value);
  return { id: asString(item.id, `work-${index + 1}`), title: asString(item.title), client: asString(item.client), category: asString(item.category), description: asString(item.description), imageUrl: asString(item.imageUrl), projectUrl: asString(item.projectUrl), isPublished: item.isPublished !== false, sortOrder: typeof item.sortOrder === "number" ? item.sortOrder : index * 10 };
};

async function adminApi(path: string, init?: RequestInit) {
  const response = await fetch(`/api/admin/${path}`, { ...init, credentials: "include", cache: "no-store", headers: { ...(init?.body && !(init.body instanceof Blob) ? { "Content-Type": "application/json" } : {}), ...init?.headers } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || data.error || "تعذر تنفيذ العملية.");
  return data as Record<string, any>;
}

export default function ContentManager({ initialSlug = "home", onSaved, logoEditor, heroImageEditor }: { initialSlug?: string; onSaved?: () => Promise<unknown> | void; logoEditor?: React.ReactNode; heroImageEditor?: React.ReactNode }) {
  const editCards = useRef<HTMLDivElement>(null);
  function collapseCards() {
    editCards.current?.querySelectorAll<HTMLDetailsElement>("details[data-cms-fold][open]").forEach(card => { card.open=false; });
  }
  const [featuredOptions,setFeaturedOptions]=useState<FeaturedOption[]>([]);
  const [featuredSectors,setFeaturedSectors]=useState<CatalogSector[]>([]);
  useEffect(()=>{void fetch("/api/site-content/catalog?locale=ar&metadata=1",{cache:"no-store"}).then(r=>r.ok?r.json():null).then(data=>{const items=data?.page?.content?.items;const sectors=normalizeCatalogSectors(data?.page?.content?.sectors);setFeaturedSectors(sectors);if(Array.isArray(items))setFeaturedOptions(items.flatMap(x=>{if(!x||typeof x.slug!=="string"||typeof x.name!=="string"||x.published===false||x.archived)return [];const p=resolvePlacement(x,sectors);return p.sector?.isPublished&&p.subcategory?.isPublished!==false?[{slug:x.slug,name:x.name,sectorId:p.sector.id,subcategoryId:p.subcategory?.id||"general"}]:[];}));}).catch(()=>{});},[]);
  const [pages, setPages] = useState<PageRecord[]>([]);
  const [activeSlug, setActiveSlug] = useState("home");
  const [activeLocale,setActiveLocale]=useState<"ar"|"en">("ar");
  const [draft, setDraft] = useState<PageRecord | null>(null);
  const [arabicHomeReference, setArabicHomeReference] = useState<Record<string, unknown> | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const [workspaceTab,setWorkspaceTab]=useState<"edit"|"preview">("edit");
  const [previewUrl,setPreviewUrl]=useState("");
  const [previewDevice,setPreviewDevice]=useState<"desktop"|"mobile">("desktop");
  const [showCreatePage,setShowCreatePage]=useState(false);
  const [newSlug, setNewSlug] = useState("");
  const [projectDraft, setProjectDraft] = useState<Project>({ id: "", title: "", client: "", category: "", description: "", imageUrl: "", projectUrl: "", isPublished: false, sortOrder: 0 });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const load = async (preferredSlug = activeSlug,preferredLocale:"ar"|"en"=activeLocale) => {
    const result = await adminApi("pages");
    const nextPages = (result.pages ?? []) as PageRecord[];
    const savedDrafts = (result.drafts ?? []) as Array<{slug:string;locale:string;content:Record<string,unknown>}>;
    setPages(nextPages);
    setArabicHomeReference(nextPages.find(item=>item.slug==="home"&&item.locale==="ar")?.content ?? null);
    const selected=nextPages.find(item=>item.slug===preferredSlug&&item.locale===preferredLocale);
    if(selected){const privateDraft=savedDrafts.find(item=>item.slug===selected.slug&&item.locale===selected.locale);setActiveSlug(selected.slug);setDraft(privateDraft?{...selected,content:privateDraft.content}:selected);}
    else {const privateDraft=savedDrafts.find(item=>item.slug===preferredSlug&&item.locale===preferredLocale);setActiveSlug(preferredSlug);setDraft({slug:preferredSlug,locale:preferredLocale,content:privateDraft?.content??(preferredSlug==="home"?(preferredLocale==="en"?{...siteCopyEn}:{...siteCopyDefaults}):{title:"",description:"",sections:[]}),is_published:false});}
  };

  useEffect(() => { setActiveSlug(initialSlug); load(initialSlug).catch((reason) => setError(reason instanceof Error ? reason.message : "تعذر تحميل الصفحات.")); }, [initialSlug]);

  const selectedLabel = useMemo(() => activeSlug === "home" ? "الرئيسية" : activeSlug === "works" ? "سجل الأعمال" : `/${activeSlug}`, [activeSlug]);
  const updateContent = (key: string, value: unknown) => setDraft((current) => current ? { ...current, content: { ...current.content, [key]: value } } : current);
  const updateSection = (id: string, patch: Partial<CMSSection>) => {
    const sections = Array.isArray(draft?.content.sections) ? draft.content.sections.map((item) => asRecord(item) as unknown as CMSSection) : [];
    updateContent("sections", sections.map((section) => section.id === id ? { ...section, ...patch } : section));
  };
  const uploadImage = async (event: ChangeEvent<HTMLInputElement>, onUploaded: (url: string) => void) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await adminApi("media", { method: "POST", body: file, headers: { "Content-Type": file.type, "X-File-Name": encodeURIComponent(file.name) } });
      onUploaded(result.media.url as string);
      setNotice("تم رفع الصورة وحفظها على خادم المنصة.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "تعذر رفع الصورة."); }
    finally { setBusy(false); event.target.value = ""; }
  };

  const [featuredPreview,setFeaturedPreview]=useState("");
  const [loadedFeatured,setLoadedFeatured]=useState<{slug:string;html:string}|null>(null);
  const previewFeatured=async(slug:string,entry:Record<string,unknown>)=>{if(featuredPreview===slug){setFeaturedPreview("");return;}try{let html=asString(entry.html);if(!html&&entry.assetId){const data=await adminApi("demo-assets/"+entry.assetId);html=asString(data.html);}setLoadedFeatured({slug,html});setFeaturedPreview(slug);}catch(e){setError(e instanceof Error?e.message:"تعذر تحميل الملف");}};
  const uploadFeaturedHtml=async(event:ChangeEvent<HTMLInputElement>,slug:string)=>{
    const input=event.currentTarget,file=input.files?.[0];input.value="";
    if(!file)return;
    setError("");setNotice("");
    if(!/\.html?$/i.test(file.name)||!file.size||file.size>MAX_DEMO_HTML_BYTES){setError("اختر ملف HTML مستقلًا حتى 10 ميجابايت.");return;}
    setBusy(true);
    try{const result=await adminApi("demo-assets",{method:"POST",body:file,headers:{"Content-Type":"application/octet-stream"}});
      if(!/^[a-f0-9]{64}$/.test(result.assetId??""))throw Error("تعذر رفع الملف");
      setLoadedFeatured(null);setFeaturedPreview("");
      setDraft(current=>{if(!current)return current;const ids=Array.isArray(current.content.featuredSystemSlugs)?current.content.featuredSystemSlugs:featuredOptions.slice(0,4).map(x=>x.slug);const files=Object.fromEntries(Object.entries(asRecord(current.content.featuredSystemHtml)).filter(([key])=>ids.includes(key)));return {...current,content:{...current.content,featuredSystemHtml:{...files,[slug]:{assetId:result.assetId,available:true,name:file.name.slice(0,255)}}}};});
      setNotice("تم تجهيز ملف الرئيسية فقط. اضغط حفظ ونشر بطاقات الرئيسية لتفعيله.");
    }catch(e){setError(e instanceof Error?e.message:"تعذر قراءة الملف");}finally{setBusy(false);}
  };
  const previewPage = () => { if(!draft)return;setPreviewUrl(createPagePreviewUrl({slug:draft.slug,locale:draft.locale==="en"?"en":"ar",content:draft.content}));setWorkspaceTab("preview"); };
  const digestHtml=async(html:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(html)))).map(b=>b.toString(16).padStart(2,"0")).join("");
  const featuredRefs=async(content:Record<string,unknown>)=>Object.fromEntries(await Promise.all(Object.entries(asRecord(content.featuredSystemHtml)).map(async ([key,value])=>{const e=asRecord(value);return [key,{name:e.name,assetId:typeof e.html==="string"?await digestHtml(e.html):e.assetId,available:true}]})));
  const canonicalContent = (value:unknown):string => JSON.stringify(value,(_key,item)=>item&&typeof item==="object"&&!Array.isArray(item)?Object.fromEntries(Object.keys(item).sort().map(key=>[key,item[key]])):item);
  const publishFeatured=async()=>{
    if(!draft||draft.slug!=="home"||draft.locale!=="ar")return;
    const slugs=(Array.isArray(draft.content.featuredSystemSlugs)?draft.content.featuredSystemSlugs:featuredOptions.slice(0,4).map(x=>x.slug)) as string[];
    const files=Object.fromEntries(Object.entries(asRecord(draft.content.featuredSystemHtml)).filter(([key])=>slugs.includes(key)));
    setBusy(true);setError("");setNotice("");
    try{
      await adminApi("home-featured",{method:"PATCH",body:JSON.stringify({slugs,files})});
      const response=await fetch("/api/site-content/home?locale=ar&metadata=1",{cache:"no-store"});
      const data=response.ok?await response.json():null;
      const content=data?.page?.content;
      if(!content||canonicalContent(content.featuredSystemSlugs)!==canonicalContent(slugs)||canonicalContent(Object.keys(asRecord(content.featuredSystemHtml)).sort())!==canonicalContent(Object.keys(files).sort()))throw Error("لم تتطابق البطاقات مع النسخة العامة بعد النشر.");
      const expected=await featuredRefs({featuredSystemHtml:files});
      if(canonicalContent(content.featuredSystemHtml)!==canonicalContent(expected))throw Error("لم تتطابق معرفات الملفات المنشورة");
      for(const [slug,entry] of Object.entries(files)){if(typeof asRecord(entry).html!=="string")continue;const check=await fetch("/api/site-content/home?demo="+encodeURIComponent(slug),{cache:"no-store"});const result=check.ok?await check.json():null;if(result?.html!==asRecord(entry).html)throw Error("لم يتطابق الملف المنشور: "+slug);}
      setDraft(current=>current?{...current,content:{...current.content,featuredSystemSlugs:slugs,featuredSystemHtml:expected}}:current);
      setArabicHomeReference(content);
      setNotice("تم نشر بطاقات الرئيسية والتحقق من الملفات عبر الموقع العام باللغتين.");
    }catch(e){setError(e instanceof Error?e.message:"تعذر نشر ملفات الرئيسية.");}finally{setBusy(false);}
  };
  const savePage = async (publish=false) => {
    if (!draft)return;
    if(draft.slug==="home"&&new Blob([JSON.stringify(draft.content)]).size>MAX_DEMO_PAGE_BYTES){setError("حجم محتوى الرئيسية تجاوز الحد المسموح؛ استخدم ملفات أصغر.");return;}
    setBusy(true);setError("");setNotice("");
    try {
      if(publish){
        const saved=await adminApi(`pages/${draft.slug}`,{method:"PATCH",body:JSON.stringify({locale:draft.locale||"ar",content:draft.content,isPublished:true,...(draft.slug==="home"?{syncMarketing:true}:{})})});
        // Re-read the persisted page instead of assuming the write reached the intended locale.
        const verified = await adminApi("pages");
        const published = (verified.pages ?? [] as PageRecord[]).find((item:PageRecord)=>item.slug===draft.slug&&item.locale===(draft.locale||"ar")) as PageRecord|undefined;
        if(!published?.is_published||canonicalContent(published.content)!==canonicalContent(draft.content.featuredSystemHtml?{...draft.content,featuredSystemHtml:await featuredRefs(draft.content)}:draft.content)){
          throw new Error("تم إرسال التعديل، لكن بيانات الصفحة المحفوظة لا تطابق التعديل. تحقق من قاعدة البيانات قبل إعادة النشر.");
        }
        setDraft(current=>current?{...current,is_published:true}:current);
        setNotice(saved.marketingSynced?"تم حفظ الصفحة ومزامنة ترجمة النصوص التسويقية باللغتين.":"تم حفظ الصفحة والتحقق من محتواها المنشور في قاعدة البيانات.");
      }else{
        await adminApi(`page-drafts/${draft.slug}`,{method:"PUT",body:JSON.stringify({locale:draft.locale||"ar",content:draft.content})});
        setNotice("تم حفظ المسودة فقط، دون تغيير الصفحة المنشورة.");
      }
      await onSaved?.();
    }catch(reason){setError(reason instanceof Error?reason.message:"تعذر حفظ الصفحة.");}
    finally{setBusy(false);}
  };
  const unpublishPage = async () => {
    if(!draft||["home","catalog"].includes(draft.slug)||!window.confirm("إلغاء نشر الصفحة الآن وإزالتها من الموقع العام وخريطة البحث؟"))return;
    setBusy(true);setError("");setNotice("");
    try {
      const response=await adminApi("pages");
      const live=(response.pages??[]).find((x:PageRecord)=>x.slug===draft.slug&&x.locale===draft.locale) as PageRecord|undefined;
      if(!live?.is_published)return;
      await adminApi(`pages/${live.slug}`,{method:"PATCH",body:JSON.stringify({locale:live.locale,content:live.content,isPublished:false,...(live.updated_at?{expectedUpdatedAt:live.updated_at}:{})})});
      const verified=await adminApi("pages");
      if(!verified.pages?.some((x:PageRecord)=>x.slug===live.slug&&x.locale===live.locale&&!x.is_published))throw new Error("تعذر التحقق من إلغاء نشر الصفحة.");
      setDraft(current=>current?{...current,is_published:false}:current);setNotice("تم إلغاء نشر الصفحة، وتلقائيًا لن تظهر في خريطة الموقع.");
      await onSaved?.();
    }catch(reason){setError(reason instanceof Error?reason.message:"تعذر إلغاء النشر.");}
    finally{setBusy(false);}
  };
  const createPage = async (event: FormEvent) => {
    event.preventDefault();
    const slug = newSlug.trim().toLowerCase();
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || ["admin", "api", "works", "home"].includes(slug)) { setError("استخدم رابطًا إنجليزيًا بسيطًا مثل about أو our-services؛ /works محفوظ لسجل الأعمال."); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      const content = { title: newTitle.trim(), description: "", sections: [] };
      await adminApi(`pages/${slug}`, { method: "PATCH", body: JSON.stringify({ locale: activeLocale, content, isPublished: false }) });
      setNewTitle(""); setNewSlug(""); await load(slug,activeLocale); setNotice("تم إنشاء الصفحة كمسودة. أضف أقسامها ثم فعّل النشر.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "تعذر إنشاء الصفحة."); }
    finally { setBusy(false); }
  };

  const addSection = () => {
    if (!draft) return;
    const sections = Array.isArray(draft.content.sections) ? draft.content.sections.map((item) => asRecord(item) as unknown as CMSSection) : [];
    updateContent("sections", [...sections, { id: newId(), eyebrow: "", title: "قسم جديد", body: "", layout: "text", backgroundColor: "#ffffff", textColor: "#26313f", columns: 3, align: "right", isVisible: true, cards: [] } satisfies CMSSection]);
  };
  const moveSection = (id: string, direction: -1 | 1) => {
    const sections = Array.isArray(draft?.content.sections) ? draft.content.sections.map((item) => asRecord(item) as unknown as CMSSection) : [];
    const index = sections.findIndex((item) => item.id === id), target = index + direction;
    if (index < 0 || target < 0 || target >= sections.length) return;
    [sections[index], sections[target]] = [sections[target], sections[index]];
    updateContent("sections", sections);
  };
  const addBlockCard = (section: CMSSection) => updateSection(section.id, { cards: [...(section.cards ?? []), { id: newId(), title: "بطاقة جديدة", description: "", imageUrl: "", href: "", linkLabel: "" }] });
  const updateBlockCard = (section: CMSSection, id: string, patch: Partial<CMSCard>) => updateSection(section.id, { cards: (section.cards ?? []).map((item) => item.id === id ? { ...item, ...patch } : item) });

  const updateProject = (id: string, patch: Partial<Project>) => {
    const projects = (Array.isArray(draft?.content.projects) ? draft.content.projects : []).map(normalizeProject);
    updateContent("projects", projects.map((item) => item.id === id ? { ...item, ...patch } : item));
  };
  const addProject = (event: FormEvent) => {
    event.preventDefault();
    if (!draft || !projectDraft.title.trim()) return;
    const projects = (Array.isArray(draft.content.projects) ? draft.content.projects : []).map(normalizeProject);
    updateContent("projects", [...projects, { ...projectDraft, id: newId(), sortOrder: projects.length * 10 }]);
    setProjectDraft({ id: "", title: "", client: "", category: "", description: "", imageUrl: "", projectUrl: "", isPublished: false, sortOrder: 0 });
    setNotice("أضيف العمل إلى مسودة الصفحة. احفظ الصفحة لتثبيته.");
  };
  const removeProject = (id: string) => updateContent("projects", (Array.isArray(draft?.content.projects) ? draft.content.projects : []).map(normalizeProject).filter((item) => item.id !== id));

  const homeCollection=(key:string,fallback:CMSCard[]):CMSCard[]=>Array.isArray(draft?.content[key])?(draft?.content[key] as unknown[]).map(normalizeCard):activeLocale==="en"?fallback.map(item=>{const match=/^(benefit|step|faq|hero-trust|trust)-(\d+)$/.exec(item.id||"");if(!match)return item;const kind=match[1],num=match[2];const titleKey=kind==="faq"?"faq"+num+"Question":kind==="hero-trust"?"heroTrust"+num:kind==="trust"?"trust"+num:kind+num+"Title";const descriptionKey=kind==="faq"?"faq"+num+"Answer":kind+num+"Description";return {...item,title:siteCopyEn[titleKey]||item.title,description:siteCopyEn[descriptionKey]||item.description};}):fallback;
  // The published Arabic page is the source of truth for which English card editors remain relevant.
  const visibleHomeCollection = (key:string,fallback:CMSCard[]):CMSCard[] => {
    const items=homeCollection(key,fallback);
    const reference=arabicHomeReference?.[key];
    if(activeLocale!=="en" || !Array.isArray(reference))return items;
    const visibleIds=new Set(reference.filter((item):item is CMSCard=>!!item && typeof item==="object" && typeof item.id==="string" && !!item.title?.trim()).map(item=>item.id));
    return items.filter(item=>!item.id || visibleIds.has(item.id));
  };
  const updateHomeCollection = (key: string, values: CMSCard[]) => updateContent(key, values);

  if (!draft) return <section className="admin-content-card"><p>جارٍ تحميل الصفحات…</p>{error && <p className="error-message">{error}</p>}</section>;
  const sections = Array.isArray(draft.content.sections) ? draft.content.sections.map((item) => asRecord(item) as unknown as CMSSection) : [];
  const quarterSections: CMSSection[] = sections.slice(0,4);
  const projects = (Array.isArray(draft.content.projects) ? draft.content.projects : []).map(normalizeProject);

  return <div className="cms-workspace">
    {error && <div className="error-message" role="alert">{error}</div>}{notice && <div className="success-message" role="status">{notice}</div>}
    <section className="admin-content-card">
      <div className="admin-content-title"><div><h2>صفحات المنصة</h2><p>الصفحة المحددة الآن: {selectedLabel}. كل تعديل يحفظ على قاعدة البيانات مع سجل تدقيق.</p></div></div>
      <div className="admin-actions"><button type="button" className="button button-small" onClick={()=>setShowCreatePage(true)}>إنشاء صفحة</button><button type="button" className="button button-outline button-small" onClick={()=>setShowCreatePage(false)}>صفحات المنصة</button></div>
      <div className="cms-toolbar">
        <label className="admin-field">لغة المحتوى<select value={activeLocale} onChange={event=>{const next=event.target.value==="en"?"en":"ar";setActiveLocale(next);setWorkspaceTab("edit");setPreviewUrl("");void load(activeSlug,next);setError("");setNotice("");}}><option value="ar">العربية · RTL</option><option value="en">English · LTR</option></select></label>
        <label className="admin-field">اختر الصفحة<select value={activeSlug} onChange={(event) => { const slug = event.target.value; setActiveSlug(slug); setWorkspaceTab("edit"); setPreviewUrl(""); void load(slug,activeLocale); setError(""); setNotice(""); }}>
          {Array.from(new Set([...pages.map(item=>item.slug),"home"])).map(slug=>({slug,is_published:pages.some(item=>item.slug===slug&&item.locale===activeLocale&&item.is_published)})).map((item) => <option key={item.slug} value={item.slug}>{item.slug === "home" ? "الرئيسية" : item.slug === "works" ? "سجل الأعمال" : `/${item.slug}`}{item.is_published ? " · منشورة" : " · مسودة"}</option>)}
        </select></label>
        <span className="status-chip">{draft.is_published?"الصفحة منشورة للزوار":"الصفحة غير منشورة"}</span>{draft.is_published&&!["home","catalog"].includes(draft.slug)&&<button type="button" className="button button-outline button-small" disabled={busy} onClick={()=>void unpublishPage()}>إلغاء النشر</button>}
        <button className="button button-small" disabled={busy} onClick={() => void savePage(false)}>حفظ المسودة</button>
        <button type="button" className="inline-add" onClick={previewPage}>معاينة الصفحة ↗</button>
      </div>
    </section>

    <nav role="tablist" aria-label="تعديل ومعاينة الصفحة" className="admin-actions"><button type="button" role="tab" aria-selected={workspaceTab==="edit"} className={workspaceTab==="edit"?"button":"button button-outline"} onClick={()=>setWorkspaceTab("edit")}>تعديل</button><button type="button" role="tab" aria-selected={workspaceTab==="preview"} className={workspaceTab==="preview"?"button":"button button-outline"} onClick={previewPage}>معاينة</button></nav>
    {workspaceTab==="preview" ? <section className="admin-content-card cms-preview-panel" aria-label="المعاينة الحية للصفحة"><div className="admin-content-title"><div><h2>المعاينة الحية — {selectedLabel}</h2><p>مسودة خاصة داخل لوحة الإدارة، لا تُنشر للزوار.</p></div><div className="admin-actions"><button type="button" className="button button-outline button-small" onClick={()=>setWorkspaceTab("edit")}>رجوع للتعديل</button><button type="button" className="button button-outline button-small" aria-pressed={previewDevice==="desktop"} onClick={()=>setPreviewDevice("desktop")}>كمبيوتر</button><button type="button" className="button button-outline button-small" aria-pressed={previewDevice==="mobile"} onClick={()=>setPreviewDevice("mobile")}>موبايل</button><button type="button" className="button button-small" onClick={previewPage}>تحديث المعاينة</button><button type="button" className="button button-outline button-small" disabled={busy} onClick={()=>void savePage(false)}>حفظ فقط</button><button type="button" className="button button-small" disabled={busy} onClick={()=>void savePage(true)}>حفظ ونشر</button></div></div>{previewUrl ? <div style={{display:"flex",justifyContent:"center",width:"100%",overflowX:"auto",background:"#e8edf2",padding:"12px 0"}}><iframe key={previewUrl} title={`معاينة ${selectedLabel}`} src={previewUrl} sandbox="allow-scripts allow-same-origin" style={{display:"block",width:previewDevice==="mobile"?390:"100%",maxWidth:"100%",height:"min(78vh,900px)",minHeight:480,flexShrink:0,border:"1px solid #d8dde5",borderRadius:12,background:"#fff"}} /></div> : <p>اضغط معاينة لعرض الصفحة.</p>}</section> : <>
    <div className="admin-actions"><button type="button" className="button button-outline button-small" onClick={collapseCards}>طي كل بطاقات التعديل</button></div>
    <div className="cms-edit-cards" ref={editCards} key={draft.slug+":"+draft.locale}>
    <EditCard className="admin-content-card" title="بيانات محركات البحث (اختياري)"><p>تظهر البيانات عند نشر هذه النسخة اللغوية. الحقول الفارغة تستخدم عنوان ووصف الصفحة تلقائيًا.</p><label className="admin-field">عنوان نتائج البحث<input maxLength={65} value={asString(draft.content.seoTitle)} onChange={event=>updateContent("seoTitle",event.target.value)}/></label><label className="admin-field">وصف نتائج البحث<textarea rows={2} maxLength={160} value={asString(draft.content.seoDescription)} onChange={event=>updateContent("seoDescription",event.target.value)}/></label><label className="admin-field">رابط صورة المشاركة العامة<input maxLength={1024} value={asString(draft.content.seoImageUrl)} onChange={event=>updateContent("seoImageUrl",event.target.value)}/></label></EditCard>
    {activeSlug === "home" ? <>
<EditCard className="admin-content-card" title="١ — الهيدر والشعار">{logoEditor}<p>روابط التواصل من إعدادات المنصة.</p></EditCard>
      {(()=>{const defaults={enabled:false,text:"",url:"",speed:25,background:"#ffffff",color:"#14243C",position:"top" as NewsTickerPosition};const ticker={...defaults,...(draft.content.newsTicker&&typeof draft.content.newsTicker==="object"?draft.content.newsTicker:{})} as typeof defaults;const patch=(p:Partial<typeof defaults>&{bubbles?:{text:string;visible:boolean}[]})=>updateContent("newsTicker",{...ticker,...p});const stored=(ticker as typeof defaults&{bubbles?:{text:string;visible:boolean}[]}).bubbles;const initial=activeLocale==="ar"?["ATSH AI","برمجة احترافية","حلول ذكية","أسعار تناسب طموحك","أنظمة جاهزة لكل المجالات","معانا فكرتك تبقى مشروع رقمي متكامل"]:["ATSH AI","Professional development","Smart solutions","Prices that match your ambitions","Ready-made systems for every industry","Turn your idea into a complete digital project"];const bubbles=Array.isArray(stored)?stored:(ticker.text.trim()?ticker.text.split(/\r?\n|\s*[✦•|،]\s*|\s+[—–]\s+/).map(text=>text.trim()).filter(Boolean):initial).map(text=>({text,visible:true}));const saveBubbles=(next:typeof bubbles)=>patch({bubbles:next,text:next.filter(b=>b.visible&&b.text.trim()).map(b=>b.text.trim()).join("\n")});return <EditCard className="admin-content-card" title="شريط الأخبار والإعلانات المتحرك"><p>إعدادات مستقلة لكل لغة. احفظ وانشر الصفحة لتفعيل التغييرات.</p><label className="admin-field"><span>إظهار الشريط</span><input type="checkbox" checked={ticker.enabled} onChange={e=>patch({enabled:e.target.checked})}/></label><div><h3>فقاعات الأخبار</h3>{bubbles.map((b,i)=><div key={i} style={{display:"flex",flexWrap:"wrap",alignItems:"center",gap:8,marginBottom:8}}><label className="admin-field" style={{flex:"1 1 220px"}}>الفقاعة {i+1}<input value={b.text} onChange={e=>saveBubbles(bubbles.map((x,j)=>j===i?{...x,text:e.target.value}:x))}/></label><label><input type="checkbox" checked={b.visible} onChange={e=>saveBubbles(bubbles.map((x,j)=>j===i?{...x,visible:e.target.checked}:x))}/> إظهار</label>{[-1,1].map(delta=><button key={delta} type="button" className="button button-outline" disabled={i+delta<0||i+delta>=bubbles.length} onClick={()=>{const next=[...bubbles];[next[i],next[i+delta]]=[next[i+delta],next[i]];saveBubbles(next);}}>{delta<0?"↑":"↓"}</button>)}<button type="button" className="button button-outline" onClick={()=>saveBubbles(bubbles.filter((_,j)=>j!==i))}>حذف</button></div>)}<button type="button" className="button button-outline" onClick={()=>saveBubbles([...bubbles,{text:"",visible:true}])}>إضافة فقاعة</button><button type="button" className="button button-outline" onClick={()=>saveBubbles(initial.map(text=>({text,visible:true})))}>استعادة النصوص الافتراضية</button></div><label className="admin-field">رابط الإعلان (اختياري)<input value={ticker.url} placeholder="/catalog" onChange={e=>patch({url:e.target.value})}/></label><label className="admin-field">مدة الحركة بالثواني (الأقل أسرع)<input type="number" min={8} max={90} value={ticker.speed} onChange={e=>patch({speed:Number(e.target.value)})}/></label><NewsTickerPositionEditor position={normalizeNewsTickerPosition(ticker.position)} text={ticker.text} onChange={position=>patch({position})} onPreview={previewPage}/><p>خلفية بيضاء وخط كحلي — تنسيق ثابت.</p><div style={{background:"#ffffff",color:"#14243C",padding:8,textAlign:"center",overflowWrap:"anywhere"}}>{ticker.text||"معاينة شريط الأخبار"}</div></EditCard>;})()}
<EditCard className="admin-content-card" title="٣ — الواجهة الرئيسية">{[["marketingHeroTitle","العنوان الرئيسي"],["marketingHeroSubtitle","الوصف الرئيسي"],["heroDescription","وصف إضافي"],["ctaText","اسم زر كوّن طلبك"]].map(([key,label])=><label key={key} className="admin-field">{label}<textarea rows={2} value={asString(draft.content[key],(activeLocale==="en"?siteCopyEn:siteCopyDefaults)[key]??"")} onChange={e=>updateContent(key,e.target.value)}/></label>)}        <label className="admin-field">رابط زر كوّن طلبك<input value={asString(draft.content.heroOrderHref,"#packages")} onChange={e=>updateContent("heroOrderHref",e.target.value)} placeholder="#packages أو /صفحة"/></label><label className="admin-field">اسم زر أنظمة مخصصة<input value={asString(draft.content.heroSystemsLabel,activeLocale==="en"?"Custom systems":"أنظمة مخصصة")} onChange={e=>updateContent("heroSystemsLabel",e.target.value)}/></label><label className="admin-field">رابط زر أنظمة مخصصة<input value={asString(draft.content.heroSystemsHref,activeLocale==="en"?"/en/catalog":"/catalog")} onChange={e=>updateContent("heroSystemsHref",e.target.value)} placeholder="/catalog"/></label><p className="field-hint">استخدم مسارًا داخليًا يبدأ بـ / أو رابط قسم يبدأ بـ # أو رابط HTTP/HTTPS كاملًا. الرابط غير الصالح يعيد الزر إلى وجهته الافتراضية.</p><HomeCardCollection title="رسائل الثقة أعلى الواجهة" value={visibleHomeCollection("heroTrustItems", defaultHeroTrust)} onChange={(value) => updateHomeCollection("heroTrustItems", value)} /></EditCard>
<EditCard className="admin-content-card" title="٤ — الصورة الرئيسية وبطاقة تقدير السعر">{heroImageEditor}<h3>البطاقة الصغيرة أمام الصورة</h3><label className="check-row"><input type="checkbox" checked={draft.content.heroEstimateVisible!=="false"} onChange={e=>updateContent("heroEstimateVisible",String(e.target.checked))}/> إظهار بطاقة التقدير</label><p>أسعار توضيحية للبطاقة فقط، لا تغير أسعار الطلبات الفعلية. اترك سعر الباقة فارغًا لاستخدام سعر المنتج. سعر الاستضافة السنوية (12 شهرًا) يُقرأ تلقائيًا من محرك الإضافات.</p>{[["heroEstimatePackagePrice","سعر الباقة",""],["heroEstimateIdentityPrice","سعر الهوية","3500"]].map(([key,label,fallback])=><label className="admin-field" key={key}>{label}<input type="number" min="0" step="0.01" value={asString(draft.content[key],fallback)} onChange={e=>updateContent(key,e.target.value)}/></label>)}<label className="admin-field">اسم الباقة في البطاقة (اختياري)<input value={asString(draft.content.heroEstimatePackageName,"")} onChange={e=>updateContent("heroEstimatePackageName",e.target.value)}/></label>{[["heroImageAlt","وصف الصورة"],["heroBrandLine","عبارة الصورة"],["heroPriceLabel","عنوان التقدير"],["priceSummaryPackageFallback","اسم الباقة الاحتياطي"],["heroIdentityLine","الهوية البصرية"],["heroHostingLine","الاستضافة"],["yearUnit","وحدة السنة"],["heroTotalLabel","الإجمالي"],["heroPriceFootnote","ملاحظة التقدير"]].map(([key,label])=><label key={key} className="admin-field">{label}<textarea rows={2} value={asString(draft.content[key],(activeLocale==="en"?siteCopyEn:siteCopyDefaults)[key]??"")} onChange={e=>updateContent(key,e.target.value)}/></label>)}</EditCard>
<EditCard className="admin-content-card" title="٥ — شريط المزايا الأربع">        <div className="cms-list-editor"><h3>شريط المزايا السريع</h3>{visibleHomeCollection("trustItems", [1,2,3,4].map((n) => ({ id: `trust-${n}`, title: siteCopyDefaults[`trust${n}`], description: "", imageUrl: "", href: "", linkLabel: "" }))).map((item, index, list) => <div className="cms-inline-card" key={item.id}><input aria-label="نص الميزة" value={item.title} onChange={(event) => updateHomeCollection("trustItems", list.map((row, rowIndex) => rowIndex === index ? { ...row, title: event.target.value } : row))} /><button type="button" className="inline-add" onClick={() => updateHomeCollection("trustItems", list.filter((_, rowIndex) => rowIndex !== index))}>حذف</button></div>)}<button type="button" className="inline-add" onClick={() => updateHomeCollection("trustItems", [...visibleHomeCollection("trustItems", [1,2,3,4].map((n) => ({ id: `trust-${n}`, title: siteCopyDefaults[`trust${n}`], description: "", imageUrl: "", href: "", linkLabel: "" }))), { id: newId(), title: "ميزة جديدة", description: "", imageUrl: "", href: "", linkLabel: "" }])}>+ إضافة ميزة</button></div></EditCard>
      <EditCard className="admin-content-card" title="أقسام إضافية للرئيسية"><div className="admin-content-title"><div><p>أضف أقسام نصية أو شبكات بطاقات قابلة للتنسيق، ورتبها أو أخفها دون حذف بياناتها.</p></div><button type="button" className="inline-add" onClick={addSection}>+ قسم جديد</button></div>{sections.length ? sections.map((section, index) => <SectionEditor key={section.id} section={section} index={index} count={sections.length} onChange={(patch) => updateSection(section.id, patch)} onMove={(direction) => moveSection(section.id, direction)} onDelete={() => updateContent("sections", sections.filter((item) => item.id !== section.id))} onAddCard={() => addBlockCard(section)} onCardChange={(id, patch) => updateBlockCard(section, id, patch)} onCardDelete={(id) => updateSection(section.id, { cards: section.cards.filter((card) => card.id !== id) })} onUpload={(event, callback) => void uploadImage(event, callback)} busy={busy} />) : <p className="field-hint">لم تتم إضافة أقسام إضافية بعد. الأقسام الحالية تظل كما هي.</p>}</EditCard>
<EditCard className="admin-content-card" title="الباقات">{[["packagesKicker","العنوان الصغير"],["packagesTitle","عنوان الباقات"],["packagesDescription","وصف الباقات"],["featuredBadge","الأكثر اختياراً"],["packagePricePrefix","بادئة السعر"],["packagePriceFootnote","ملاحظة السعر"],["customQuoteLabel","عرض مخصص"],["customQuoteDescription","وصف العرض المخصص"]].map(([key,label])=><label key={key} className="admin-field">{label}<textarea rows={2} value={asString(draft.content[key],(activeLocale==="en"?siteCopyEn:siteCopyDefaults)[key]??"")} onChange={e=>updateContent(key,e.target.value)}/></label>)}<p>بطاقات الباقات وأسعارها ومزاياها تُعدّل من تبويب المنتجات.</p></EditCard>
      <EditCard className="admin-content-card" title="الأنظمة"><p>تحكم في عناوين المعرض والرئيسية، واختيار بطاقات الأنظمة وترتيبها وإظهارها وملفات معاينتها من مكان واحد.</p>
<section className="cms-systems-section" aria-label="عنوان معرض الأنظمة المخصصة"><h3>عنوان معرض الأنظمة المخصصة</h3><p>يظهر في صفحة المعرض. اترك أي حقل فارغًا لإخفائه، ثم احفظ وانشر الصفحة.</p>{[["galleryHeading","عنوان المعرض"],["galleryDescription","وصف المعرض"]].map(([key,label])=><label key={key} className="admin-field">{label}<textarea rows={2} value={asString(draft.content[key],(activeLocale==="en"?siteCopyEn:siteCopyDefaults)[key]??"")} onChange={e=>updateContent(key,e.target.value)}/></label>)}</section>
      <section className="cms-systems-section" aria-label="عنوان الأنظمة المميزة في الرئيسية"><h3>عنوان الأنظمة المميزة في الرئيسية</h3><label className="admin-field">عنوان قسم الأنظمة الجاهزة للمعاينة<input value={asString(draft.content.featuredSystemsHeading,(activeLocale==="en"?siteCopyEn:siteCopyDefaults).featuredSystemsHeading)} onChange={e=>updateContent("featuredSystemsHeading",e.target.value)}/></label><p>اترك العنوان فارغًا لإخفائه، ثم احفظ وانشر الرئيسية.</p></section>
      {activeLocale==="ar"&&<section className="cms-systems-section" aria-label="الأنظمة بجوار الباقات — ٦ مداخل قابلة للتحكم"><h3>الأنظمة بجوار الباقات — ٦ مداخل قابلة للتحكم</h3><p>احتفظ بالنظامين الحاليين وأضف أربعة أنظمة من النظام المخصص المنشور. كل بطاقة مستقلة في الاختيار والإظهار والترتيب. الإعدادات مشتركة بين اللغتين، واحفظ وانشر الصفحة لتطبيقها.</p>{(()=>{const ids=homeSystemSlots(draft.content,featuredOptions);const flags=homeSystemVisibility(draft.content);const apply=(nextIds:string[],nextFlags:boolean[])=>setDraft(current=>current?{...current,content:{...current.content,packageSystemSlugs:nextIds,packageSystemVisibility:nextFlags}}:current);return Array.from({length:HOME_SYSTEM_SLOT_COUNT},(_,i)=><div key={i} style={{border:"1px solid #dce4ef",borderRadius:12,padding:14,marginBlock:10}}><div style={{display:"flex",gap:8,alignItems:"center",flexWrap:"wrap"}}><strong>النظام {i+1}{i>=2?" — إضافي":""}</strong>{[-1,1].map(delta=><button key={delta} type="button" className="button button-outline button-small" aria-label={delta<0?"تحريك لأعلى":"تحريك لأسفل"} disabled={i+delta<0||i+delta>=HOME_SYSTEM_SLOT_COUNT} onClick={()=>{const a=[...ids],b=[...flags];[a[i],a[i+delta]]=[a[i+delta],a[i]];[b[i],b[i+delta]]=[b[i+delta],b[i]];apply(a,b);}}>{delta<0?"↑":"↓"}</button>)}<button type="button" className="button button-outline button-small" onClick={()=>apply(ids.map((id,j)=>j===i?"":id),flags)}>إزالة التعيين</button></div><label className="admin-field" style={{display:"flex",alignItems:"center",gap:8}}><input type="checkbox" role="switch" checked={flags[i]} onChange={e=>apply(ids,flags.map((flag,j)=>j===i?e.target.checked:flag))}/>إظهار البطاقة في الرئيسية</label><FeaturedSystemPicker value={ids[i]||""} options={featuredOptions} sectors={featuredSectors} disabledIds={ids.filter((_,j)=>j!==i)} onChange={value=>apply(ids.map((id,j)=>j===i?value:id),flags)}/></div>);})()}</section>}
      {activeLocale==="ar"&&<section className="cms-systems-section" aria-label="الأنظمة المميزة في الرئيسية"><h3>الأنظمة المميزة في الرئيسية</h3><p>اختر حتى أربعة أنظمة، وارفع لكل نظام ملف HTML مستقلًا للرئيسية فقط. المعرض لا يتغير. الاختيارات مشتركة بين اللغتين.</p><button type="button" className="button" disabled={busy} onClick={()=>void publishFeatured()}>حفظ ونشر بطاقات الرئيسية</button>{Array.from({length:4},(_,i)=>{const ids=Array.isArray(draft.content.featuredSystemSlugs)?draft.content.featuredSystemSlugs as string[]:featuredOptions.slice(0,4).map(x=>x.slug);const slug=ids[i]||"";const files=asRecord(draft.content.featuredSystemHtml);const entry=asRecord(files[slug]);const html=asString(entry.html)||(loadedFeatured?.slug===slug?loadedFeatured.html:"");return <EditCard className="cms-edit-fold-nested" key={i} title={featuredOptions.find(item=>item.slug===slug)?.name||("البطاقة "+(i+1))}><div><label className="admin-field" style={{display:"flex",alignItems:"center",gap:8}}><input type="checkbox" role="switch" checked={!Array.isArray(draft.content.featuredSystemVisibility)||draft.content.featuredSystemVisibility[i]!==false} onChange={e=>{const flags=draft.content.featuredSystemVisibility;updateContent("featuredSystemVisibility",Array.from({length:4},(_,j)=>j===i?e.target.checked:!Array.isArray(flags)||flags[j]!==false));}}/>إظهار البطاقة في الرئيسية</label><FeaturedSystemPicker value={ids[i]||""} options={featuredOptions} sectors={featuredSectors} disabledIds={ids.filter((_,j)=>j!==i)} onChange={value=>{const next=Array.from({length:4},(_,j)=>ids[j]||"");next[i]=value;updateContent("featuredSystemSlugs",next);}}/></div>{slug&&<><label className="admin-field">ملف HTML الخاص بالرئيسية<input type="file" accept=".html,.htm,text/html" disabled={busy} onChange={e=>void uploadFeaturedHtml(e,slug)}/><small>{asString(entry.name)||"المعاينة المدمجة الافتراضية"}</small></label>{(html||entry.assetId)&&<div className="admin-actions"><button type="button" className="button button-outline" onClick={()=>void previewFeatured(slug,entry)}>معاينة الملف</button><button type="button" className="button" disabled={busy} onClick={()=>void publishFeatured()}>حفظ ونشر الملف والبطاقات</button><button type="button" className="button button-outline" onClick={()=>{const next={...files};delete next[slug];updateContent("featuredSystemHtml",next);setFeaturedPreview("");}}>إزالة الملف</button></div>}{html&&featuredPreview===slug&&<iframe title="معاينة ملف الرئيسية" srcDoc={isolatedDemoHtml(html)} sandbox="allow-scripts allow-modals" referrerPolicy="no-referrer" style={{width:"100%",height:420,border:0}}/>}</>}</EditCard>;})}</section>}
      </EditCard>
<EditCard className="admin-content-card" title="٨ — الأسئلة الشائعة">{[["faqKicker","العنوان الصغير"],["faqTitle","العنوان"],["faqDescription","الوصف"]].map(([key,label])=><label key={key} className="admin-field">{label}<textarea rows={2} value={asString(draft.content[key],(activeLocale==="en"?siteCopyEn:siteCopyDefaults)[key]??"")} onChange={e=>updateContent(key,e.target.value)}/></label>)}        <HomeCardCollection title="الأسئلة الشائعة" value={visibleHomeCollection("faqEntries", defaultFaq)} onChange={(value) => updateHomeCollection("faqEntries", value)} secondLabel="الإجابة" /></EditCard>
<EditCard className="admin-content-card" title="٩ — البطاقة الختامية">{[["finalKicker","العنوان الصغير"],["finalTitle","العنوان"],["finalDescription","الوصف"],["finalCta","نص الزر"]].map(([key,label])=><label key={key} className="admin-field">{label}<textarea rows={2} value={asString(draft.content[key],(activeLocale==="en"?siteCopyEn:siteCopyDefaults)[key]??"")} onChange={e=>updateContent(key,e.target.value)}/></label>)}</EditCard>
<EditCard className="admin-content-card" title="محتويات أخرى وغير معروضة في الرئيسية الحالية">        <HomeCardCollection title="بطاقات المزايا" value={visibleHomeCollection("benefitCards", defaultBenefits)} onChange={(value) => updateHomeCollection("benefitCards", value)} />        <HomeCardCollection title="بطاقات مراحل العمل" value={visibleHomeCollection("processCards", defaultSteps)} onChange={(value) => updateHomeCollection("processCards", value)} />      <EditCard className="admin-content-card" title="الرسائل التسويقية للرئيسية والأنظمة المخصصة"><p>عند الحفظ والنشر، تُترجم هذه النصوص تلقائيًا إلى اللغة الأخرى.</p>{[["marketingCatalogTitle","عنوان تسويقي للأنظمة المخصصة"],["marketingCatalogBenefit1","ميزة الأنظمة 1"],["marketingCatalogBenefit2","ميزة الأنظمة 2"],["marketingCatalogBenefit3","ميزة الأنظمة 3"],["marketingCatalogBenefit4","ميزة الأنظمة 4"],["marketingCatalogBenefit5","ميزة الأنظمة 5"],["marketingCatalogBenefit6","ميزة الأنظمة 6"]].map(([key,label])=><label key={key} className="admin-field">{label}<textarea rows={2} value={asString(draft.content[key],(activeLocale==="en"?siteCopyEn:siteCopyDefaults)[key]??"")} onChange={e=>updateContent(key,e.target.value)}/></label>)}</EditCard>{[["configuratorKicker","عنوان التخصيص الصغير"],["configuratorTitle","عنوان التخصيص"],["configuratorDescription","وصف التخصيص"]].map(([key,label])=><label key={key} className="admin-field">{label}<textarea rows={2} value={asString(draft.content[key],(activeLocale==="en"?siteCopyEn:siteCopyDefaults)[key]??"")} onChange={e=>updateContent(key,e.target.value)}/></label>)}</EditCard>
</> : activeSlug === "works" ? <>
      <EditCard className="admin-content-card" title="سجل الأعمال السابقة"><div className="admin-content-title"><div><p>أضف الأعمال عندما تكون جاهزًا. العمل غير منشور افتراضيًا حتى تختار نشره.</p></div><span className="status-chip">{projects.length} عمل</span></div>
        <label className="admin-field">عنوان الصفحة<input value={asString(draft.content.title, "سجل الأعمال")} onChange={(event) => updateContent("title", event.target.value)} /></label>
        <label className="admin-field">وصف الصفحة<textarea rows={2} value={asString(draft.content.description)} onChange={(event) => updateContent("description", event.target.value)} /></label>
        <form className="cms-project-form" onSubmit={addProject}>
          <h3>إضافة عمل</h3>
          <label className="admin-field">اسم العمل<input required value={projectDraft.title} onChange={(event) => setProjectDraft({ ...projectDraft, title: event.target.value })} /></label>
          <label className="admin-field">العميل أو الجهة<input value={projectDraft.client} onChange={(event) => setProjectDraft({ ...projectDraft, client: event.target.value })} /></label>
          <label className="admin-field">التصنيف<input placeholder="موقع، متجر، تطبيق…" value={projectDraft.category} onChange={(event) => setProjectDraft({ ...projectDraft, category: event.target.value })} /></label>
          <label className="admin-field">رابط صورة الغلاف<input type="url" value={projectDraft.imageUrl} onChange={(event) => setProjectDraft({ ...projectDraft, imageUrl: event.target.value })} /><input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => void uploadImage(event, (url) => setProjectDraft((current) => ({ ...current, imageUrl: url })))} /></label>
          <label className="admin-field">رابط المشروع<input type="url" value={projectDraft.projectUrl} onChange={(event) => setProjectDraft({ ...projectDraft, projectUrl: event.target.value })} /></label>
          <label className="admin-field cms-full">وصف العمل<textarea rows={3} value={projectDraft.description} onChange={(event) => setProjectDraft({ ...projectDraft, description: event.target.value })} /></label>
          <button className="button" disabled={busy}>إضافة إلى السجل</button>
        </form>
        {projects.map((project) => <article className="cms-project-row" key={project.id}>
          <div className="cms-project-cover">{project.imageUrl ? <img src={project.imageUrl} alt="" /> : <span>معاينة الصورة</span>}</div>
          <div className="cms-project-fields">
            <label className="admin-field">اسم العمل<input value={project.title} onChange={(event) => updateProject(project.id, { title: event.target.value })} /></label>
            <label className="admin-field">العميل<input value={project.client} onChange={(event) => updateProject(project.id, { client: event.target.value })} /></label>
            <label className="admin-field">التصنيف<input value={project.category} onChange={(event) => updateProject(project.id, { category: event.target.value })} /></label>
            <label className="admin-field">رابط الصورة<input value={project.imageUrl} onChange={(event) => updateProject(project.id, { imageUrl: event.target.value })} /><input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => void uploadImage(event, (url) => updateProject(project.id, { imageUrl: url }))} /></label>
            <label className="admin-field">رابط المشروع<input value={project.projectUrl} onChange={(event) => updateProject(project.id, { projectUrl: event.target.value })} /></label>
            <label className="admin-field">الوصف<textarea rows={2} value={project.description} onChange={(event) => updateProject(project.id, { description: event.target.value })} /></label>
            <label className="admin-field">الترتيب<input type="number" value={project.sortOrder} onChange={(event) => updateProject(project.id, { sortOrder: Number(event.target.value) })} /></label>
            <label className="check-row"><input type="checkbox" checked={project.isPublished} onChange={(event) => updateProject(project.id, { isPublished: event.target.checked })} /> منشور للزوار</label>
            <button type="button" className="inline-add" onClick={() => removeProject(project.id)}>حذف من المسودة</button>
          </div>
        </article>)}
        {!projects.length && <div className="cms-empty">الصفحة جاهزة. أضف أول عمل من النموذج أعلاه عندما ترغب في عرضه.</div>}
      </EditCard>
    </> : <>
      <EditCard className="admin-content-card" title="بيانات الصفحة"><div className="admin-content-title"><div><p>عدّل العنوان والوصف، ثم أضف الأقسام والبطاقات ورتبها حسب رغبتك.</p></div></div>
        <label className="admin-field">عنوان الصفحة<input value={asString(draft.content.title)} onChange={(event) => updateContent("title", event.target.value)} /></label>
        <label className="admin-field">وصف الصفحة<textarea rows={3} value={asString(draft.content.description)} onChange={(event) => updateContent("description", event.target.value)} /></label>
      </EditCard>
      <EditCard className="admin-content-card" title="أقسام الصفحة"><div className="admin-content-title"><div><p>يمكن لكل قسم أن يكون نصًا أو شبكة بطاقات مع صور وألوان مستقلة.</p></div><button type="button" className="inline-add" onClick={addSection}>+ إضافة قسم</button></div>{sections.map((section, index) => <SectionEditor key={section.id} section={section} index={index} count={sections.length} onChange={(patch) => updateSection(section.id, patch)} onMove={(direction) => moveSection(section.id, direction)} onDelete={() => updateContent("sections", sections.filter((item) => item.id !== section.id))} onAddCard={() => addBlockCard(section)} onCardChange={(id, patch) => updateBlockCard(section, id, patch)} onCardDelete={(id) => updateSection(section.id, { cards: section.cards.filter((card) => card.id !== id) })} onUpload={(event, callback) => void uploadImage(event, callback)} busy={busy} />)}{!sections.length && <p className="cms-empty">أضف القسم الأول، وستظهر معاينته للزوار بعد النشر.</p>}</EditCard>
    </>}

    </div>
    </>}
    {showCreatePage && <section className="admin-content-card"><div className="admin-content-title"><div><h2>إنشاء صفحة جديدة</h2><p>تبقى الصفحة مسودة حتى تفعّل نشرها. رابط الصفحة يكون مثل atsh-ai.com/about.</p></div></div><form className="cms-create-form" onSubmit={createPage}><label className="admin-field">اسم الصفحة<input required maxLength={120} value={newTitle} onChange={(event) => setNewTitle(event.target.value)} /></label><label className="admin-field">جزء الرابط بالإنجليزية<input required maxLength={80} pattern="[a-z0-9]+(?:-[a-z0-9]+)*" placeholder="about-us" value={newSlug} onChange={(event) => setNewSlug(event.target.value.toLowerCase())} /></label><button className="button" disabled={busy}>إنشاء الصفحة</button></form></section>}
    <div className="admin-actions cms-bottom-actions"><button type="button" className="button button-outline" onClick={previewPage}>معاينة</button><button type="button" className="button button-outline" disabled={busy} onClick={() => void savePage(false)}>حفظ فقط</button><button type="button" className="button" disabled={busy} onClick={() => void savePage(true)}>{busy ? "جارٍ الحفظ…" : "حفظ ونشر"}</button><span className="field-hint">تأكد من حالة النشر أعلى المحرر قبل اعتماد الصفحة.</span></div>
  </div>;
}

function HomeCardCollection({ title, value, onChange, secondLabel = "الوصف" }: { title: string; value: CMSCard[]; onChange: (next: CMSCard[]) => void; secondLabel?: string }) {
  return <div className="cms-list-editor"><div className="cms-section-heading"><h3>{title}</h3><button type="button" className="inline-add" onClick={() => onChange([...value, { id: newId(), title: "بطاقة جديدة", description: "", imageUrl: "", href: "", linkLabel: "" }])}>+ إضافة</button></div>
    {value.map((card, index) => <EditCard className="cms-edit-fold-nested" bodyClassName="cms-home-card" title={card.title?.trim()||("بطاقة "+(index+1))} key={card.id}><strong>{String(index + 1).padStart(2, "0")}</strong><label className="admin-field">العنوان<input value={card.title} onChange={(event) => onChange(value.map((item, i) => i === index ? { ...item, title: event.target.value } : item))} /></label><label className="admin-field">{secondLabel}<textarea rows={2} value={card.description} onChange={(event) => onChange(value.map((item, i) => i === index ? { ...item, description: event.target.value } : item))} /></label><button type="button" className="inline-add" onClick={() => onChange(value.filter((_, i) => i !== index))}>حذف</button></EditCard>)}
  </div>;
}

function SectionEditor({ section, index, count, onChange, onMove, onDelete, onAddCard, onCardChange, onCardDelete, onUpload, busy }: { section: CMSSection; index: number; count: number; onChange: (patch: Partial<CMSSection>) => void; onMove: (direction: -1 | 1) => void; onDelete: () => void; onAddCard: () => void; onCardChange: (id: string, patch: Partial<CMSCard>) => void; onCardDelete: (id: string) => void; onUpload: (event: ChangeEvent<HTMLInputElement>, callback: (url: string) => void) => void; busy: boolean }) {
  return <EditCard className="cms-section-editor" title={section.title?.trim() || ("القسم "+(index+1))}>
    <header><strong>القسم {index + 1}</strong><div><button type="button" className="inline-add" disabled={index === 0} onClick={() => onMove(-1)}>↑ للأعلى</button><button type="button" className="inline-add" disabled={index === count - 1} onClick={() => onMove(1)}>↓ للأسفل</button><button type="button" className="inline-add cms-delete" onClick={()=>onChange({isVisible:false,title:"",body:"",cards:[]})}>مسح محتوى القسم وإخفاؤه</button><button type="button" className="inline-add cms-delete" onClick={onDelete}>حذف القسم</button></div></header>
    <div className="cms-fields-grid"><label className="admin-field">عنوان قصير<input value={section.eyebrow ?? ""} onChange={(event) => onChange({ eyebrow: event.target.value })} /></label><label className="admin-field">عنوان القسم<input value={section.title ?? ""} onChange={(event) => onChange({ title: event.target.value })} /></label><label className="admin-field cms-full">النص<textarea rows={3} value={section.body ?? ""} onChange={(event) => onChange({ body: event.target.value })} /></label><label className="admin-field">حجم خط العنوان (px)<input type="number" min="12" max="80" value={section.titleFontSize||24} onChange={(event)=>onChange({titleFontSize:Number(event.target.value)})} /></label><label className="admin-field">حجم خط الشرح (px)<input type="number" min="10" max="40" value={section.bodyFontSize||16} onChange={(event)=>onChange({bodyFontSize:Number(event.target.value)})} /></label><label className="admin-field">نوع القسم<select value={section.layout ?? "text"} onChange={(event) => onChange({ layout: event.target.value as CMSSection["layout"] })}><option value="text">نص</option><option value="cards">بطاقات</option></select></label><label className="admin-field">عدد أعمدة البطاقات<select value={section.columns ?? 3} onChange={(event) => onChange({ columns: Number(event.target.value) })}><option value={2}>عمودان</option><option value={3}>3 أعمدة</option><option value={4}>4 أعمدة</option></select></label><label className="theme-swatch">لون الخلفية<input type="color" value={section.backgroundColor || "#ffffff"} onChange={(event) => onChange({ backgroundColor: event.target.value })} /></label><label className="theme-swatch">لون النص<input type="color" value={section.textColor || "#26313f"} onChange={(event) => onChange({ textColor: event.target.value })} /></label><label className="check-row"><input type="checkbox" checked={section.isVisible !== false} onChange={(event) => onChange({ isVisible: event.target.checked })} /> ظاهر للزوار</label><label className="admin-field">محاذاة المحتوى<select value={section.align ?? "right"} onChange={(event) => onChange({ align: event.target.value as CMSSection["align"] })}><option value="right">يمين</option><option value="center">وسط</option></select></label></div>
    {section.layout === "cards" && <div className="cms-block-cards"><div className="cms-section-heading"><h4>بطاقات القسم</h4><button type="button" className="inline-add" onClick={onAddCard}>+ بطاقة</button></div>{(section.cards ?? []).map((card) => <EditCard className="cms-edit-fold-nested" bodyClassName="cms-block-card" key={card.id} title={card.title?.trim()||"بطاقة بدون عنوان"}><label className="admin-field">عنوان البطاقة<input value={card.title} onChange={(event) => onCardChange(card.id, { title: event.target.value })} /></label><label className="admin-field cms-full">وصف البطاقة<textarea rows={2} value={card.description} onChange={(event) => onCardChange(card.id, { description: event.target.value })} /></label><label className="admin-field">رابط الصورة<input value={card.imageUrl} onChange={(event) => onCardChange(card.id, { imageUrl: event.target.value })} /><input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={(event) => onUpload(event, (url) => onCardChange(card.id, { imageUrl: url }))} /></label><label className="admin-field">رابط زر البطاقة<input value={card.href} onChange={(event) => onCardChange(card.id, { href: event.target.value })} /></label><label className="admin-field">نص الزر<input value={card.linkLabel} onChange={(event) => onCardChange(card.id, { linkLabel: event.target.value })} /></label><button type="button" className="inline-add cms-delete" onClick={() => onCardDelete(card.id)}>حذف البطاقة</button></EditCard>)}</div>}
  </EditCard>;
}
