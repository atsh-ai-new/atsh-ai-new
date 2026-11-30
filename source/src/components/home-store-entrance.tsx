import Link from "next/link";
import "./home-store-entrance.css";
import {themes,sectors} from "../../commerce-engine/src/themes.js";
import {commerceFields} from "@/lib/commerce-experience";

export default function HomeStoreEntrance({locale}:{locale:"ar"|"en"}){
 const en=locale==="en",base=en?"/en":"",t=(ar:string,english:string)=>en?english:ar;
 const examples=[
  {id:"fashion-atelier",ar:"الأزياء",en:"Fashion"},
  {id:"electronics-gridline",ar:"الإلكترونيات",en:"Electronics"},
  {id:"furniture-atelier",ar:"الأثاث",en:"Furniture"},
 ];
 return <article className="package-card home-store-entrance" data-home-store-entrance>
  <Link className="home-store-visual" href={base+"/stores"} aria-label={t("معرض تصاميم المتاجر الإلكترونية","Online store design gallery")}>
   {examples.map(x=><div key={x.id}><img src={"/store-identities/"+x.id+".webp"} alt="" loading="lazy"/><span>{en?x.en:x.ar}</span></div>)}
  </Link>
  <span className="package-kicker">{t("استوديو التجارة الإلكترونية","Commerce studio")}</span>
  <h3>{t("المتاجر الإلكترونية","Online stores")}</h3>
  <p>{t("اختر هوية متجرك وعِش تجربة البيع والشراء من عرض المنتج حتى التسليم والاسترجاع.","Find your store identity and experience buying and selling, from product discovery to delivery and returns.")}</p>
  <div className="home-store-metrics">
   {[[themes.length,t("تصميم","Designs")],[sectors.length,t("نشاط","Industries")],[commerceFields.length,t("مجالات","Fields")]].map(([number,label])=><div key={label}><strong>{number}</strong><small>{label}</small></div>)}
  </div>
  <div className="home-store-fields">{commerceFields.map(f=><span key={f.id}>{en?f.en:f.ar}</span>)}</div>
  <p className="home-store-journey">{t("تسوق · طلبات ومخزون · شحن وإرجاع · لوحة التاجر","Shopping · Orders & inventory · Delivery & returns · Merchant dashboard")}</p>
  <Link className="button button-outline package-cta" href={base+"/stores/fashion-atelier"}>{t("جرّب متجرًا تفاعليًا","Try an interactive store")} {en?"→":"←"}</Link>
  <Link className="button button-primary package-cta" href={base+"/stores"}>{t("استكشف جميع المتاجر","Explore all stores")} {en?"→":"←"}</Link>
 </article>;
}
