import {createHash,createHmac,timingSafeEqual} from "node:crypto";
import sharp from "sharp";
import {z} from "zod";

export const facebookPageId="61587637301618";
const site="https://atsh-ai.com";
const hero="/images/atsh-hero.jpg";
const media=/^\/api\/site-media\/([a-f0-9-]{36})$/i;
const heroLimit=6*1024*1024;
const knownCovers={
 agzakhana:["agzakhana-pharmacy.webp","/api/site-media/214dd274-1dd9-4513-ac45-39a2d066cf84"],
 naghma:["naghma-headphones.webp","/api/site-media/f3285ad7-0c89-40f3-ad95-ecb449393f38"],
 mosla:["waselni-vehicles.webp"],
 nabd:["nabd-ecg-recording.webp","/api/site-media/56f2dfce-9c59-45a2-8f02-5a5982d05402"],
 sofra:["sofra-fine-dining.webp","/api/site-media/e53074a7-efa3-45d6-be99-0c8cd89286c7"],
 accounting:["accounting-advisors.webp","/api/site-media/300de143-1c78-49b5-baa1-4e5335acaffd"],
 liqaa:["liqaa-cafe-chat.webp","/api/site-media/bde64254-08e8-4eb4-a92b-79e86baa1fee"],
 avocato:["avocato-high-court.webp","/api/site-media/557b5f57-e5e8-4d7b-858b-631e4b8d5dbf"],
};
const avocadoCredit="صورة دار القضاء العالي: Bastique، Wikimedia Commons — CC BY 3.0 (مقتصة). https://commons.wikimedia.org/wiki/File:Egyptian_High_Court_of_Justice.jpg · https://creativecommons.org/licenses/by/3.0/";

const packageAliases={
 "11111111-1111-4111-8111-111111111111":"landing",
 "22222222-2222-4222-8222-222222222222":"multi",
 "33333333-3333-4333-8333-333333333333":"dynamic",
 "44444444-4444-4444-8444-444444444444":"enterprise",
};
const publicPlacement={
 eyadaty:["health","clinics"],agzakhana:["health","pharmacies"],
 supermarket:["business","retail"],avocato:["professional","legal"],
};
const legacySectors={health:["الصحة","الصحة والرعاية الطبية"],education:["التعليم"],professional:["الإداريات","الخدمات المهنية"],business:["التجاري","التجارة وإدارة الأعمال"]};
const defaultSubs={health:["clinics","pharmacies"],education:["learning","schools"],professional:["legal","consulting","management"],business:["retail","operations"]};
const validSlug=value=>typeof value==="string"&&value.length<=80&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
const clean=value=>String(value??"").replace(/[\u0000-\u001f\u007f]/gu," ").trim();
const money=value=>typeof value==="number"&&Number.isFinite(value)&&value>=0?new Intl.NumberFormat("ar-EG",{maximumFractionDigits:2}).format(value)+" ج.م":null;
const postUrl=id=>typeof id==="string"&&new RegExp("^"+facebookPageId+"_[0-9]{5,32}$").test(id)
 ?"https://www.facebook.com/"+facebookPageId+"/posts/"+id.split("_")[1]:null;
const bad=(res,status,error)=>res.status(status).json({error});
export function publicSystemPlacement(item,sectors){
 const byId=new Map();
 for(const row of Array.isArray(sectors)?sectors:[]){
  if(validSlug(row?.id)&&typeof row.name==="string"&&row.name.trim()&&!byId.has(row.id)){
   const aliases=legacySectors[row.id];
   const name=aliases?.includes(row.name)?aliases[0]:row.name;
   byId.set(row.id,{...row,name});
  }
 }
 for(const [id,names] of Object.entries(legacySectors)){
  if(!byId.has(id))byId.set(id,{id,name:names[0],subcategories:defaultSubs[id].map(id=>({id}))});
 }
 let sector=byId.get(item.sectorId),sub=item.subcategoryId;
 if(!sector&&Object.hasOwn(publicPlacement,item.slug)){
  const [sectorId,subcategory]=publicPlacement[item.slug];sector=byId.get(sectorId);sub=subcategory;
 }
 if(!sector&&item.category){
  sector=[...byId.values()].find(s=>s.name===item.category
   ||(Array.isArray(s.subcategories)&&s.subcategories.some(c=>c?.name===item.category)));
  sub=Array.isArray(sector?.subcategories)?sector.subcategories.find(c=>c?.name===item.category)?.id:undefined;
 }
 const category=Array.isArray(sector?.subcategories)?sector.subcategories.find(c=>c?.id===sub):null;
 return !!sector&&sector.isPublished!==false&&category?.isPublished!==false;
}

