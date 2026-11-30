import {storeVisualIdentity} from "@/lib/store-visual-identity";

const styles=["canvas","pulse","atelier","gridline","nightshift","grove","folio","swift"];
export function storeStyleIndex(id:string){return Math.max(0,styles.indexOf(id.split("-").at(-1)??""));}

// Hero photographs have an independent identity; they never borrow a product photograph.
// An atlas contains eight different scenes, not eight crops of one scene.
export default function StoreThemeCover({themeId,sector,en}:{themeId:string;sector:string;accent:string;en:boolean}){
 const identity=storeVisualIdentity(themeId,en);
 const index=storeStyleIndex(themeId);
 return <div className="store-theme-cover store-theme-identity" data-store-cover={identity.photo+(identity.atlas?"#scene-"+index:"")}>
  {identity.atlas?<div className="store-cover-window" style={{"--cover-x":(-(index%2)*110-5)+"%","--cover-y":(-Math.floor(index/2)*110-5)+"%"} as React.CSSProperties}><img src={identity.photo} alt="" loading="lazy" decoding="async"/></div>:<img src={identity.photo} alt="" loading="lazy" decoding="async"/>}
 </div>;
}
