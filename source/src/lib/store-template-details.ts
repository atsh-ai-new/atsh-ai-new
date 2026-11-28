import {themes,sectors} from "../../commerce-engine/src/themes.js";

const direction:Record<string,[string,string]>={
 editorial:["تحريري","Editorial"],bold:["جريء","Bold"],luxury:["راقي","Luxury"],market:["سوق ومنتجات","Market"],dark:["داكن","Dark"],organic:["طبيعي","Organic"],split:["مقسم","Split"],compact:["مدمج","Compact"],
};
const ownership:Record<string,[string,string]>={
 rent:["إيجار سنوي","Annual rental"],rent_monthly:["إيجار شهري","Monthly rental"],copy:["نسخة","Copy"],code:["ملكية الكود","Code ownership"],
};
export function storeTemplateDetails(id:string|undefined, mode:string|undefined, locale:"ar"|"en"="ar"){
 const theme=themes.find(t=>t.id===id);if(!theme)return null;
 const sector=sectors.find(s=>s.id===theme.sector);if(!sector)return null;
 const index=locale==="en"?1:0;
 return {id:theme.id,name:theme.name.split(" · ")[0],sector:locale==="en"?sector.en:sector.ar,
 style:direction[theme.layout]?.[index]||theme.layout,
 ownership:mode?ownership[mode]?.[index]:undefined};
}
