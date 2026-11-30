"use client";
import {SystemPromotionPrice} from "@/components/system-promotion-price";
import type {OwnershipPrice} from "@/components/ownership-selector";
import AddonPrice from "@/components/addon-price";
import { useEffect, useMemo, useState } from "react";
import { loadGuestWorkspace, loadAccountWorkspace, saveGuestWorkspace } from "@/lib/customer-workspace";
type PreviewAddon={list_price?:number|string;discount_percent?:number|string;code:string;name:string;price:number;pricingType:"fixed"|"monthly"|"yearly"|"per_page";isRequired?:boolean};
import Link from "next/link";
import { isolatedDemoHtml, interactiveDemoPaths, type SectorTemplate } from "@/lib/sector-catalog";
import SectorInteractiveDemo,{isInteractiveSector} from "@/components/sector-interactive-demo";
import {englishDemoLabel,englishTemplateLabel,englishTemplateFeatures} from "@/lib/sector-en";

export default function SectorPreview({template,demoSlug,previewHtml,demoDocumentUrl,pricedAddons=[],basePrice=null,copyPricing,locale="ar",hasPublicHeading=false}: {hasPublicHeading?:boolean;template: SectorTemplate;demoSlug?:string;previewHtml?:string;demoDocumentUrl?:string;pricedAddons?:PreviewAddon[];basePrice?:number|null;copyPricing?:OwnershipPrice;locale?:"ar"|"en"}) {const PreviewHeading=hasPublicHeading?"h2":"h1";const en=locale==="en";const base=en?"/en":"";const t=(ar:string,english:string)=>en?english:ar;
  // Keep srcdoc stable across state updates and mobile viewport changes.
  const demoDocument=useMemo(()=>previewHtml?isolatedDemoHtml(previewHtml):undefined,[previewHtml]);
  const [active,setActive]=useState(template.modules[0]);
  const [embedded,setEmbedded]=useState(false);
  const [fullScreen,setFullScreen]=useState(false);
  const [immersive,setImmersive]=useState(false);
  useEffect(()=>{if(!immersive)return;const previous=document.body.style.overflow;document.body.style.overflow="hidden";return()=>{document.body.style.overflow=previous};},[immersive]);
  useEffect(()=>{const params=new URLSearchParams(window.location.search);setEmbedded(params.get("embedded")==="1");setImmersive(params.get("fullscreen")==="1");},[]);
  useEffect(()=>{const sync=()=>setFullScreen(Boolean(document.fullscreenElement));document.addEventListener("fullscreenchange",sync);return()=>document.removeEventListener("fullscreenchange",sync);},[]);
  const [previewMode,setPreviewMode]=useState<"full"|"simple">(demoSlug||previewHtml||demoDocumentUrl?"full":"simple");
  const [rows,setRows]=useState(template.sampleRows);
  const [selectedAddons,setSelectedAddons]=useState<string[]>(()=>pricedAddons.filter(a=>a.isRequired&&a.code!=="extra_page").map(a=>a.code));
  const pageAddon=pricedAddons.find(a=>a.code==="extra_page");
  const minExtra=pageAddon?.isRequired?1:0;
  const [extraPages,setExtraPages]=useState(minExtra);
  const [name,setName]=useState("");
  const [brand,setBrand]=useState("#203958");
  const [customTitle,setCustomTitle]=useState("");
  const [showForm,setShowForm]=useState(false);
  useEffect(()=>{
    if(new URLSearchParams(window.location.search).get("fullscreen")==="1")return;
    const guest=loadGuestWorkspace();
    if(guest.sectorSlug===template.slug){
      setSelectedAddons([...new Set([...(Array.isArray(guest.sectorAddonCodes)?guest.sectorAddonCodes.filter(code=>code!=="extra_page"&&pricedAddons.some(item=>item.code===code)):[]),...pricedAddons.filter(a=>a.isRequired&&a.code!=="extra_page").map(a=>a.code)])]);
      setExtraPages(pageAddon?Math.min(5,Math.max(minExtra,(guest.sectorAddonCodes?.includes("extra_page")?guest.sectorAddonQuantities?.extra_page??1:0))):0);
      if(guest.businessName)setCustomTitle(guest.businessName);
      if(guest.businessDescription)setCustomDescription(guest.businessDescription);
      if(guest.brandColor)setBrand(guest.brandColor);
    }
    saveGuestWorkspace({sectorSlug:template.slug,sectorName:template.name,source:"preview",...(guest.sectorSlug!==template.slug?{sectorAddonCodes:pricedAddons.filter(a=>a.isRequired).map(a=>a.code),sectorAddonQuantities:{}}:{})});
  },[template.slug,template.name]);

  const [logoData,setLogoData]=useState("");
  const [customDescription,setCustomDescription]=useState("");
  const [logoError,setLogoError]=useState("");
  const [logoNotice,setLogoNotice]=useState("");
  const uploadLogo=async(file?:File)=>{
    if(!file)return;
    if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>2*1024*1024){setLogoError("الشعار يجب أن يكون PNG أو JPG أو WebP وأقل من 2 ميجابايت.");return;}
    setLogoError("");
    const reader=new FileReader();
    reader.onload=()=>{if(typeof reader.result==="string")setLogoData(reader.result);};
    reader.readAsDataURL(file);
    try{
      const response=await fetch("/api/customer/auth/workspace/logo",{method:"POST",credentials:"include",headers:{"Content-Type":file.type},body:file});
      if(response.ok)setLogoNotice("الشعار محفوظ بشكل خاص داخل حسابك.");
      else if(response.status===401)setLogoNotice("الشعار ظاهر في هذه المعاينة فقط. سجّل الدخول لحفظه في حسابك.");
      else throw Error("Unable to upload logo");
    }catch{setLogoError("تعذر حفظ الشعار في الحساب. المعاينة المحلية ما زالت تعمل.");}
  };
  useEffect(()=>{
    if(new URLSearchParams(window.location.search).get("fullscreen")==="1")return;
    let active=true;
    let url:string|null=null;
    void loadAccountWorkspace().then(account=>{
      if(!active||!account)return;
      const guest=loadGuestWorkspace();
      if(account.sectorSlug===template.slug){
        if(account.businessName&&!guest.businessName)setCustomTitle(account.businessName);
        if(account.brandColor&&!guest.brandColor)setBrand(account.brandColor);
        if(account.businessDescription&&!guest.businessDescription)setCustomDescription(account.businessDescription);
      }
      return fetch("/api/customer/auth/workspace/logo",{credentials:"include",cache:"no-store"});
    }).then(async response=>{
      if(!active||!response?.ok)return;
      const blob=await response.blob();
      if(!active)return;
      url=URL.createObjectURL(blob);
      setLogoData(url);
    }).catch(()=>undefined);
    return()=>{active=false;if(url)URL.revokeObjectURL(url);};
  },[template.slug]);
  return <main data-catalog-immersive={immersive?"true":undefined} lang={locale} dir={en?"ltr":"rtl"} style={{maxWidth:"none",width:"100%",margin:0,padding:embedded||fullScreen||immersive?0:"12px",minHeight:embedded?"100%":"100dvh",boxSizing:"border-box"}}>
    <style>{`main[data-catalog-immersive=true]{position:relative;z-index:200;background:white} @media(max-width:760px){main[data-catalog-immersive=true]{position:fixed;inset:0;overflow:auto;overscroll-behavior:contain;z-index:2147483000}main[data-catalog-immersive=true] iframe{overscroll-behavior:contain}}main[data-catalog-immersive=true] iframe{min-height:0!important;height:100vh!important;height:100dvh!important} @media(max-width:700px){.sector-preview-grid{grid-template-columns:1fr!important}.sector-preview-nav{display:flex;overflow-x:auto;gap:5px}.sector-preview-nav button{min-width:max-content}}`}</style>
    {(previewHtml || demoDocumentUrl || (demoSlug && interactiveDemoPaths[demoSlug])) && previewMode==="full" ? <section aria-label={t("المعاينة التفاعلية الكاملة","Full interactive demo")} style={{background:"white",border:fullScreen||immersive?0:"1px solid #e2e8f0",borderRadius:fullScreen||immersive?0:12,overflow:"hidden",width:"100%"}}>
      <iframe title={en?`${englishTemplateLabel(template.slug,template.name)} interactive demo`:`معاينة ${template.name} التفاعلية الكاملة`} src={demoDocumentUrl||(previewHtml?undefined:demoSlug?interactiveDemoPaths[demoSlug]:undefined)} srcDoc={demoDocument} loading="eager" referrerPolicy="no-referrer" sandbox={previewHtml||demoDocumentUrl?"allow-scripts allow-modals":"allow-scripts allow-forms allow-modals"} style={{width:"100%",height:fullScreen||immersive?"100dvh":"calc(100dvh - 110px)",minHeight:embedded?360:480,border:0,display:"block"}} />
      <p style={{fontSize:14,fontWeight:600,padding:"8px 14px",color:"#64748b"}}>{t("المعاينة تفاعلية وبياناتها تجريبية داخل المتصفح؛ ليست متصلة ببيانات العملاء أو بالفوترة الحقيقية.","This demo uses sample browser data; it is not connected to live customers or billing.")}</p>
    </section> : <div className="sector-preview-grid" style={{display:"grid",gridTemplateColumns:"minmax(0,230px) minmax(0,1fr)",gap:16}}> 
      <nav className="sector-preview-nav" aria-label={t("أقسام النموذج","Demo sections")} style={{background:brand,color:"white",borderRadius:16,padding:14,alignSelf:"start"}}>
        {template.modules.map(module=><button key={module} onClick={()=>setActive(module)} aria-current={active===module?"page":undefined} style={{display:"block",width:"100%",textAlign:"right",marginBottom:5,padding:12,borderRadius:9,border:0,cursor:"pointer",background:active===module?"#ffffff30":"transparent",color:"white",fontWeight:active===module?700:400}}>{module}</button>)}
      </nav>
      <section style={{minWidth:0}}>
        {isInteractiveSector(template.slug)?<SectorInteractiveDemo slug={template.slug} active={active} brand={brand} onNavigate={setActive}/>:<>
        <h2 style={{color:brand,marginTop:4}}>{active}</h2>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(155px,1fr))",gap:12,marginBottom:20}}>
          {template.sampleStats.map(stat=><div key={stat.label} style={{background:"white",border:"1px solid #e2e8f0",borderRadius:14,padding:18}}><small style={{color:"#64748b"}}>{stat.label}</small><strong style={{display:"block",fontSize:23,color:brand,marginTop:10}}>{stat.value}</strong></div>)}
        </div>
        <section style={{background:"white",padding:20,border:"1px solid #e2e8f0",borderRadius:16}}>
          <div style={{display:"flex",gap:12,justifyContent:"space-between",flexWrap:"wrap",alignItems:"center"}}>
            <h3>{t("سجلات تجريبية —","Sample records —")} {en?englishDemoLabel(active):active}</h3>
            <button onClick={()=>setShowForm(x=>!x)} style={{background:brand,color:"white",border:0,borderRadius:8,padding:"10px 15px",cursor:"pointer"}}>{t("+ إضافة سجل تجريبي","+ Add demo record")}</button>
          </div>
          {showForm && <form onSubmit={e=>{e.preventDefault();if(!name.trim())return;setRows(r=>[{name:name.trim(),detail:"أضيف في المعاينة فقط",status:"جديد"},...r]);setName("");setShowForm(false);}} style={{display:"flex",flexWrap:"wrap",gap:10,marginBottom:18}}>
            <input aria-label={t("اسم السجل","Record name")} required maxLength={80} placeholder={t("اسم السجل","Record name")} value={name} onChange={e=>setName(e.target.value)} style={{padding:10,border:"1px solid #cbd5e1",borderRadius:8,flex:1}}/>
            <button type="submit" style={{background:brand,color:"white",padding:"10px 15px",border:0,borderRadius:8}}>{t("حفظ تجريبي","Save sample")}</button>
          </form>}
          <div style={{overflowX:"auto"}}><table style={{width:"100%",borderCollapse:"collapse",textAlign:en?"left":"right"}}><thead><tr>{(en?["Name","Details","Status","Action"]:["الاسم","التفاصيل","الحالة","إجراء"]).map(h=><th key={h} style={{padding:12,borderBottom:"1px solid #e2e8f0"}}>{h}</th>)}</tr></thead><tbody>{rows.map((row,index)=><tr key={index}><td style={{padding:12}}>{row.name}</td><td style={{padding:12}}>{row.detail}</td><td style={{padding:12}}>{row.status}</td><td><button onClick={()=>setRows(r=>r.filter((_,i)=>i!==index))} style={{padding:8,border:0,color:"#b91c1c",background:"transparent",cursor:"pointer"}}>حذف تجريبي</button></td></tr>)}</tbody></table></div>
          <p style={{fontSize:14,fontWeight:600,color:"#64748b",lineHeight:1.9}}>{en?"All preview data is simulated. Changes remain in this browser and do not define the final product.":`${template.note} التغييرات مؤقتة داخل المتصفح الحالي ولا تمثل مواصفات النظام النهائي.`}</p>
        </section>
        </>}
      </section>
    </div>}
    {!embedded && !immersive && <details id="customize" style={{marginTop:24,background:"#f8fafc",border:"1px solid #dce5f0",borderRadius:14,padding:14}}>
      <summary style={{cursor:"pointer",fontWeight:800,color:"#203958",padding:10}}>{t("اختر هذا النظام وخصص طلبك: الشعار والاسم والألوان والإضافات","Select and customize: logo, name, colors and add-ons")}</summary>
      <div style={{marginTop:18}}>
    <section style={{background:"white",borderRadius:18,border:"1px solid #e2e8f0",padding:20,marginBottom:18}}>
      <PreviewHeading style={{margin:"0 0 8px",color:brand,display:"flex",alignItems:"center",gap:10}}>{logoData?<img src={logoData} alt={t("شعار النشاط التجريبي","Demo business logo")} style={{width:48,height:48,objectFit:"contain"}}/>:template.icon} {customTitle || (en?englishTemplateLabel(template.slug,template.name):template.name)}</PreviewHeading>
      <p style={{color:"#64748b",lineHeight:1.8}}>{customDescription||template.description}</p>
      <div style={{display:"flex",gap:12,flexWrap:"wrap",alignItems:"end"}}>
        <label style={{display:"grid",gap:5}}>{t("اسم النشاط التجريبي","Demo business name")}<input value={customTitle} onChange={e=>{setCustomTitle(e.target.value);saveGuestWorkspace({businessName:e.target.value,sectorSlug:template.slug,sectorName:template.name,source:"preview"});}} placeholder={template.name} maxLength={50} style={{padding:10,border:"1px solid #cbd5e1",borderRadius:8}}/></label>
        <label style={{display:"grid",gap:5}}>{t("لون الهوية","Brand color")}<input aria-label={t("لون الهوية","Brand color")} type="color" value={brand} onChange={e=>{setBrand(e.target.value);saveGuestWorkspace({brandColor:e.target.value,sectorSlug:template.slug,sectorName:template.name,source:"preview"});}} style={{height:43,width:74,border:0}}/></label>
      </div>
      <div style={{display:"flex",gap:12,flexWrap:"wrap",alignItems:"end",marginTop:14}}>
        <label style={{display:"grid",gap:5,flex:"1 1 260px"}}>{t("وصف النشاط التجريبي","Business description")}<input value={customDescription} onChange={e=>{setCustomDescription(e.target.value);saveGuestWorkspace({businessDescription:e.target.value,sectorSlug:template.slug,sectorName:template.name,source:"preview"});}} maxLength={200} placeholder="اكتب النص الذي تريده في نموذجك" style={{padding:10,border:"1px solid #cbd5e1",borderRadius:8}}/></label>
        <label style={{display:"grid",gap:5,flex:"1 1 200px"}}>{t("ارفع شعارك (للمعاينة فقط)","Upload a logo (for preview only)")}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>uploadLogo(e.target.files?.[0])} /></label>
      </div>
      {logoError&&<p role="alert" style={{color:"#b91c1c"}}>{logoError}</p>}
      {logoNotice&&<p role="status" style={{color:"#166534"}}>{logoNotice}</p>}
    </section>
    <section aria-label={t("الخصائص والإضافات القابلة للتخصيص","Customizable features and add-ons")} style={{background:"#fff",border:"1px solid #dce5f0",borderRadius:14,padding:16,marginBottom:16}}>
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:9}}><div><h2 style={{fontSize:20,margin:"0 0 6px",color:brand}}>{t("المزايا والإضافات الخاصة بالنظام","Solution features and add-ons")}</h2><p style={{margin:0,color:"#60728a",fontSize:14,fontWeight:600}}>اختر ما تحتاجه؛ البنود المدفوعة تُراجع داخل التسعير الرسمي، ولا تُنشئ فاتورة أو طلب شراء من هنا.</p></div><strong>{copyPricing?.promotion?<SystemPromotionPrice price={copyPricing} locale={locale} label={t("سعر الأساس:","Base price:")}/>:basePrice===null?t("سعر النظام حسب العرض المعتمد","Price on request"):`${t("سعر الأساس:","Base price:")} ${basePrice.toLocaleString(en?"en-EG":"ar-EG")} ${t("ج.م","EGP")}`}</strong></div>
      {(template.features||[]).length>0&&<p style={{lineHeight:1.9,fontSize:14}}>{t("يشمل النموذج:","The demo includes:")} {(en?englishTemplateFeatures(template.slug,template.features):template.features).join(" · ")}</p>}
      {pricedAddons.some(a=>a.code==="extra_page")&&<div className="select-card" style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:12,flexWrap:"wrap",marginBlock:10}}><span className="select-card-copy"><strong>{t("صفحات إضافية","Additional pages")}</strong><small>{t("حتى خمس صفحات إضافية","Up to five additional pages")}</small><AddonPrice item={pricedAddons.find(a=>a.code==="extra_page")??{price:1000}} locale={locale} prefix="+" suffix={t(" / صفحة"," / page")}/></span><span className="page-quantity"><button type="button" disabled={extraPages<=minExtra} onClick={()=>{const n=Math.max(minExtra,extraPages-1);setExtraPages(n);saveGuestWorkspace({sectorAddonCodes:[...selectedAddons,...(n?["extra_page"]:[])],sectorAddonQuantities:{...loadGuestWorkspace().sectorAddonQuantities,extra_page:n||1}})}} aria-label={t("تقليل الصفحات","Remove page")}>−</button><output aria-live="polite">{extraPages}</output><button type="button" disabled={extraPages>=5} onClick={()=>{const n=Math.min(5,extraPages+1);setExtraPages(n);saveGuestWorkspace({sectorAddonCodes:[...selectedAddons,"extra_page"],sectorAddonQuantities:{...loadGuestWorkspace().sectorAddonQuantities,extra_page:n}})}} aria-label={t("زيادة الصفحات","Add page")}>+</button></span></div>}
      {pricedAddons.length>0?<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,230px),1fr))",gap:10,margin:"12px 0"}}>
       {pricedAddons.filter(addon=>addon.code!=="extra_page").map(addon=><label key={addon.code} style={{display:"flex",gap:10,border:"1px solid #dce5ee",borderRadius:9,padding:12,alignItems:"center",flexWrap:"wrap"}}>
         <input type="checkbox" disabled={addon.isRequired} checked={selectedAddons.includes(addon.code)||addon.isRequired===true} onChange={event=>setSelectedAddons(previous=>{const next=event.target.checked?[...new Set([...previous,addon.code])]:previous.filter(code=>code!==addon.code);saveGuestWorkspace({sectorSlug:template.slug,sectorName:template.name,sectorAddonCodes:[...next,...(extraPages?["extra_page"]:[])],source:"preview"});return next})}/>
         <span style={{flex:"1 1 120px"}}>{addon.name}</span><AddonPrice item={addon} locale={locale} suffix={addon.pricingType==="monthly"?t(" / شهر"," / month"):addon.pricingType==="yearly"?t(" / سنة"," / year"):addon.pricingType==="per_page"?t(" / صفحة"," / page"):""}/>
       </label>)}
      </div>:<p style={{fontSize:14,fontWeight:600,color:"#60728a"}}>{t("لا توجد إضافات قطاعية محددة الأسعار لهذا النموذج حاليًا.","No priced sector add-ons have been published for this demo.")}</p>}
      <div role="status" style={{background:"#f1f5f9",padding:16,borderRadius:12,display:"grid",gap:8}}>
        <strong>{t("ملخص سعر النظام الجاهز وإضافاته","Ready-made system and add-on pricing")}</strong>
        <div>{t("سعر الكتالوج الأساسي","Catalog base price")}: {basePrice===null?t("لم يحدده المسؤول بعد","Not set by admin yet"):`${basePrice.toLocaleString(en?"en-EG":"ar-EG")} ${t("ج.م","EGP")}`}</div>
        <div>{t("الإضافات لمرة واحدة","One-time add-ons")}: {(pricedAddons.filter(a=>selectedAddons.includes(a.code)&&(a.pricingType==="fixed"||a.pricingType==="per_page")).reduce((sum,a)=>sum+a.price,0)+extraPages*(pricedAddons.find(a=>a.code==="extra_page")?.price??0)).toLocaleString(en?"en-EG":"ar-EG")} {t("ج.م","EGP")}</div>
        <strong>{t("الإجمالي المبدئي لمرة واحدة","Estimated one-time total")}: {basePrice===null?t("بانتظار سعر الكتالوج","Awaiting catalog price"):`${(basePrice+(pricedAddons.filter(a=>selectedAddons.includes(a.code)&&(a.pricingType==="fixed"||a.pricingType==="per_page")).reduce((sum,a)=>sum+a.price,0)+extraPages*(pricedAddons.find(a=>a.code==="extra_page")?.price??0))).toLocaleString(en?"en-EG":"ar-EG")} ${t("ج.م","EGP")}`}</strong>
        <div>{t("إضافات شهرية","Monthly add-ons")}: {pricedAddons.filter(a=>selectedAddons.includes(a.code)&&a.pricingType==="monthly").reduce((sum,a)=>sum+a.price,0).toLocaleString(en?"en-EG":"ar-EG")} {t("ج.م/شهر","EGP/month")}</div>
        <div>{t("إضافات سنوية","Yearly add-ons")}: {pricedAddons.filter(a=>selectedAddons.includes(a.code)&&a.pricingType==="yearly").reduce((sum,a)=>sum+a.price,0).toLocaleString(en?"en-EG":"ar-EG")} {t("ج.م/سنة","EGP/year")}</div>
        <small>{t("أضف من لوحة الإدارة أسعار الصفحات الإضافية والشعار والهوية والدومين والاستضافة كبنود مستقلة؛ لن نعيد تسعير باقة موقع جديدة.","Set prices for extra pages, logo, identity, domain and hosting as catalog add-ons in admin; no new website package is selected.")}</small>
      </div>
    </section>

    {(previewHtml || demoDocumentUrl || (demoSlug && interactiveDemoPaths[demoSlug])) && <section aria-label={t("نوع المعاينة","Demo type")} style={{background:"#fff",border:"1px solid #dce5f0",borderRadius:14,padding:12,marginBottom:16,display:"flex",gap:9,flexWrap:"wrap",alignItems:"center"}}>
      <strong style={{marginInlineEnd:8}}>{t("اختر طريقة تجربة النظام:","Choose a demo view:")}</strong>
      <button type="button" onClick={()=>setPreviewMode("full")} aria-pressed={previewMode==="full"} style={{background:previewMode==="full"?brand:"#edf3f8",color:previewMode==="full"?"white":"#203958",border:0,borderRadius:9,padding:"10px 13px",cursor:"pointer"}}>المعاينة التفاعلية الكاملة</button>
      <button type="button" onClick={()=>setPreviewMode("simple")} aria-pressed={previewMode==="simple"} style={{background:previewMode==="simple"?brand:"#edf3f8",color:previewMode==="simple"?"white":"#203958",border:0,borderRadius:9,padding:"10px 13px",cursor:"pointer"}}>المعاينة المبسطة</button>
      {!previewHtml&&!demoDocumentUrl&&demoSlug&&<a href={interactiveDemoPaths[demoSlug]} target="_blank" rel="noopener noreferrer" style={{marginInlineStart:"auto",color:"#174e83",textDecoration:"underline"}}>{t("فتح النظام في نافذة كاملة ↗","Open full-screen demo ↗")}</a>}
    </section>}

      </div>
    </details>}
  </main>;
}