async function draftFor(pool,kind,id,pricePackage,priceSystem){
 let item,path,preview,price=null,imagePath=hero,credit;
 if(kind==="package"&&z.string().uuid().safeParse(id).success){
  const {rows}=await pool.query("SELECT id,name,price,list_price,is_custom_quote,currency FROM packages WHERE id=$1 AND is_published=true AND deleted_at IS NULL",[id]);
  item=rows[0];
  if(!item)return null;
  const slug=packageAliases[item.id]??item.id;
  path="/packages/"+slug+"/pricing";preview=path;
  if(!item.is_custom_quote&&item.currency==="EGP"){
   const ownership=await pricePackage(item);
   price=money(ownership?.copy?.price??Number(item.price));
  }
 }else if(kind==="system"&&validSlug(id)&&id!=="commerce-engine"){
  const {rows}=await pool.query("SELECT content FROM site_pages WHERE slug='catalog' AND locale='ar' AND is_published=true");
  const content=rows[0]?.content;
  item=Array.isArray(content?.items)?content.items.find(x=>x?.slug===id&&x.published!==false&&!x.archived):null;
  if(!item||!publicSystemPlacement(item,content.sectors))return null;
  path="/catalog/"+id+"/pricing";preview="/ar/catalog/"+id;
  const priced=await priceSystem(item);
  price=money(priced?.ownershipPrices?.copy?.price??null);
  const image=typeof item.imageUrl==="string"?item.imageUrl.trim():"";
  const known=Object.hasOwn(knownCovers,id)?knownCovers[id]:null;
  const match=media.exec(image);
  if(known&&(!image||image===known[1])){
   imagePath="/catalog-covers/"+known[0];
   if(id==="avocato")credit=avocadoCredit;
  }else if(match&&z.string().uuid().safeParse(match[1]).success){
   const check=await pool.query("SELECT 1 FROM site_media WHERE id=$1 AND byte_size <= $2 AND content_type IN ('image/jpeg','image/png','image/webp')",[match[1],heroLimit]);
   if(check.rowCount)imagePath=match[0];
  }
 }else return null;
 const title=clean(item.name).slice(0,160);
 if(!title||/(https?:\/\/|www\.)/iu.test(title))return null;
 const priceText=price?price+" · نسخة تشغيلية مرة واحدة، قبل الضرائب والإضافات والاستضافة":"اطلب عرض سعر حسب متطلباتك";
 const checkoutUrl=site+path;
 const previewUrl=site+preview;
 const imageUrl=site+imagePath;
 const imageIsBrand=imagePath===hero;
 const caption=[title,priceText,...(preview!==path?["معاينة النظام: "+previewUrl]:[]),"التفاصيل والتخصيص: "+checkoutUrl,...(credit?[credit]:[])].join("\n\n");
 return {kind,id,title,priceText,checkoutUrl,previewUrl,imageUrl,imageIsBrand,caption};
}

