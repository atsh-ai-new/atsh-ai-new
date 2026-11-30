// Two legacy slots plus four additional independently managed homepage system offers.
export const HOME_SYSTEM_SLOT_COUNT=6;
const key=(slug:string)=>slug==="market"||slug==="commerce-engine"?"commerce-engine":slug;
export function homeSystemSlots(content:Record<string,unknown>|null|undefined,candidates:readonly {slug:string}[]){
 const configured=Array.isArray(content?.packageSystemSlugs)?content.packageSystemSlugs.map(x=>typeof x==="string"?x:""):null;
 const available=[...new Map(candidates.filter(x=>x.slug).map(x=>[key(x.slug),x.slug])).values()];
 const reserved=new Set((Array.isArray(content?.featuredSystemSlugs)?content.featuredSystemSlugs:available.slice(0,4)).filter((x):x is string=>typeof x==="string").map(key));
 const slots=(configured??available.slice(0,2)).slice(0,HOME_SYSTEM_SLOT_COUNT);
 // Preserve explicit slots, even empty or hidden. Only migrate the legacy two-slot configuration.
 const seen=new Set(slots.filter(Boolean).map(key));
 const extras=available.filter(id=>!seen.has(key(id))&&!reserved.has(key(id)));
 while(slots.length<HOME_SYSTEM_SLOT_COUNT){const id=extras.shift()??"";slots.push(id);if(id)seen.add(key(id));}
 return slots;
}
export function homeSystemVisibility(content:Record<string,unknown>|null|undefined){
 const flags=content?.packageSystemVisibility;
 return Array.from({length:HOME_SYSTEM_SLOT_COUNT},(_,i)=>!Array.isArray(flags)||flags[i]!==false);
}
export function visibleHomeSystemSlots(content:Record<string,unknown>|null|undefined,candidates:readonly {slug:string}[]){
 const flags=homeSystemVisibility(content);
 const seen=new Set<string>();
 return homeSystemSlots(content,candidates).filter((id,i)=>{const k=key(id);if(!id||!flags[i]||seen.has(k))return false;seen.add(k);return true});
}
