// Original AI-generated studio images: one independent photo per product family.
// All three SKU options share the representative family photograph, not exact variant color.
export const photoSectors = new Set<string>(["fashion","shoes","jewelry","glasses","beauty","perfume","furniture","home","garden","general","kids","toys","gifts","books","pets","electronics","digital","auto","tools","food","fitness"]);
export function productPhotoTile(sector:string,index:number){
 if(!photoSectors.has(sector)||!Number.isInteger(index)||index<0||index>=12)return null;
 return {url:"/store-product-photos/"+sector+".png",x:(index%4)*100/3,y:Math.floor(index/4)*50};
}