const validPhotoId=id=>typeof id==="string"&&/^[1-9][0-9]{4,31}$/.test(id);
export function metaPagePublisher(fetcher=fetch){
 const token=()=>process.env.ATSH_META_PAGE_TOKEN?.trim();
 const version=()=>process.env.ATSH_META_GRAPH_VERSION?.trim();
 const config=()=>process.env.ATSH_META_PAGE_PUBLISH_READY==="true"&&!!token()&&/^v[0-9]{2,3}\.[0-9]{1,2}$/.test(version()??"");
 const auth=()=>({Authorization:"Bearer "+token()});
 const graph=path=>"https://graph.facebook.com/"+version()+path;
 const readNode=async(id,fields)=>{
  const r=await fetcher(graph("/"+id+"?fields="+encodeURIComponent(fields)),{
   headers:auth(),signal:AbortSignal.timeout(4000),redirect:"error",
  });
  return r.ok?await r.json():null;
 };
 return {
  config,
  async verify(){
   if(!config())return false;
   const r=await fetcher(graph("/me?fields=id"),{headers:auth(),signal:AbortSignal.timeout(5000),redirect:"error"});
   return r.ok&&(await r.json()).id===facebookPageId;
  },
  async photo(draft){
   const r=await fetcher(draft.imageUrl,{signal:AbortSignal.timeout(6000),redirect:"error"});
   const contentType=r.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
   if(!r.ok||!["image/jpeg","image/png","image/webp"].includes(contentType)||!r.body)throw Error("Image unavailable");
   const reader=r.body.getReader(),chunks=[];let bytes=0;
   for(;;){
    const {done,value}=await reader.read();if(done)break;
    bytes+=value.length;
    if(bytes>heroLimit){await reader.cancel();throw Error("Image too large");}chunks.push(value);
   }
   const input=sharp(Buffer.concat(chunks),{limitInputPixels:12000000,failOn:"warning"});
   const dimensions=await input.metadata();
   if("image/"+dimensions.format!==contentType||(dimensions.pages??1)!==1)throw Error("Image format unavailable");
   return input.rotate().resize({width:1600,height:1600,fit:"inside",withoutEnlargement:true}).jpeg({quality:88}).toBuffer();
  },
  async publish(draft,jpeg){
   const form=new FormData();
   form.set("caption",draft.caption);form.set("published","true");
   form.set("source",new Blob([jpeg],{type:"image/jpeg"}),"atsh-ai.jpg");
   const result=await fetcher(graph("/"+facebookPageId+"/photos"),{
    method:"POST",body:form,headers:auth(),signal:AbortSignal.timeout(10000),redirect:"error",
   });
   if(!result.ok)return null;
   const payload=await result.json();
   if(!payload||payload.error)return null;
   const photoId=validPhotoId(payload.id)?payload.id:null;
   const postId=postUrl(payload.post_id)?payload.post_id:null;
   return {photoId,postId,lookup:!!photoId&&payload.post_id==null};
  },
  async reconcilePhoto(photoId){
   if(!validPhotoId(photoId))return null;
   const photo=await readNode(photoId,"id,from,page_story_id");
   if(photo?.error||photo?.id!==photoId||photo?.from?.id!==facebookPageId||!postUrl(photo.page_story_id))return null;
   const story=await readNode(photo.page_story_id,"id,from,is_published,is_hidden");
   return !story?.error&&story?.id===photo.page_story_id&&story?.from?.id===facebookPageId
    &&story.is_published===true&&story.is_hidden===false?story.id:null;
  },
 };
}

