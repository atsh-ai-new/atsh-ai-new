"use client";

import {useEffect,useState} from "react";
import type {OwnershipPrice,OwnershipPrices} from "./ownership-selector";

export const cairoOfferEnd=(date:string,locale:"ar"|"en")=>new Intl.DateTimeFormat(locale==="ar"?"ar-EG":"en-EG",{
 timeZone:"Africa/Cairo",dateStyle:"medium",timeStyle:"short"
}).format(new Date(date));

export function ownershipAtTime(price:OwnershipPrice|undefined,now:number):OwnershipPrice|undefined{
 const offer=price?.promotion;
 if(!price||!offer||Date.parse(offer.endsAt)>now)return price;
 if(offer.fallback&&Date.parse(offer.fallback.endsAt)>now){
  const next=offer.fallback;
  return {...price,price:next.price,discount_percent:next.discount_percent,promotion:{...offer,endsAt:next.endsAt,fallback:null}};
 }
 return {...price,price:offer.regularPrice,discount_percent:offer.regularDiscount,promotion:undefined};
}
export function useCurrentOwnership(prices?:OwnershipPrices|null){
 // A stable first render avoids hydration skew between server rendering and the browser.
 const [now,setNow]=useState(0);
 useEffect(()=>{
  let timer:ReturnType<typeof setTimeout>|undefined;
  const deadlines=Object.values(prices??{}).flatMap(p=>p.promotion?[p.promotion.endsAt,p.promotion.fallback?.endsAt]:[])
   .filter((date):date is string=>Boolean(date)).map(Date.parse);
  if(!deadlines.length)return;
  const refresh=()=>{
   if(timer)clearTimeout(timer);
   const time=Date.now();setNow(time);
   const next=Math.min(...deadlines.filter(date=>date>time));
   if(Number.isFinite(next))timer=setTimeout(refresh,Math.min(next-time+10,2_000_000_000));
  };
  refresh();window.addEventListener("focus",refresh);document.addEventListener("visibilitychange",refresh);
  return()=>{if(timer)clearTimeout(timer);window.removeEventListener("focus",refresh);document.removeEventListener("visibilitychange",refresh)};
 },[prices]);
 if(!prices)return prices;
 return Object.fromEntries(Object.entries(prices).map(([mode,price])=>[mode,ownershipAtTime(price,now)])) as OwnershipPrices;
}

export function SystemPromotionPrice({price,locale,label,suffix=""}:{price:OwnershipPrice;locale:"ar"|"en";label?:string;suffix?:string}){
 const en=locale==="en",money=(n:number)=>n.toLocaleString(en?"en-EG":"ar-EG",{maximumFractionDigits:2})+(en?" EGP":" ج.م");
 const offer=price.promotion;
 return <>
  {label&&<>{label} </>}{offer?<del style={{opacity:.63}}>{money(price.list_price)}{suffix}</del>:<>{money(price.price)}{suffix}</>}
  {offer&&<span className="system-special-offer" style={{display:"block",width:"fit-content",maxWidth:"100%",boxSizing:"border-box",lineHeight:1.45,marginTop:5,padding:"4px 8px",background:"#fdf2db",border:"1px solid #e4c477",borderRadius:7,color:"#603d07",fontWeight:700,fontSize:"0.81rem"}}>
   {en?"Special offer ":"عرض خاص "}<b>{price.discount_percent.toLocaleString(en?"en-EG":"ar-EG",{maximumFractionDigits:2})}{en?"%":"٪"}</b> · <b>{money(price.price)}{suffix}</b>
   <small style={{display:"block",fontSize:"0.72rem"}}>{en?"Ends ":"ينتهي "}<time dateTime={offer.endsAt}>{cairoOfferEnd(offer.endsAt,locale)}</time>{en?" (Cairo)":" (القاهرة)"}</small>
  </span>}
 </>;
}
