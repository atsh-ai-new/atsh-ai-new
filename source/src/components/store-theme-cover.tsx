import {storeVisualIdentity} from "@/lib/store-visual-identity";
import CommerceProductPhoto from "./commerce-product-photo";

const styles=["canvas","pulse","atelier","gridline","nightshift","grove","folio","swift"];
export function storeStyleIndex(id:string){return Math.max(0,styles.indexOf(id.split("-").at(-1)??""));}

// Every design has a unique cover: its commissioned identity image, or a
// distinct original product-family photograph (never the same fallback banner).
export default function StoreThemeCover({themeId,sector,accent,en}:{themeId:string;sector:string;accent:string;en:boolean}){
 const identity=storeVisualIdentity(themeId,en);
 const familyIndex=storeStyleIndex(themeId);
 return <div className={"store-theme-cover "+(identity?"store-theme-identity":"store-theme-product")} data-store-cover={identity?identity.photo:sector+"-family-"+familyIndex}>
  {identity?<img src={identity.photo} alt="" loading="lazy" decoding="async"/>:<CommerceProductPhoto sector={sector} accent={accent} familyIndex={familyIndex} label=""/>}
 </div>;
}