const digestFor=draft=>createHash("sha256").update(JSON.stringify(draft)).digest("hex");
const signature=(secret,actor,digest,expires)=>createHmac("sha256",secret).update(JSON.stringify(["fb-post/v1",actor,digest,expires])).digest("hex");
const equalHex=(value,other)=>timingSafeEqual(Buffer.from(value,"hex"),Buffer.from(other,"hex"));
const confirmSchema=z.object({confirmed:z.literal(true),expires:z.number().int().positive(),signature:z.string().regex(/^[a-f0-9]{64}$/)}).strict();
export function registerFacebookPublications(app,{pool,requireAdmin,requireOwner,requireProducts,route,pricePackage,priceSystem,publisher=metaPagePublisher()}){
 const path="/api/admin/facebook-publication/:kind/:id";
 const load=(req)=>draftFor(pool,req.params.kind,req.params.id,pricePackage,priceSystem);
 const status=async(draft,hash)=>(await pool.query(
  "SELECT state,post_id FROM facebook_publications WHERE kind=$1 AND item_key=$2 AND digest=$3",[draft.kind,draft.id,hash]
 )).rows[0];
 const receipt=row=>({state:row?.state??null,postUrl:postUrl(row?.post_id)});
 const auth=[requireAdmin,requireProducts,requireOwner];
 app.get(path,...auth,route(async(req,res)=>{
  res.set("Cache-Control","private, no-store");
  const draft=await load(req);
  if(!draft)return bad(res,404,"العرض غير منشور أو مش ظاهر للعملاء.");
  const digest=digestFor(draft),expires=Date.now()+10*60*1000;
  const row=await status(draft,digest);
  const configured=publisher.config();
  res.json({draft,page:{id:facebookPageId,name:"ATSH AI"},configured,expires,
   signature:configured?signature(process.env.JWT_SECRET,req.admin.email,digest,expires):null,...receipt(row)});
 }));
 app.post(path,...auth,route(async(req,res)=>{
  res.set("Cache-Control","private, no-store");
  const value=confirmSchema.safeParse(req.body);
  if(!value.success)return bad(res,400,"راجع معاينة المنشور وأكد النشر العلني.");
  const draft=await load(req);
  if(!draft)return bad(res,404,"العرض غير منشور أو مش ظاهر للعملاء.");
  if(!publisher.config())return bad(res,503,"ربط صفحة فيسبوك لسه مش متفعّل.");
  const digest=digestFor(draft),{expires,signature:approved}=value.data;
  if(expires<Date.now()||expires>Date.now()+10*60*1000||!equalHex(approved,signature(process.env.JWT_SECRET,req.admin.email,digest,expires)))
   return bad(res,409,"العرض اتغير أو المعاينة انتهت. راجع المعاينة الجديدة.");
  const previous=await status(draft,digest);
  if(previous)return res.status(200).json(receipt(previous));
  let jpeg;
  try{
   if(!await publisher.verify())return bad(res,503,"صلاحية صفحة ATSH AI محتاجة تحقق.");
   jpeg=await publisher.photo(draft);
  }catch{return bad(res,503,"تعذر التحقق من ربط الصفحة أو صورة المعاينة.");}
  const latest=await load(req);
  if(!latest||digestFor(latest)!==digest)return bad(res,409,"بيانات العرض اتغيّرت. افتح المعاينة من جديد.");
  const client=await pool.connect();
  let id,audit;
  try{
   await client.query("BEGIN");
   await client.query("SELECT pg_advisory_xact_lock(hashtext('atsh-facebook-page-61587637301618'))");
   const {rows:[budget]}=await client.query("SELECT count(*)::integer AS used FROM facebook_publications WHERE created_at>now()-interval '1 hour'");
   const repeated=await client.query("SELECT state,post_id FROM facebook_publications WHERE kind=$1 AND item_key=$2 AND digest=$3",[draft.kind,draft.id,digest]);
   if(repeated.rowCount){await client.query("ROLLBACK");return res.json(receipt(repeated.rows[0]));}
   if(budget.used>=12){await client.query("ROLLBACK");return bad(res,429,"وصلت لحد النشر بالساعة. جرّب لاحقًا.");}
   const row=await client.query("INSERT INTO facebook_publications(kind,item_key,digest,state) VALUES($1,$2,$3,'pending') RETURNING id",[draft.kind,draft.id,digest]);
   id=row.rows[0].id;
   const log=await client.query(`INSERT INTO audit_logs(actor,action,entity_type,entity_id,after_data)
     VALUES($1,'facebook.publication.requested','facebook_publication',$2,$3::jsonb) RETURNING id`,
    [req.admin.email,id,JSON.stringify({type:draft.kind,item:draft.id,pageId:facebookPageId})]);
   audit=log.rows[0].id;
   await client.query("COMMIT");
  }catch(error){await client.query("ROLLBACK");throw error;}finally{client.release();}
  let outcome;
  try{outcome=await publisher.publish(draft,jpeg);}catch{/* Unknown provider outcome must never automatically post again. */}
  const photo=validPhotoId(outcome?.photoId)?outcome.photoId:null;
  let post=outcome?.postId;
  if(photo&&!post&&outcome?.lookup){
   // Keep a verified-format receipt even if the read-only reconciliation times out.
   try{await pool.query("UPDATE facebook_publications SET photo_id=$2 WHERE id=$1",[id,photo]);}
   catch{console.error(JSON.stringify({event:"facebook_publication_photo_receipt_failed",id}));}
   try{post=await publisher.reconcilePhoto(photo);}catch{/* Unconfirmed; never re-POST. */}
  }
  const state=postUrl(post)?"published":"unconfirmed";
  try{
   await pool.query("UPDATE facebook_publications SET state=$2,post_id=$3,photo_id=$4 WHERE id=$1",[id,state,postUrl(post)?post:null,photo]);
   await pool.query("UPDATE audit_logs SET action=$2 WHERE id=$1",[audit,"facebook.publication."+state]);
  }catch{console.error(JSON.stringify({event:"facebook_publication_receipt_update_failed",id,state}));}
  res.status(state==="published"?201:202).json(receipt({state,post_id:post}));
 }));
}
