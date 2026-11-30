const money=n=>Math.round(n*100)/100;
export const excludedSystemPromotion=slug=>slug==="commerce-engine";
export const activeSystemPromotionsSql=`SELECT target,discount_percent,ends_at FROM system_promotions
 WHERE starts_at<=statement_timestamp() AND statement_timestamp()<ends_at`;
export function applySystemPromotion(slug,prices,promotions){
 if(!prices||excludedSystemPromotion(slug))return prices;
 const targeted=promotions.get(slug);
 const global=promotions.get("*");
 const primary=targeted??global;
 if(!primary)return prices;
 const effective=(price,offer)=>{
  const discount_percent=Number(offer.discount_percent);
  return {price:money(price.list_price*(100-discount_percent)/100),discount_percent,endsAt:offer.ends_at};
 };
 return Object.fromEntries(Object.entries(prices).map(([mode,price])=>{
  // A weaker scheduled promotion should not take away a better existing tariff.
  let current=effective(price,primary);
  if(current.price>=price.price&&targeted&&global)current=effective(price,global);
  const fallback=targeted&&global&&current.endsAt===targeted.ends_at&&new Date(global.ends_at)>new Date(targeted.ends_at)?effective(price,global):null;
  // Leave regular tariffs unchanged unless the offer is actually better.
  if(current.price>=price.price)return [mode,price];
  return [mode,{...price,price:current.price,discount_percent:current.discount_percent,promotion:{
   endsAt:current.endsAt,regularPrice:price.price,regularDiscount:price.discount_percent,
   fallback:fallback&&fallback.price<price.price?fallback:null
  }}];
 }));
}
