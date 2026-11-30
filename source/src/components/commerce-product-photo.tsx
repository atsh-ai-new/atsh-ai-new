import {productPhotoTile} from "@/lib/commerce-product-photos";
import CommerceArt from "./commerce-preview-art";
export default function CommerceProductPhoto({sector,familyIndex,label,accent}:{sector:string;familyIndex:number;label:string;accent:string}){
 const tile=productPhotoTile(sector,familyIndex);
 if(!tile)return <CommerceArt sector={sector} accent={accent} index={familyIndex}/>;
 return <div className="cp-product-photo" role="img" aria-label={label} data-photo-family={sector+"-"+familyIndex} style={{backgroundImage:`url(${tile.url})`,backgroundPosition:`${tile.x}% ${tile.y}%`}}/>;
}
