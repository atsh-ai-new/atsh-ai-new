"use client";
import OwnershipAdmin from "@/components/ownership-admin";
import SystemPromotions from "./system-promotions";
import { useEffect, useMemo, useRef, useState, type FormEvent, type ChangeEvent } from "react";
import { isolatedDemoHtml, MAX_DEMO_HTML_BYTES, MAX_DEMO_PAGE_BYTES } from "@/lib/sector-catalog";
import { createPagePreviewUrl } from "@/lib/page-preview";
import { sectorTemplates, interactiveDemoPaths, type SectorTemplate } from "@/lib/sector-catalog";
import { normalizeCatalogSectors, defaultCatalogPlacements, resolvePlacement, validCatalogId, canRemoveSector, canRemoveSubcategory, type CatalogSector } from "@/lib/catalog-sectors";

type PricedAddon={code:string;name:string;description?:string;price:number;pricingType:"fixed"|"monthly"|"yearly"};
type CatalogItem = SectorTemplate & {seoTitle?:string;seoDescription?:string;updatedAt?:string;previewHtml?:string;previewHtmlName?:string;previewAssetId?:string;hasPreviewHtml?:boolean;published:boolean; archived:boolean; sortOrder:number; imageUrl:string; previewUrl:string; demoSlug?:string; basePrice:number|null; addons:string[];pricedAddons:PricedAddon[];sectorId?:string;subcategoryId?:string};
const seed = (): CatalogItem[] => sectorTemplates.map((s,i)=>({...s,published:true,archived:false,sortOrder:i*10,imageUrl:"",previewUrl:"",demoSlug:s.slug,basePrice:null,addons:[],pricedAddons:[]}));
const empty = (): CatalogItem => ({slug:"",name:"",category:"",icon:"📁",description:"",features:[],modules:["لوحة القيادة"],sampleStats:[],sampleRows:[],note:"معاينة تجريبية",published:false,archived:false,sortOrder:100,imageUrl:"",previewUrl:"",demoSlug:"",basePrice:null,addons:[],pricedAddons:[]});
const normalize = (v: unknown): CatalogItem[] => Array.isArray(v) ? v.filter(x=>x && typeof x==="object" && typeof x.slug==="string" && typeof x.name==="string").map(x=>({...empty(),...x,features:Array.isArray(x.features)?x.features:[],modules:Array.isArray(x.modules)?x.modules:[],sampleStats:Array.isArray(x.sampleStats)?x.sampleStats:[],sampleRows:Array.isArray(x.sampleRows)?x.sampleRows:[],addons:Array.isArray(x.addons)?x.addons:[],pricedAddons:Array.isArray(x.pricedAddons)?x.pricedAddons.filter((option:PricedAddon)=>!["logo_design","visual_identity"].includes(option.code)):[]})) : seed();
export default function CatalogManager({initialCommerceOffer=false}:{initialCommerceOffer?:boolean}={}) {
  const openedCommerceOffer=useRef(false);
  const [items,setItems]=useState<CatalogItem[]>([]);
  const [sectors,setSectors]=useState<CatalogSector[]>(normalizeCatalogSectors(undefined));
  const [search,setSearch]=useState("");
  const [promotionTarget,setPromotionTarget]=useState("*");
  const [sectorFilter,setSectorFilter]=useState("");
  const [subcategoryFilter,setSubcategoryFilter]=useState("");
  const [statusFilter,setStatusFilter]=useState<"all"|"published"|"draft"|"archived">("all");
  const [pageSize,setPageSize]=useState(10);
  const [page,setPage]=useState(1);
  const [sectorDraft,setSectorDraft]=useState({id:"",name:"",icon:"📁",description:""});
  const [subDraft,setSubDraft]=useState({sectorId:"",id:"",name:""});
  const [draft,setDraft]=useState<CatalogItem>(empty());
  const [originalSlug,setOriginalSlug]=useState("");
  const [moveDraft,setMoveDraft]=useState<{slug:string;sectorId:string;subcategoryId:string}|null>(null);
  const [previewUrlLocal,setPreviewUrlLocal]=useState("");
  const [htmlPreview,setHtmlPreview]=useState(false);
  const goToEditor=()=>requestAnimationFrame(()=>{const el=document.getElementById("catalog-item-editor");el?.scrollIntoView({block:"start"});el?.focus({preventScroll:true});});
  const [previewDevice,setPreviewDevice]=useState<"desktop"|"mobile">("desktop");
  const showLivePreview=async()=>{if(!draft.previewHtml&&draft.previewAssetId){try{const response=await fetch("/api/admin/demo-assets/"+draft.previewAssetId,{cache:"no-store",credentials:"include"});if(!response.ok)throw Error("تعذر تحميل ملف المعاينة");const data=await response.json();setDraft(d=>({...d,previewHtml:data.html}));setHtmlPreview(true);return;}catch(e){setError(e instanceof Error?e.message:"تعذر تحميل الملف");return;}}if(draft.previewHtml){setPreviewUrlLocal("");setHtmlPreview(true);requestAnimationFrame(()=>document.getElementById("catalog-html-preview")?.scrollIntoView({block:"start"}));return;}const slug=draft.slug.trim()||originalSlug;if(!slug)return;const url=createPagePreviewUrl({slug:"catalog",locale:"ar",content:{items:[...items.filter(x=>x.slug!==originalSlug&&x.slug!==slug),{...draft,slug,published:true,archived:false}]}});setPreviewUrlLocal(`/catalog/${encodeURIComponent(slug)}${url.slice(url.indexOf("?"))}`);};
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  const [error,setError]=useState("");
  const [ready,setReady]=useState(false);
  const [uploading,setUploading]=useState(false);
  const [version,setVersion]=useState(0);
  const [updatedAt,setUpdatedAt]=useState<string|null>(null);
  const [pageWasPublished,setPageWasPublished]=useState(true);

  useEffect(()=>{
    let active=true;
    fetch("/api/admin/pages",{credentials:"include",cache:"no-store"}).then(async r=>{if(!r.ok)throw Error("تعذر قراءة النظام المخصص. تحقق من تسجيل الدخول وصلاحياتك.");return r.json();}).then(data=>{
      if(!active)return;
      const catalog=(data.pages??[]).find((p:{slug:string;locale:string})=>p.slug==="catalog" && p.locale==="ar");
      const raw=catalog?.content?.items;
      setItems(normalize(raw));
      setSectors(normalizeCatalogSectors(catalog?.content?.sectors));
      setPageWasPublished(catalog?.is_published!==false);
      setUpdatedAt(catalog?.updated_at?new Date(catalog.updated_at).toISOString():null);
      setReady(true);
      if(initialCommerceOffer&&!openedCommerceOffer.current){
       openedCommerceOffer.current=true;
       const existing=normalize(raw).find(i=>i.slug==="commerce-engine");
       if(existing){setOriginalSlug(existing.slug);setDraft(existing);}
       else{setOriginalSlug("");setDraft({...empty(),slug:"commerce-engine",name:"متجر إلكتروني ATSH",sectorId:"business",subcategoryId:"retail",category:"التجزئة والمتاجر",icon:"🛒",description:"متجر إلكتروني بواجهة قابلة للتخصيص، منتجات ومخزون وطلبات وإدارة التاجر.",features:["اختيار تصميم المتجر","المنتجات والمخزون والطلبات","لوحة إدارة التاجر","ربط الإضافات المركزية"],modules:["المنتجات","المخزون","الطلبات","نقطة البيع","الفريق"]});}
       goToEditor();
      }
      if(!catalog)setNotice("لا توجد صفحة نظام مخصص محفوظة بعد. احفظ لنشر النسخة الأولية.");
    }).catch(e=>active&&setError(e instanceof Error?e.message:"تعذر تحميل النظام المخصص."));
    return()=>{active=false;};
  },[version,initialCommerceOffer]);

  const uploadImage=async(event:ChangeEvent<HTMLInputElement>)=>{
    const file=event.target.files?.[0];
    if(!file)return;
    if(!["image/png","image/jpeg","image/webp"].includes(file.type)){setError("اختر صورة PNG أو JPEG أو WebP.");event.target.value="";return;}
    if(file.size>5*1024*1024){setError("حجم الصورة لا يجب أن يزيد عن 5 ميجابايت.");event.target.value="";return;}
    setUploading(true);setError("");setNotice("");
    try{
      const response=await fetch("/api/admin/media",{method:"POST",credentials:"include",headers:{"Content-Type":file.type,"X-File-Name":encodeURIComponent(file.name)},body:file});
      const payload=await response.json().catch(()=>({}));
      if(!response.ok||typeof payload?.media?.url!=="string")throw Error(payload?.message||"تعذر رفع الصورة.");
      update("imageUrl",payload.media.url);
      setNotice("تم رفع الصورة. اضغط حفظ النظام المخصص لتثبيت استخدامها.");
    }catch(e){setError(e instanceof Error?e.message:"فشل رفع الصورة.");}
    finally{setUploading(false);event.target.value="";}
  };
  const uploadHtml=async(event:ChangeEvent<HTMLInputElement>)=>{
    const input=event.currentTarget,file=input.files?.[0];input.value="";
    if(!file)return;
    setError("");setNotice("");
    if(!/\.html?$/i.test(file.name)||file.size===0||file.size>MAX_DEMO_HTML_BYTES){setError("اختر ملف HTML مستقلًا بحجم لا يتجاوز 10 ميجابايت.");return;}
    setUploading(true);
    try{const response=await fetch("/api/admin/demo-assets",{method:"POST",credentials:"include",headers:{"Content-Type":"application/octet-stream"},body:file});
      const data=await response.json().catch(()=>({}));
      if(!response.ok||! /^[a-f0-9]{64}$/.test(data.assetId??""))throw Error(data.error||data.message||"تعذر رفع ملف HTML");
      setDraft(d=>({...d,previewHtml:undefined,previewAssetId:data.assetId,hasPreviewHtml:true,previewHtmlName:file.name.slice(0,255)}));setHtmlPreview(false);setPreviewUrlLocal("");
      setNotice("تم تجهيز الملف. عاينه ثم احفظ النظام لتطبيقه.");
    }catch(e){setError(e instanceof Error?e.message:"تعذر قراءة الملف.");}finally{setUploading(false);}
  };
  const saveAll=async(next:CatalogItem[],message:string,nextSectors:CatalogSector[]=sectors)=>{
    setBusy(true);setError("");setNotice("");
    try{
      const response=await fetch("/api/admin/pages/catalog",{method:"PATCH",credentials:"include",headers:{"Content-Type":"application/json"},body:JSON.stringify({locale:"ar",isPublished:pageWasPublished,expectedUpdatedAt:updatedAt,content:{title:"معرض الأنظمة",items:next,sectors:nextSectors}})});
      const data=await response.json().catch(()=>({}));
      if(!response.ok)throw Error(data.message||data.error||"تعذر الحفظ");
      const verification=await fetch("/api/admin/pages",{credentials:"include",cache:"no-store"});
      const verified=verification.ok?(await verification.json()).pages?.find((p:{slug:string;locale:string})=>p.slug==="catalog"&&p.locale==="ar"):null;
      const expectedIds=new Map(await Promise.all(next.map(async item=>[item.slug,item.previewHtml?Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(item.previewHtml)))).map(b=>b.toString(16).padStart(2,"0")).join(""):item.previewHtml===""?undefined:item.previewAssetId] as const)));
      if(!verified||verified.is_published!==pageWasPublished||!Array.isArray(verified.content?.items)||verified.content.items.length!==next.length||next.some(item=>{const stored=verified.content.items.find((x:CatalogItem)=>x.slug===item.slug);return !stored||stored.previewAssetId!==expectedIds.get(item.slug)||stored.published!==item.published||stored.archived!==item.archived||(stored.imageUrl??"")!==(item.imageUrl??"")||(stored.sectorId??"")!==(item.sectorId??"")||(stored.subcategoryId??"")!==(item.subcategoryId??"")||stored.basePrice!==item.basePrice;}))throw Error("تعذر التحقق من حفظ ملفات المعرض. أعد تحميل الصفحة.");
      setItems(normalize(verified.content.items));setSectors(nextSectors);setNotice(message);setUpdatedAt(data?.page?.updated_at?new Date(data.page.updated_at).toISOString():updatedAt);setVersion(v=>v+1);
      return true;
    }catch(e){setError(e instanceof Error?e.message:"فشل الحفظ");return false;}
    finally{setBusy(false);}
  };
  const saveItem=async(e:FormEvent)=>{
    e.preventDefault();
    const slug=draft.slug.trim().toLowerCase();
    if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)){setError("الرابط يجب أن يكون بحروف إنجليزية وأرقام وشرطات فقط.");return;}
    if(slug==="commerce-engine"&&!initialCommerceOffer){setError("هذا العرض يُدار من تبويب المتاجر.");return;}
    if(slug!==originalSlug && items.some(x=>x.slug===slug)){setError("الرابط مستخدم بالفعل.");return;}
    if(draft.previewUrl.trim()){try{const url=new URL(draft.previewUrl.trim());if(url.protocol!=="https:")throw Error();}catch{setError("رابط المعاينة يجب أن يكون رابط HTTPS صالحًا للنظام المنشور.");return;}}
    if(draft.basePrice!==null&&(!Number.isFinite(draft.basePrice)||draft.basePrice<0)){setError("أدخل سعر بيع صحيحًا للنظام مخصص، أو اتركه فارغًا حتى تحديد السعر.");return;}
    const updated={...draft,updatedAt:new Date().toISOString(),seoTitle:draft.seoTitle?.trim(),seoDescription:draft.seoDescription?.trim(),previewHtml:draft.previewAssetId?undefined:draft.previewHtml,previewUrl:draft.previewUrl.trim(),pricedAddons:[],slug,name:draft.name.trim(),description:draft.description.trim()};
    if(!updated.name){setError("اسم النظام المخصص مطلوب.");return;}
    const placement=resolvePlacement(updated,sectors);
    if(!initialCommerceOffer&&(!placement.sector||!updated.sectorId)){setError("اختر قطاعًا رئيسيًا صالحًا.");return;}
    if(!initialCommerceOffer&&updated.subcategoryId&&!placement.subcategory){setError("اختر تصنيفًا فرعيًا تابعًا لهذا القطاع.");return;}
    updated.category=initialCommerceOffer?"المتاجر":placement.subcategory?.name||placement.sector!.name;
    const next=originalSlug?items.map(x=>x.slug===originalSlug?updated:x):[...items,updated];
    if(new Blob([JSON.stringify({items:next,sectors})]).size>MAX_DEMO_PAGE_BYTES){setError("حجم المعرض تجاوز الحد المسموح. استخدم ملف HTML أصغر.");return;}
    if(await saveAll(next,"تم حفظ النظام المخصص وتحديث حالته.")){
      if(initialCommerceOffer){setDraft(updated);setOriginalSlug(slug);}else{setDraft(empty());setOriginalSlug("");}setHtmlPreview(false);setPreviewUrlLocal("");
    }
  };
  const applyApprovedPrices=async()=>{
    if(!window.confirm("استعادة أسعار الإيجار والتملك الافتراضية وإلغاء الخصومات للأنظمة المسعّرة في الكود فقط؟ لن تتغير الإضافات أو الباقات أو الطلبات السابقة."))return;
    setBusy(true);setError("");setNotice("");
    try{
      const response=await fetch("/api/admin/ownership-prices/sector/reset-approved",{method:"POST",credentials:"include",cache:"no-store"});
      const data=await response.json().catch(()=>({}));
      if(!response.ok||!Array.isArray(data.reset)||!Array.isArray(data.skipped))throw Error(data.error||"تعذر استعادة الأسعار");
      setVersion(v=>v+1);
      setNotice(`تم استعادة أسعار الإيجار والتملك لـ ${data.reset.length} نظام. الأنظمة بلا تسعير افتراضي: ${data.skipped.length} (لم تتغير).`);
    }catch(e){setError(e instanceof Error?e.message:"تعذر استعادة الأسعار");}finally{setBusy(false);}
  };
  const importStarter=async()=>{
    const used=new Set(items.map(item=>item.slug));
    const starter=seed().filter(item=>!used.has(item.slug)).map(item=>({...item,...(defaultCatalogPlacements[item.slug]??{})}));
    if(!starter.length){setNotice("النماذج المبدئية موجودة بالفعل. راجع نشر وإخفاء كل نموذج.");return;}
    if(!window.confirm("استيراد نماذج توضيحية ناقصة بدون استبدال بياناتك أو أسعارك؟"))return;
    await saveAll([...items,...starter],"تم استيراد نماذج توضيحية مبدئية. لا تمثل أنظمة تجارية جاهزة.");
  };
  const edit=(item:CatalogItem)=>{const place=resolvePlacement(item,sectors);setDraft({...item,sectorId:place.sector?.id,subcategoryId:place.subcategory?.id});setOriginalSlug(item.slug);setError("");setNotice("");setHtmlPreview(false);setPreviewUrlLocal("");goToEditor();};
  const update=(key:keyof CatalogItem,value:unknown)=>setDraft(d=>({...d,[key]:value}));
  const toggle=async(item:CatalogItem,patch:Partial<CatalogItem>)=>saveAll(items.map(x=>x.slug===item.slug?{...x,...patch}:x),"تم تحديث حالة النظام المخصص.");
  const archive=async(item:CatalogItem)=>{
    if(!window.confirm("سيُخفى النظام المخصص من المعرض دون حذف بياناته. متابعة؟"))return;
    await toggle(item,{archived:true,published:false});
  };
  const deleteItem=async(item:CatalogItem)=>{
    if(!window.confirm(`حذف «${item.name}» نهائيًا من قائمة الأنظمة المخصصة والمعرض؟ لا يمكن استعادته من هذه القائمة. لن تُحذف طلبات العملاء السابقة أو ملفات الوسائط المشتركة.`))return;
    if(await saveAll(items.filter(x=>x.slug!==item.slug),"تم حذف النظام المخصص من المعرض.")){
      if(originalSlug===item.slug){setDraft(empty());setOriginalSlug("");setHtmlPreview(false);setPreviewUrlLocal("");}
    }
  };
  const openMove=(item:CatalogItem)=>{
    const placement=resolvePlacement(item,sectors);
    setMoveDraft({slug:item.slug,sectorId:placement.sector?.id??"",subcategoryId:placement.subcategory?.id??""});setError("");setNotice("");
  };
  const moveItem=async(e:FormEvent)=>{
    e.preventDefault();if(!moveDraft||busy||uploading)return;
    const item=items.find(x=>x.slug===moveDraft.slug),sector=sectors.find(s=>s.id===moveDraft.sectorId);
    const sub=sector?.subcategories.find(c=>c.id===moveDraft.subcategoryId);
    if(!item||!sector||(moveDraft.subcategoryId&&!sub)){setError("اختر قطاعًا وتصنيفًا صالحين.");return;}
    const patch={sectorId:sector.id,subcategoryId:sub?.id,category:sub?.name??sector.name};
    if(await saveAll(items.map(x=>x.slug===item.slug?{...x,...patch}:x),`تم نقل «${item.name}» إلى ${sector.name}${sub?" / "+sub.name:""}.`)){
      if(originalSlug===item.slug)setDraft(d=>({...d,...patch}));
      setMoveDraft(null);setSectorFilter(sector.id);setSubcategoryFilter(sub?.id??"");setSearch("");setStatusFilter("all");setPage(1);
    }
  };
  const editCover=(item:CatalogItem)=>{
    edit(item);
    requestAnimationFrame(()=>{const field=document.getElementById("catalog-cover-editor");field?.scrollIntoView({block:"center"});field?.focus({preventScroll:true});});
  };
  const saveSector=async(e:FormEvent)=>{
    e.preventDefault();
    const id=sectorDraft.id.trim().toLowerCase(),name=sectorDraft.name.trim();
    if(!validCatalogId(id)||!name){setError("حدد رمز قطاع إنجليزيًا واسمًا صحيحًا.");return;}
    if(sectors.some(x=>x.id===id)){setError("رمز القطاع موجود بالفعل، استخدم تعديل القطاع الموجود.");return;}
    if(await saveAll(items,"تم إضافة القطاع الرئيسي.",[...sectors,{...sectorDraft,id,name,sortOrder:sectors.length*10,isPublished:true,subcategories:[]}])){
      setSectorDraft({id:"",name:"",icon:"📁",description:""});
    }
  };
  const saveSubcategory=async(e:FormEvent)=>{
    e.preventDefault();
    const id=subDraft.id.trim().toLowerCase(),name=subDraft.name.trim();
    if(!validCatalogId(id)||!name||!sectors.some(s=>s.id===subDraft.sectorId)){setError("حدد قطاعًا ورمز تصنيف صحيحين.");return;}
    if(sectors.find(s=>s.id===subDraft.sectorId)?.subcategories.some(c=>c.id===id)){setError("رمز التصنيف مستخدم داخل القطاع.");return;}
    if(await saveAll(items,"تم إضافة التصنيف الفرعي.",sectors.map(s=>s.id===subDraft.sectorId?{...s,subcategories:[...s.subcategories,{id,name,sortOrder:s.subcategories.length*10,isPublished:true}]}:s))){
      setSubDraft({sectorId:"",id:"",name:""});
    }
  };
  const renameSector=async(sector:CatalogSector)=>{
    const value=window.prompt("اسم القطاع الجديد",sector.name)?.trim();
    if(!value||value===sector.name)return;
    const next=sectors.map(s=>s.id===sector.id?{...s,name:value}:s);
    await saveAll(items,"تم تعديل اسم القطاع.",next);
  };
  const editSectorDetails=async(sector:CatalogSector)=>{
    const icon=window.prompt("أيقونة القطاع",sector.icon);
    if(icon===null)return;
    const description=window.prompt("وصف القطاع",sector.description);
    if(description===null)return;
    const next=sectors.map(row=>row.id===sector.id?{...row,icon:icon.slice(0,12),description:description.slice(0,500)}:row);
    await saveAll(items,"تم تحديث تفاصيل القطاع.",next);
  };
  const moveSector=async(id:string,direction:-1|1)=>{
    const sorted=[...sectors].sort((a,b)=>a.sortOrder-b.sortOrder);
    const index=sorted.findIndex(x=>x.id===id),other=index+direction;
    if(index<0||other<0||other>=sorted.length)return;
    [sorted[index],sorted[other]]=[sorted[other],sorted[index]];
    await saveAll(items,"تم تعديل ترتيب القطاعات.",sorted.map((x,i)=>({...x,sortOrder:i*10})));
  };
  const moveSubcategory=async(sector:CatalogSector,id:string,direction:-1|1)=>{
    const sorted=[...sector.subcategories].sort((a,b)=>a.sortOrder-b.sortOrder);
    const index=sorted.findIndex(x=>x.id===id),other=index+direction;
    if(index<0||other<0||other>=sorted.length)return;
    [sorted[index],sorted[other]]=[sorted[other],sorted[index]];
    const next=sectors.map(x=>x.id===sector.id?{...x,subcategories:sorted.map((c,i)=>({...c,sortOrder:i*10}))}:x);
    await saveAll(items,"تم تعديل ترتيب التصنيفات.",next);
  };
  const renameSubcategory=async(sector:CatalogSector,subId:string)=>{
    const old=sector.subcategories.find(x=>x.id===subId);
    if(!old)return;
    const value=window.prompt("اسم التصنيف الفرعي الجديد",old.name)?.trim();
    if(!value||value===old.name)return;
    const next=sectors.map(s=>s.id===sector.id?{...s,subcategories:s.subcategories.map(c=>c.id===subId?{...c,name:value}:c)}:s);
    await saveAll(items,"تم تعديل اسم التصنيف.",next);
  };
  const toggleSector=async(sector:CatalogSector)=>saveAll(items,"تم تحديث حالة القطاع.",sectors.map(s=>s.id===sector.id?{...s,isPublished:!s.isPublished}:s));
  const toggleSubcategory=async(sector:CatalogSector,subId:string)=>saveAll(items,"تم تحديث حالة التصنيف.",sectors.map(s=>s.id===sector.id?{...s,subcategories:s.subcategories.map(c=>c.id===subId?{...c,isPublished:!c.isPublished}:c)}:s));
  const deleteSector=async(sector:CatalogSector)=>{
    if(!canRemoveSector(sector.id,items,sectors)){setError("القطاع مرتبط بأنظمة مخصصة. انقلها أولًا قبل الحذف.");return;}
    if(!window.confirm("حذف هذا القطاع وتصنيفاته غير المستخدمة؟"))return;
    await saveAll(items,"تم حذف القطاع غير المستخدم.",sectors.filter(s=>s.id!==sector.id));
  };
  const deleteSubcategory=async(sector:CatalogSector,subId:string)=>{
    if(!canRemoveSubcategory(sector.id,subId,items,sectors)){setError("التصنيف مرتبط بأنظمة مخصصة. انقلها أولًا قبل الحذف.");return;}
    if(!window.confirm("حذف التصنيف الفرعي غير المستخدم؟"))return;
    await saveAll(items,"تم حذف التصنيف غير المستخدم.",sectors.map(s=>s.id===sector.id?{...s,subcategories:s.subcategories.filter(c=>c.id!==subId)}:s));
  };
  // Browsing is read-only. All persistence actions still use the entire catalog.
  const searchable=(value:string)=>value.normalize("NFKC").replace(/[\u064b-\u065f\u0670\u0640]/g,"").replace(/[أإآ]/g,"ا").toLowerCase().trim();
  const catalogRows=useMemo(()=>items.filter(item=>item.slug!=="commerce-engine").map(item=>({item,...resolvePlacement(item,sectors),status:item.archived?"archived" as const:item.published?"published" as const:"draft" as const})),[items,sectors]);
  const counts=useMemo(()=>{
    const status={all:catalogRows.length,published:0,draft:0,archived:0};
    const bySector=new Map<string,number>();
    const bySubcategory=new Map<string,number>();
    for(const row of catalogRows){
      status[row.status]++;
      if(row.sector){bySector.set(row.sector.id,(bySector.get(row.sector.id)||0)+1);
        if(row.subcategory){const key=row.sector.id+"/"+row.subcategory.id;bySubcategory.set(key,(bySubcategory.get(key)||0)+1);}}
    }
    return {status,bySector,bySubcategory};
  },[catalogRows]);
  const filteredRows=useMemo(()=>{
    const query=searchable(search);
    return catalogRows.filter(row=>
      (!sectorFilter||(sectorFilter==="__unassigned"? !row.sector : row.sector?.id===sectorFilter))&&
      (!subcategoryFilter||(subcategoryFilter==="__unassigned"? !row.subcategory : row.subcategory?.id===subcategoryFilter))&&
      (statusFilter==="all"||row.status===statusFilter)&&
      (!query||searchable([row.item.name,row.item.slug,row.item.category,row.sector?.name,row.subcategory?.name].filter(Boolean).join(" ")).includes(query))
    ).sort((a,b)=>a.item.sortOrder-b.item.sortOrder);
  },[catalogRows,search,sectorFilter,subcategoryFilter,statusFilter]);
  const lastPage=Math.max(1,Math.ceil(filteredRows.length/pageSize));
  const activePage=Math.min(page,lastPage);
  const shownRows=filteredRows.slice((activePage-1)*pageSize,activePage*pageSize);
  useEffect(()=>{setPage(p=>Math.min(p,lastPage));},[lastPage]);
  // Reset stale selection after a sector or subcategory is removed.
  useEffect(()=>{
    if(sectorFilter&&sectorFilter!=="__unassigned"&&!sectors.some(s=>s.id===sectorFilter)){setSectorFilter("");setSubcategoryFilter("");setPage(1);}
    else if(subcategoryFilter&&subcategoryFilter!=="__unassigned"&&!sectors.find(s=>s.id===sectorFilter)?.subcategories.some(sub=>sub.id===subcategoryFilter)){setSubcategoryFilter("");setPage(1);}
  },[sectors,sectorFilter,subcategoryFilter]);
  const clearFilters=()=>{setSearch("");setSectorFilter("");setSubcategoryFilter("");setStatusFilter("all");setPage(1);};
  const field=(label:string,value:string,onChange:(value:string)=>void,area=false)=> <label className="admin-field">{label}{area?<textarea value={value} onChange={e=>onChange(e.target.value)} rows={3}/>:<input value={value} onChange={e=>onChange(e.target.value)} maxLength={2000}/>}</label>;

  if(initialCommerceOffer)return <section id="catalog-item-editor" tabIndex={-1} className="admin-content-card"><h2>إعداد عرض المتاجر</h2><p>التسعير المركزي للمتاجر، مستقل عن معرض الأنظمة المخصصة. الأسعار الأساسية محفوظة وفق تعريفة ماركت، ويمكن تعديلها قبل إتاحة الطلب للعملاء.</p>{error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}{!ready?<p>جارٍ التحميل…</p>:<form onSubmit={saveItem} className="admin-form-grid">{field("اسم عرض المتجر",draft.name,v=>update("name",v))}{field("وصف العرض",draft.description,v=>update("description",v),true)}{originalSlug&&<OwnershipAdmin key={originalSlug+":"+version} scope="sector" productKey={originalSlug} base={null}/>}<label className="check-row"><input type="checkbox" checked={draft.published} disabled={!originalSlug} onChange={e=>update("published",e.target.checked)}/> إتاحة طلب المتجر للعملاء</label><button type="submit" className="button" disabled={busy}>{busy?"جارٍ الحفظ…":"حفظ عرض المتاجر"}</button></form>}</section>;
  return <div className="cms-workspace">
    <section className="admin-content-card"><div className="admin-content-title"><div><h2>إدارة الأنظمة المخصصة ومعاينات القطاعات</h2><p>إضافة وتعديل وحذف وإخفاء وأرشفة الأنظمة المخصصة. تُحفظ التغييرات على خادم المنصة عبر صلاحيات الإدارة، وليس داخل المتصفح.</p></div></div>
      {notice&&<p role="status" className="success-message">{notice}</p>}{error&&<p role="alert" className="error-message">{error}</p>}
      {!ready?<p>جارٍ تحميل الأنظمة المخصصة…</p>:<>
        <div className="admin-actions">
          <button type="button" className="button button-outline" onClick={()=>{setOriginalSlug("");setDraft(empty());setHtmlPreview(false);setPreviewUrlLocal("");goToEditor();}}>+ نظام مخصص جديد</button>
          <button type="button" className="button button-outline" disabled={busy} onClick={()=>void importStarter()}>استيراد النماذج الأربعة المبدئية دون تكرار</button>
          <button type="button" className="button button-outline" disabled={busy} onClick={()=>void applyApprovedPrices()}>استعادة الأسعار الافتراضية المعتمدة للأنظمة</button>
          <a className="inline-add" href="/catalog" target="_blank" rel="noreferrer">عرض المعرض ↗</a>
          <button type="button" className="button button-outline" onClick={showLivePreview}>معاينة تفاعلية قبل الحفظ</button>
        </div>
        <SystemPromotions items={items} selected={promotionTarget} onSelect={setPromotionTarget}/>
        <label className="check-row"><input type="checkbox" checked={pageWasPublished} onChange={e=>setPageWasPublished(e.target.checked)}/> نشر صفحة المعرض بالكامل</label>
        <button type="button" className="inline-add" disabled={busy} onClick={()=>void saveAll(items,pageWasPublished?"تم نشر المعرض":"تم حفظ المعرض كمسودة")}>حفظ حالة نشر المعرض</button>
        {!pageWasPublished&&<p className="api-notice">المعرض مخفي من الواجهة العامة حتى تنشر الصفحة بالكامل، حتى لو كانت بطاقات النماذج منشورة.</p>}
        <div className="catalog-admin-browser">
          <div className="catalog-admin-stats" aria-label="حالة الأنظمة المخصصة">
            {([{value:"all",label:"كل الأنظمة"},{value:"published",label:"منشور"},{value:"draft",label:"غير منشور"},{value:"archived",label:"مؤرشف"}] as const).map(status=><button type="button" key={status.value} aria-pressed={statusFilter===status.value} onClick={()=>{setStatusFilter(status.value);setPage(1);}}><strong>{counts.status[status.value]}</strong><span>{status.label}</span></button>)}
          </div>
          <div className="catalog-admin-filters">
            <label className="catalog-admin-search">بحث عن نظام<input type="search" placeholder="اسم النظام أو التصنيف…" value={search} onChange={e=>{setSearch(e.target.value);setPage(1);}}/></label>
            <label>تصفية القطاع<select value={sectorFilter} onChange={e=>{setSectorFilter(e.target.value);setSubcategoryFilter("");setPage(1);}}><option value="">كل القطاعات</option>{[...sectors].sort((a,b)=>a.sortOrder-b.sortOrder).map(s=><option key={s.id} value={s.id}>{s.icon} {s.name} ({counts.bySector.get(s.id)||0})</option>)}<option value="__unassigned">غير مصنف</option></select></label>
            <label>تصفية التصنيف الفرعي<select value={subcategoryFilter} disabled={!sectorFilter||sectorFilter==="__unassigned"} onChange={e=>{setSubcategoryFilter(e.target.value);setPage(1);}}><option value="">كل التصنيفات</option>{sectors.find(s=>s.id===sectorFilter)?.subcategories.map(sub=><option key={sub.id} value={sub.id}>{sub.name}</option>)}<option value="__unassigned">بدون تصنيف فرعي</option></select></label>
            <button type="button" className="catalog-reset" onClick={clearFilters}>مسح الفلاتر</button>
          </div>
          <div className="catalog-admin-list-head"><strong>الأنظمة المخصصة</strong><span role="status" aria-live="polite" data-testid="catalog-result-count">{filteredRows.length?((activePage-1)*pageSize+1)+"–"+Math.min(activePage*pageSize,filteredRows.length):"0"} من {filteredRows.length} نظام</span></div>
          <div className="admin-team-list catalog-admin-list">
            {shownRows.length===0?<p className="catalog-admin-empty">لا توجد أنظمة مطابقة. جرّب تغيير البحث أو الفلاتر.</p>:shownRows.map(({item,sector,subcategory,status})=><article className="admin-team-row catalog-system-row" key={item.slug}>
              <div className="catalog-system-info"><span className="catalog-system-icon" aria-hidden="true">{item.icon||"📁"}</span><div><strong>{item.name}</strong><small>{[sector?.name,subcategory?.name].filter(Boolean).join(" / ")||item.category||"غير مصنف"}</small></div><span className={"catalog-system-status "+status}>{status==="archived"?"مؤرشف":status==="published"?"منشور":"مسودة"}</span></div>
              <div className="catalog-system-actions">
                <button type="button" className="inline-add" disabled={busy||uploading} onClick={()=>edit(item)}>تعديل</button>
                {!item.archived&&<button type="button" className="inline-add" onClick={()=>{setPromotionTarget(item.slug);document.getElementById("system-promotions")?.focus();}}>خصم النظام</button>}
                <button type="button" className="inline-add" disabled={busy||uploading} onClick={()=>editCover(item)}>تغيير الغلاف</button>
                <button type="button" className="inline-add" disabled={busy||uploading} onClick={()=>moveDraft?.slug===item.slug?setMoveDraft(null):openMove(item)} aria-expanded={moveDraft?.slug===item.slug}>نقل إلى قسم آخر</button>
                {item.published&&!item.archived&&<a className="inline-add" href={`/catalog/${encodeURIComponent(item.slug)}`} target="_blank" rel="noopener noreferrer">معاينة العميل ↗</a>}
                <button type="button" className="inline-add" disabled={busy||item.archived} onClick={()=>void toggle(item,{published:!item.published})}>{item.published?"إخفاء":"نشر"}</button>
                {item.archived?<button type="button" className="inline-add" disabled={busy} onClick={()=>void toggle(item,{archived:false})}>استعادة</button>:<button type="button" className="inline-add" disabled={busy} onClick={()=>void archive(item)}>أرشفة</button>}
                <button type="button" className="inline-add catalog-danger" disabled={busy||uploading} onClick={()=>void deleteItem(item)}>حذف نهائي</button>
              </div>
              {moveDraft?.slug===item.slug&&<form onSubmit={moveItem} className="catalog-move-form admin-form-grid" aria-label={`نقل ${item.name}`} style={{gridColumn:"1 / -1",padding:12,background:"#f3f6fa",borderRadius:10}}>
                <label className="admin-field">القطاع الجديد<select required value={moveDraft.sectorId} onChange={e=>setMoveDraft(d=>d?{...d,sectorId:e.target.value,subcategoryId:""}:d)}><option value="">اختر القطاع</option>{[...sectors].sort((a,b)=>a.sortOrder-b.sortOrder).map(s=><option key={s.id} value={s.id}>{s.name}{s.isPublished?"":" (مخفي)"}</option>)}</select></label>
                <label className="admin-field">التصنيف الفرعي الجديد<select disabled={!moveDraft.sectorId} value={moveDraft.subcategoryId} onChange={e=>setMoveDraft(d=>d?{...d,subcategoryId:e.target.value}:d)}><option value="">بدون تصنيف فرعي</option>{sectors.find(s=>s.id===moveDraft.sectorId)?.subcategories.map(c=><option key={c.id} value={c.id}>{c.name}{c.isPublished?"":" (مخفي)"}</option>)}</select></label>
                <p className="field-hint" style={{gridColumn:"1 / -1"}}>يتغير مكان العرض فقط. يبقى الرابط والسعر والغلاف وملف المعاينة وحالة النشر كما هي. اختيار قسم مخفي قد يخفي النظام من المعرض.</p>
                <div className="admin-actions"><button className="button button-small" type="submit" disabled={busy||uploading||!moveDraft.sectorId}>حفظ النقل</button><button className="button button-outline button-small" type="button" disabled={busy} onClick={()=>setMoveDraft(null)}>إلغاء</button></div>
              </form>}
            </article>)}
          </div>
          <div className="catalog-admin-pager" aria-label="صفحات الأنظمة">
            <label>عدد الأنظمة في الصفحة<select value={pageSize} onChange={e=>{setPageSize(Number(e.target.value));setPage(1);}}>{[10,20,50].map(size=><option key={size} value={size}>{size}</option>)}</select></label>
            <div><button type="button" disabled={activePage<=1} onClick={()=>setPage(activePage-1)}>السابق</button><span aria-live="polite">صفحة {activePage} من {lastPage}</span><button type="button" disabled={activePage>=lastPage} onClick={()=>setPage(activePage+1)}>التالي</button></div>
          </div>
        </div>
      </>}
    </section>
    {previewUrlLocal&&<section className="admin-content-card"><div className="admin-content-title"><h2>المعاينة التفاعلية للنظام مخصص قبل النشر</h2><div className="admin-actions"><button type="button" className="button button-outline" onClick={()=>setPreviewDevice("desktop")}>كمبيوتر</button><button type="button" className="button button-outline" onClick={()=>setPreviewDevice("mobile")}>موبايل</button><button type="button" className="button button-outline" onClick={()=>setPreviewUrlLocal("")}>رجوع للتعديل</button><button type="button" className="button" onClick={showLivePreview}>تحديث المعاينة</button></div></div><div style={{display:"flex",justifyContent:"center",overflowX:"auto",padding:12,background:"#e8edf2"}}><iframe title="معاينة النظام المخصص التفاعلية" src={previewUrlLocal} style={{width:previewDevice==="mobile"?390:"100%",maxWidth:"100%",height:"75vh",minHeight:480,border:"1px solid #d8dde5",borderRadius:12,background:"white"}} sandbox="allow-scripts allow-same-origin"/></div><p>هذه معاينة للمسودة؛ لا يتم نشر أي تعديل تلقائيًا.</p></section>}
    {ready&&<section className="admin-content-card">
      <h2>إدارة القطاعات الرئيسية والتصنيفات الفرعية</h2>
      <p>الترتيب: قطاع رئيسي ← تصنيف فرعي ← نظام مخصص تفاعلي. أسماء الأقسام قابلة للتعديل من هنا دون تعديل الكود، والحذف لا يمس أي نظام مخصص مرتبط.</p>
      <div className="catalog-sector-list">
        {[...sectors].sort((a,b)=>a.sortOrder-b.sortOrder).map(sector=><details key={sector.id} className="catalog-sector-details">
          <summary><span>{sector.icon} {sector.name}</span><span className="catalog-sector-metrics">{counts.bySector.get(sector.id)||0} نظام · {sector.subcategories.length} تصنيف · {sector.isPublished?"منشور":"مخفي"}</span></summary>
          <div className="catalog-sector-body">
          <div style={{display:"flex",gap:9,alignItems:"center",flexWrap:"wrap"}}>
            <small>{sector.id}</small>
            <button type="button" className="inline-add" onClick={()=>{clearFilters();setSectorFilter(sector.id);document.querySelector(".catalog-admin-browser")?.scrollIntoView({block:"start"});}}>عرض أنظمة القطاع</button>
            <button disabled={busy} type="button" className="inline-add" onClick={()=>void renameSector(sector)}>تسمية</button>
            <button disabled={busy} type="button" className="inline-add" onClick={()=>void editSectorDetails(sector)}>الأيقونة والوصف</button>
            <button disabled={busy} type="button" className="inline-add" aria-label={`رفع ترتيب ${sector.name}`} onClick={()=>void moveSector(sector.id,-1)}>↑</button>
            <button disabled={busy} type="button" className="inline-add" aria-label={`خفض ترتيب ${sector.name}`} onClick={()=>void moveSector(sector.id,1)}>↓</button>
            <button disabled={busy} type="button" className="inline-add" onClick={()=>void toggleSector(sector)}>{sector.isPublished?"إخفاء":"نشر"}</button>
            <button disabled={busy} type="button" className="inline-add" onClick={()=>void deleteSector(sector)}>حذف آمن</button>
          </div>
          <div style={{display:"flex",flexWrap:"wrap",gap:8,marginTop:10}}>
            {[...sector.subcategories].sort((a,b)=>a.sortOrder-b.sortOrder).map(sub=><div key={sub.id} style={{padding:10,borderRadius:10,background:"#f3f6fa",display:"flex",flexWrap:"wrap",alignItems:"center",gap:7}}>
              <span>{sub.name} ({counts.bySubcategory.get(sector.id+"/"+sub.id)||0}) {sub.isPublished?"":"(مخفي)"}</span>
              <button disabled={busy} type="button" className="inline-add" onClick={()=>void renameSubcategory(sector,sub.id)}>تعديل</button>
              <button disabled={busy} type="button" className="inline-add" aria-label={`رفع ترتيب ${sub.name}`} onClick={()=>void moveSubcategory(sector,sub.id,-1)}>↑</button>
              <button disabled={busy} type="button" className="inline-add" aria-label={`خفض ترتيب ${sub.name}`} onClick={()=>void moveSubcategory(sector,sub.id,1)}>↓</button>
              <button disabled={busy} type="button" className="inline-add" onClick={()=>void toggleSubcategory(sector,sub.id)}>{sub.isPublished?"إخفاء":"نشر"}</button>
              <button disabled={busy} type="button" className="inline-add" onClick={()=>void deleteSubcategory(sector,sub.id)}>حذف</button>
            </div>)}
          </div>
          </div>
        </details>)}
      </div>
      <details className="catalog-sector-details catalog-add-sector"><summary>+ إضافة قطاع رئيسي أو تصنيف فرعي</summary><div className="catalog-sector-body">
      <form onSubmit={e=>void saveSector(e)} className="admin-form-grid" style={{marginBottom:20}}>
        <h3 style={{gridColumn:"1/-1"}}>إضافة قطاع رئيسي</h3>
        <label className="admin-field">الرمز الإنجليزي<input required pattern="[a-z0-9]+(-[a-z0-9]+)*" value={sectorDraft.id} onChange={e=>setSectorDraft(x=>({...x,id:e.target.value.toLowerCase()}))}/></label>
        <label className="admin-field">اسم القطاع<input required value={sectorDraft.name} onChange={e=>setSectorDraft(x=>({...x,name:e.target.value}))}/></label>
        <label className="admin-field">أيقونة<input value={sectorDraft.icon} onChange={e=>setSectorDraft(x=>({...x,icon:e.target.value}))}/></label>
        <label className="admin-field">الشرح<input value={sectorDraft.description} onChange={e=>setSectorDraft(x=>({...x,description:e.target.value}))}/></label>
        <button className="button" disabled={busy}>إضافة القطاع</button>
      </form>
      <form onSubmit={e=>void saveSubcategory(e)} className="admin-form-grid">
        <h3 style={{gridColumn:"1/-1"}}>إضافة تصنيف فرعي</h3>
        <label className="admin-field">القطاع الرئيسي<select required value={subDraft.sectorId} onChange={e=>setSubDraft(x=>({...x,sectorId:e.target.value}))}><option value="">اختر القطاع</option>{sectors.map(sector=><option key={sector.id} value={sector.id}>{sector.name}</option>)}</select></label>
        <label className="admin-field">رمز التصنيف<input required pattern="[a-z0-9]+(-[a-z0-9]+)*" value={subDraft.id} onChange={e=>setSubDraft(x=>({...x,id:e.target.value.toLowerCase()}))}/></label>
        <label className="admin-field">اسم التصنيف<input required value={subDraft.name} onChange={e=>setSubDraft(x=>({...x,name:e.target.value}))}/></label>
        <button className="button" disabled={busy}>إضافة التصنيف</button>
      </form>
      </div></details>
    </section>}
    {ready&&<section id="catalog-item-editor" tabIndex={-1} className="admin-content-card"><h2>{originalSlug?"تعديل النظام المخصص":"إضافة نظام مخصص"}</h2>
      {error&&<p role="alert" className="error-message">{error}</p>}{notice&&<p role="status" className="success-message">{notice}</p>}
      {draft.slug==="commerce-engine"&&<div className="field-hint" style={{padding:12,border:"1px solid #94bdb8",borderRadius:10,marginBottom:12}}>عرض محرك المتاجر. ابدأ بحفظ مسودة غير منشورة، ثم حمّل أسعار التملك وحدد الأربع قيم الموجبة بشكل مستقل واحفظها، ثم انشر العرض. لا يعتمد المحرك أسعارًا افتراضية. <a href="/stores" target="_blank" rel="noopener">معاينة مكتبة المتاجر ↗</a></div>}
      <form onSubmit={e=>void saveItem(e)} className="admin-form-grid">
        {field("الاسم",draft.name,v=>update("name",v))}
        <label className="admin-field">الرابط (Slug)<input required disabled={Boolean(originalSlug)} pattern="[a-z0-9]+(-[a-z0-9]+)*" value={draft.slug} onChange={e=>update("slug",e.target.value.toLowerCase())}/></label>
        <label className="admin-field">القطاع الرئيسي<select required value={draft.sectorId||""} onChange={e=>setDraft(d=>({...d,sectorId:e.target.value,subcategoryId:""}))}>
          <option value="">اختر القطاع</option>{sectors.map(sector=><option key={sector.id} value={sector.id}>{sector.name}</option>)}
        </select></label>
        <label className="admin-field">التصنيف الفرعي<select value={draft.subcategoryId||""} onChange={e=>update("subcategoryId",e.target.value||undefined)}>
          <option value="">بدون تصنيف فرعي</option>{sectors.find(sector=>sector.id===draft.sectorId)?.subcategories.map(sub=><option key={sub.id} value={sub.id}>{sub.name}</option>)}
        </select></label>
        {field("الأيقونة",draft.icon,v=>update("icon",v))}
        {field("الوصف",draft.description,v=>update("description",v),true)}
        <details><summary>تحسين الظهور في نتائج البحث (اختياري)</summary><p>اترك الحقول فارغة لاستخدام اسم النظام ووصفه تلقائيًا.</p><label className="admin-field">عنوان البحث<input value={draft.seoTitle??""} maxLength={65} onChange={e=>update("seoTitle",e.target.value)}/></label><label className="admin-field">وصف نتائج البحث<textarea value={draft.seoDescription??""} maxLength={160} rows={2} onChange={e=>update("seoDescription",e.target.value)}/></label></details>
        {field("المزايا — كل ميزة بسطر",draft.features.join("\n"),v=>update("features",v.split("\n").map(x=>x.trim()).filter(Boolean)),true)}
        {field("أقسام المعاينة — كل قسم بسطر",draft.modules.join("\n"),v=>update("modules",v.split("\n").map(x=>x.trim()).filter(Boolean)),true)}
        <label className="admin-field">محرك المعاينة التفاعلية الكاملة
          <select value={draft.demoSlug??""} onChange={e=>update("demoSlug",e.target.value)}>
            <option value="">معاينة عامة دون نظام قطاع جاهز</option>
            {Object.keys(interactiveDemoPaths).map(slug=><option key={slug} value={slug}>{sectorTemplates.find(template=>template.slug===slug)?.name??slug}</option>)}
          </select>
          <small>يمكن استخدام المحرك نفسه لأكثر من نظام مخصص بهوية ومزايا وسعر مختلف. محرك المعاينة يعرض بيانات تجريبية منفصلة عن قاعدة بيانات العملاء.</small>
        </label>
        <div id="catalog-cover-editor" tabIndex={-1} style={{gridColumn:"1 / -1",display:"grid",gap:10,padding:14,border:"1px solid #d9e2ec",borderRadius:12}}>
        <h3 style={{margin:0}}>غلاف بطاقة النظام في المعرض</h3>
        <p style={{margin:0}}>{draft.imageUrl?"الغلاف الحالي: صورة مخصصة":"الغلاف الحالي: معاينة تلقائية من واجهة النظام"}</p>
        {field("رابط الصورة HTTPS أو ملف مرفوع",draft.imageUrl,v=>update("imageUrl",v))}
        <label className="admin-field">رفع أو استبدال صورة البطاقة (PNG أو JPG أو WebP، 5 ميجابايت)
          <input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy||uploading} onChange={e=>void uploadImage(e)} />
          {uploading&&<small>جارٍ رفع الصورة…</small>}
          {draft.imageUrl&&<img src={draft.imageUrl} alt="معاينة صورة النظام المخصص" style={{maxWidth:230,maxHeight:155,objectFit:"contain",borderRadius:12}} />}
        </label>
        <div className="admin-actions">
          <button type="button" className="button button-outline" disabled={busy||uploading||!draft.imageUrl} onClick={()=>{update("imageUrl","");setNotice("تمت إزالة الغلاف المخصص. احفظ النظام لتطبيق المعاينة التلقائية.");}}>إزالة الصورة واستخدام واجهة HTML</button>
        </div>
        <small>عند إزالة الصورة، تعرض البطاقة لقطة تلقائية من ملف HTML المرفوع (أو المعاينة المدمجة إن لم يوجد ملف). يفتح الضغط عليها المعاينة التفاعلية الكاملة. اضغط حفظ النظام المخصص لتطبيق التغييرات.</small>
        </div>
        <label className="admin-field">رفع أو استبدال ملف HTML للمعاينة (حتى 10 ميجابايت)
          <input type="file" accept=".html,.htm,text/html" disabled={busy||uploading} onChange={e=>void uploadHtml(e)}/>
          <small>{draft.previewHtmlName||"المعاينة المدمجة الحالية ستظل كما هي حتى رفع ملف جديد."}</small>
        </label>
        <div className="admin-actions"><button type="button" className="button button-outline" disabled={uploading||busy} onClick={showLivePreview}>معاينة تفاعلية قبل الحفظ</button>{(draft.previewHtml||draft.previewAssetId)&&<button type="button" className="button button-outline" onClick={()=>{setDraft(d=>({...d,previewHtml:"",previewHtmlName:"",previewAssetId:undefined,hasPreviewHtml:false}));setHtmlPreview(false);}}>إزالة ملف HTML والعودة للمعاينة المدمجة</button>}</div>
        {htmlPreview&&draft.previewHtml&&<div id="catalog-html-preview" style={{gridColumn:"1 / -1"}}><div className="admin-actions"><button type="button" onClick={()=>setPreviewDevice("desktop")}>كمبيوتر</button><button type="button" onClick={()=>setPreviewDevice("mobile")}>موبايل</button><button type="button" onClick={()=>setHtmlPreview(false)}>إغلاق المعاينة</button></div><iframe title="معاينة HTML قبل الحفظ" srcDoc={isolatedDemoHtml(draft.previewHtml)} sandbox="allow-scripts allow-modals" referrerPolicy="no-referrer" style={{width:previewDevice==="mobile"?390:"100%",maxWidth:"100%",height:"65vh",border:0}}/></div>}
        {field("رابط النظام التفاعلي المنشور HTTPS — الصق رابط المعاينة هنا",draft.previewUrl,v=>update("previewUrl",v))}
        {draft.slug!=="commerce-engine"&&<label className="admin-field">مرجع السعر القديم / سعر تأسيس منتج جديد (جنيه)<input type="number" min="0" step="0.01" value={draft.basePrice??""} onChange={e=>update("basePrice",e.target.value===""?null:Number(e.target.value))}/></label>}
        {originalSlug&&<OwnershipAdmin key={originalSlug+":"+version} scope="sector" productKey={originalSlug} base={draft.basePrice}/>}
        <p className="field-hint" style={{gridColumn:"1 / -1"}}>تُدار الإضافات وأسعارها من قسم الإضافات المركزي في لوحة الإدارة؛ لا توجد أسعار منفصلة لهذا النظام.</p>
        <label className="admin-field">ترتيب الظهور<input type="number" value={draft.sortOrder} onChange={e=>update("sortOrder",Number(e.target.value))}/></label>
        <label className="check-row"><input type="checkbox" checked={draft.published} onChange={e=>update("published",e.target.checked)}/> منشور في المعرض</label>
        <div className="admin-actions"><button type="submit" className="button" disabled={busy||uploading}>{busy?"جارٍ الحفظ…":"حفظ النظام المخصص"}</button></div>
      </form>
      <p className="field-hint">الحذف النهائي يزيل النظام من قائمة المعرض بعد التأكيد؛ لا يحذف طلبات العملاء السابقة أو الملفات المشتركة. الصور تُرفع عبر خدمة الوسائط المحمية في الخادم. الفيديوهات تُدرج كرابط بعد التحقق من صلاحياتها.</p>
    </section>}
  </div>;
}
