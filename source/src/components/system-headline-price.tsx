"use client";

import AddonPrice from "./addon-price";
import {ownershipName,type OwnershipPrices} from "./ownership-selector";
import {SystemPromotionPrice,useCurrentOwnership} from "./system-promotion-price";

export type SystemHeadlineOffer={
 featuredMode?:"rent"|"copy"|"code";availableTariffs?:number;
 ownershipPrices?:OwnershipPrices|null;basePrice?:number|null;
};

export default function SystemHeadlinePrice({item,locale,placement}:{item:SystemHeadlineOffer;locale:"ar"|"en";placement:"home"|"showcase"|"gallery"}){
 const en=locale==="en",tier=item.featuredMode??"copy";
 const prices=useCurrentOwnership(item.ownershipPrices);
 const raw=prices?.[tier],price=typeof raw?.price==="number"&&Number.isFinite(raw.price)&&raw.price>=0?raw:undefined;
 const fallback=tier==="copy"&&typeof item.basePrice==="number"&&Number.isFinite(item.basePrice)&&item.basePrice>=0?item.basePrice:null;
 const label=tier!=="copy"?ownershipName(tier,en)+":":placement==="home"?(en?"Licensed copy:":"النسخة التشغيلية:"):(en?"Licensed copy total:":"إجمالي النسخة التشغيلية:");
 const suffix=tier==="rent"?(en?" / year":" / سنة"):"";
 const baseLabel=placement==="showcase"?label:(en?"Base price:":"السعر الأساسي:");
 const unavailable=placement==="gallery"?(en?"Price pending admin setup":"السعر يُحدد من لوحة الإدارة"):placement==="showcase"?(en?"Custom quote required":"التكلفة وفق عرض سعر مخصص"):(en?"Price on request":"السعر حسب العرض");
 const Amount=placement==="showcase"?"small":"strong";
 return <span style={{display:"block",fontWeight:800,color:placement==="home"?"inherit":"#203958"}}>
  <Amount data-system-headline-mode={tier}>{price
   ?placement==="home"&&!price.promotion?<>{label} <AddonPrice item={price} locale={locale} suffix={suffix}/></>:<SystemPromotionPrice price={price} locale={locale} label={label} suffix={suffix}/>
   :fallback!==null?<>{baseLabel} {fallback.toLocaleString(en?"en-EG":"ar-EG",{maximumFractionDigits:2})} {en?"EGP":"ج.م"}</>
   :unavailable}</Amount>
  {item.availableTariffs===3&&<small style={{display:"block",fontWeight:600,marginTop:3}}>{en?"Three pricing options. See the system details.":"٣ خيارات للتسعير. شوف التفاصيل جوّه النظام."}</small>}
 </span>;
}
