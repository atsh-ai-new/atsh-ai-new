import express from "express";
import sharp from "sharp";
import {randomUUID} from "node:crypto";

export const referenceAngles=[0,45,90,135,180,225,270,315];
const formats={"image/png":"png","image/jpeg":"jpeg","image/webp":"webp"};
const raw=express.raw({type:Object.keys(formats),limit:"5mb",inflate:false});
const originalFor=(character,angle)=>character.views.find(view=>view.angle===angle&&view.file.endsWith(".png"));
const mime=req=>(req.get("content-type")||"").split(";")[0].trim().toLowerCase();
const safeName=/^[\p{L}\p{M}\p{N}]+(?:[ ._'’-][\p{L}\p{M}\p{N}]+)*$/u;
const bad=(res,status,error)=>res.status(status).json({error});
export const storageKeyFor=character=>{
 const releases={rain:"atsh-rocketbox-hanaa-refined-v1",female:"atsh-rocketbox-sherin-refined-v1",boy:"atsh-rocketbox-omar-refined-v1",spring:"atsh-rocketbox-salma-refined-v1"};
 const version=releases[character.id];
 return version&&character.assetKey===version?character.id+"-"+version:character.id;
};
export const sourceRoute=(base,id,slot,angle)=>base+"/character/"+id+"/references/"+slot+"/"+angle;

async function normalizeImage(bytes,kind){
 if(!kind||!Buffer.isBuffer(bytes)||!bytes.length)return null;
 try {
  const input=sharp(bytes,{limitInputPixels:12000000,failOn:"warning",animated:true});
  const metadata=await input.metadata();
  if(metadata.format!==kind||(metadata.pages??1)!==1||!metadata.width||!metadata.height||metadata.width>4096||metadata.height>4096)return null;
  const output=await input.rotate().resize({width:2048,height:2048,fit:"inside",withoutEnlargement:true}).webp({quality:92}).toBuffer();
  return output.length<=2097152?output:null;
 }catch{return null;}
}

export function registerStudioOwnerReferences(app,{pool,base,baseline,auth,route,headers}){
 const refs=base+"/character/:id/references";
 const wrap=fn=>route(async(req,res)=>{
  headers(res);
  const character=(await baseline()).m.characters.find(a=>a.id===req.params.id);
  if(!character)return res.sendStatus(404);
  const slot=/^[0-4]$/.test(req.params.slot??"")?Number(req.params.slot):null;
  const angle=referenceAngles.find(a=>String(a)===req.params.angle);
  await fn(req,res,character,slot,angle);
 });
 app.get(refs,...auth,wrap(async(_req,res,a)=>{
  const {rows}=await pool.query(`SELECT o.slot,o.label,COALESCE(jsonb_object_agg(i.angle,i.revision) FILTER(WHERE i.angle IS NOT NULL),'{}'::jsonb) images
   FROM studio_owner_reference_outfits o LEFT JOIN studio_owner_reference_images i USING(character_id,slot)
   WHERE o.character_id=$1 GROUP BY o.slot,o.label ORDER BY o.slot`,[storageKeyFor(a)]);
  const outfits=[{slot:0,label:"الصور الأساسية",images:{}},...rows.filter(r=>r.slot!==0)];
  outfits[0].images=rows.find(r=>r.slot===0)?.images??{};
  res.json({outfits:outfits.map(o=>({slot:o.slot,label:o.label,angles:referenceAngles.map(angle=>{
   const original=o.slot===0?originalFor(a,angle):null;
   const custom=o.images[angle];
   const path=sourceRoute(base,a.id,o.slot,angle);
   return {angle,original:original?base+"/asset/"+encodeURIComponent(original.file):null,custom:custom?path+"?v="+custom:null};
  })}))});
 }));
 app.post(refs,...auth,wrap(async(req,res,a)=>{
  const label=typeof req.body?.label==="string"?req.body.label.trim().normalize("NFC"):"";
  if(!req.is("application/json")||Object.keys(req.body??{}).length!==1||!label||label.length>60||!safeName.test(label))return bad(res,400,"اكتب اسم لبس من ١ إلى ٦٠ حرفًا.");
  const client=await pool.connect();
  try{
   await client.query("BEGIN");
   await client.query("SELECT pg_advisory_xact_lock(hashtext($1))",["studio-owner-reference-outfits:"+storageKeyFor(a)]);
   const {rows}=await client.query("SELECT slot,label FROM studio_owner_reference_outfits WHERE character_id=$1",[storageKeyFor(a)]);
   if(rows.some(r=>r.slot!==0&&r.label.toLowerCase()===label.toLowerCase())){
    await client.query("ROLLBACK");return bad(res,409,"في طقم لبس بنفس الاسم.");
   }
   const slot=[1,2,3,4].find(s=>!rows.some(r=>r.slot===s));
   if(slot===undefined){await client.query("ROLLBACK");return bad(res,409,"الحد الحالي ٤ أطقم إضافية لكل شخصية.");}
   await client.query("INSERT INTO studio_owner_reference_outfits(character_id,slot,label) VALUES ($1,$2,$3)",[storageKeyFor(a),slot,label]);
   await client.query("COMMIT");
   res.status(201).json({slot,label});
  }catch(error){await client.query("ROLLBACK");throw error;}finally{client.release();}
 }));
 const anglePath=refs+"/:slot/:angle";
 app.get(anglePath,...auth,wrap(async(_req,res,a,slot,angle)=>{
  if(slot===null||angle===undefined)return res.sendStatus(404);
  const {rows}=await pool.query("SELECT data FROM studio_owner_reference_images WHERE character_id=$1 AND slot=$2 AND angle=$3",[storageKeyFor(a),slot,angle]);
  if(!rows[0])return res.sendStatus(404);
  res.type("image/webp").send(rows[0].data);
 }));
 app.put(anglePath,...auth,raw,wrap(async(req,res,a,slot,angle)=>{
  if(slot===null||angle===undefined)return res.sendStatus(404);
  const kind=Object.hasOwn(formats,mime(req))?formats[mime(req)]:null;
  const data=await normalizeImage(req.body,kind);
  if(!data)return bad(res,415,"اختار صورة PNG أو JPG أو WebP سليمة، بحد ٥ ميجابايت و٤٠٩٦ بكسل للضلع و١٢ ميجابكسل.");
  const rev=randomUUID();
  if(slot===0)await pool.query("INSERT INTO studio_owner_reference_outfits(character_id,slot,label) VALUES ($1,0,'base') ON CONFLICT DO NOTHING",[storageKeyFor(a)]);
  const result=await pool.query(`INSERT INTO studio_owner_reference_images (character_id,slot,angle,data,revision)
   SELECT character_id,slot,$3,$4,$5 FROM studio_owner_reference_outfits WHERE character_id=$1 AND slot=$2
   ON CONFLICT (character_id,slot,angle) DO UPDATE SET data=excluded.data,revision=excluded.revision`,[storageKeyFor(a),slot,angle,data,rev]);
  if(!result.rowCount)return res.sendStatus(404);
  res.json({ok:true});
 }));
 app.delete(anglePath,...auth,wrap(async(_req,res,a,slot,angle)=>{
  if(slot===null||angle===undefined)return res.sendStatus(404);
  await pool.query("DELETE FROM studio_owner_reference_images WHERE character_id=$1 AND slot=$2 AND angle=$3",[storageKeyFor(a),slot,angle]);
  res.json({ok:true});
 }));
}
