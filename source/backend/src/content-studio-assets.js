import {studioAudioAllowed,studioApprovedAudioHashes,isStudioCairoVoice,retiredStudioAudioMessage,retiredStudioVoiceMessage} from "./studio-sound-policy.js";
import {z} from "zod";
import {voiceIdSchema} from "./studio-voices.js";

// Canonical WebP, encoded in-browser with bounded size and resolution.
export function validWebp(s){
 if(typeof s!=="string"||s.length>245760)return false;
 const b=Buffer.from(s,"base64");
 if(b.length<30||b.toString("base64")!==s||b.toString("ascii",0,4)!=="RIFF"||b.readUInt32LE(4)!==b.length-8||b.toString("ascii",8,12)!=="WEBP")return false;
 let w=0,h=0;
 const type=b.toString("ascii",12,16);
 if(type==="VP8X"){if(b[20]&2)return false;w=1+b.readUIntLE(24,3);h=1+b.readUIntLE(27,3);}
 else if(type==="VP8L"&&b[20]===0x2f){const n=b.readUInt32LE(21);w=(n&0x3fff)+1;h=((n>>>14)&0x3fff)+1;}
 else if(type==="VP8 "&&b[23]===0x9d&&b[24]===1&&b[25]===0x2a){w=b.readUInt16LE(26)&0x3fff;h=b.readUInt16LE(28)&0x3fff;}
 return w>0&&h>0&&w<=1920&&h<=1920&&w*h<=2073600;
}
export const artImage=z.string().max(245760).refine(validWebp,"صورة WebP غير صالحة أو أكبر من الحد المسموح");
const pose=z.enum(["stand","walk-a","walk-b","talk-open","sit","enter","exit","eat","wave","point","explain","think","tablet","closed","open"]);
export const heroImage=z.object({pose,image:artImage}).strict();
const uniquePoseImages=z.array(heroImage).max(15);
const distinctPoses=x=>new Set(x.map(p=>p.pose)).size===x.length;
export const imagesSchema=uniquePoseImages.min(1).refine(distinctPoses,"لا تكرر وضعية الصورة");
const heroLibraryImages=uniquePoseImages.refine(distinctPoses,"لا تكرر وضعية الصورة");
const rigParts=["torso","head","left-arm","right-arm","left-leg","right-leg","mouth-open","eyes-closed"];
export const rigSchema=z.array(z.object({part:z.enum(rigParts),image:artImage,pivotX:z.number().min(0).max(1),pivotY:z.number().min(0).max(1)}).strict()).min(7).max(8).refine(v=>new Set(v.map(x=>x.part)).size===v.length&&rigParts.slice(0,7).every(k=>v.some(x=>x.part===k)),"أضف طبقات الجسم والرأس والذراعين والساقين والفم دون تكرار");
export const outfitSchema=z.object({id:z.string().uuid(),name:z.string().trim().min(1).max(40),images:imagesSchema,rig:rigSchema.optional()}).strict();
export const outfitsSchema=z.array(outfitSchema).max(3).refine(x=>new Set(x.map(o=>o.id)).size===x.length);
const viewAngle=z.enum(["front","front-left","left","rear-left","back","rear-right","right","front-right"]);
export const referenceAnglesSchema=z.array(z.object({angle:viewAngle,image:artImage}).strict()).max(8)
 .refine(v=>new Set(v.map(a=>a.angle)).size===v.length,"لا تكرر زاوية الشخصية");
const libraryOutfitSchema=z.object({id:z.string().uuid(),name:z.string().trim().min(1).max(40),
 images:heroLibraryImages,rig:rigSchema.optional(),referenceAngles:referenceAnglesSchema.optional(),
}).strict().refine(o=>o.images.length>0||!!o.referenceAngles?.length,"أضف صور الطقم قبل الحفظ");
const libraryOutfitsSchema=z.array(libraryOutfitSchema).max(3).refine(v=>new Set(v.map(o=>o.id)).size===v.length);
export const accessoriesSchema=z.array(z.object({
 id:z.string().uuid(),name:z.string().trim().min(1).max(40),image:artImage,
}).strict()).max(12).refine(v=>new Set(v.map(a=>a.id)).size===v.length,"لا تكرر الإكسسوار");
const gaitFrames=z.object({contactA:artImage.optional(),passA:artImage.optional(),contactB:artImage.optional(),passB:artImage.optional()}).strict();
export const walkCyclesSchema=z.object({right:gaitFrames.optional(),left:gaitFrames.optional(),front:gaitFrames.optional(),back:gaitFrames.optional()}).strict();
const handFrames=z.object({rest:artImage.optional(),lift:artImage.optional(),gesture:artImage.optional(),lower:artImage.optional()}).strict();
const handCyclesSchema=z.object({right:handFrames.optional(),left:handFrames.optional()}).strict();
const voice=z.object({voiceId:voiceIdSchema.optional(),pitch:z.number().min(-3).max(3),speed:z.number().min(.8).max(1.2),intonation:z.number().min(.8).max(1.2)}).strict();
export const audioData=z.string().max(1400000).refine(s=>{const b=Buffer.from(s,"base64");return b.length>=12&&b.toString("base64")===s&&((b.toString("ascii",0,4)==="RIFF"&&b.toString("ascii",8,12)==="WAVE")||b.toString("ascii",0,3)==="ID3"||(b[0]===255&&(b[1]&224)===224));},"اختر صوت WAV أو MP3 صالحًا");
export const assetSchema=z.discriminatedUnion("kind",[
 z.object({kind:z.literal("hero"),name:z.string().trim().min(1).max(80),category:z.enum(["human","animal"]).optional(),images:heroLibraryImages,voice,rig:rigSchema.optional(),outfits:libraryOutfitsSchema.optional(),referenceAngles:referenceAnglesSchema.optional(),accessories:accessoriesSchema.optional(),walkCycles:walkCyclesSchema.optional(),handCycles:handCyclesSchema.optional()}).strict(),
 z.object({kind:z.enum(["background","prop"]),name:z.string().trim().min(1).max(80),category:z.enum(["background","vehicle","door","object"]).optional(),locationType:z.enum(["restaurant","school","clinic","shop","office","home","street","workshop","hospital","other"]).optional(),images:z.array(heroImage).min(1).max(3).refine(v=>new Set(v.map(x=>x.pose)).size===v.length)}).strict()
,
 z.object({kind:z.literal("music"),name:z.string().trim().min(1).max(80),category:z.enum(["music","effect"]),images:z.array(heroImage).length(0),audio:audioData}).strict()
]).superRefine((asset,ctx)=>{if(asset.kind==="music")return;if(asset.kind!=="hero"){if(asset.kind!=="background"&&asset.locationType)ctx.addIssue({code:"custom",message:"تصنيف المكان للخلفيات فقط"});if(!asset.images.some(i=>i.pose==="stand"))ctx.addIssue({code:"custom",message:"أضف الصورة الأساسية"});if(asset.kind==="background"&&asset.images.length!==1)ctx.addIssue({code:"custom",message:"الخلفية صورة واحدة"});}else{if(!asset.images.length&&!asset.referenceAngles?.length)ctx.addIssue({code:"custom",message:"أضف مرجع زاوية أو صورة وضعية"});const size=[asset,...(asset.outfits||[])].reduce((n,a)=>n+a.images.reduce((m,i)=>m+i.image.length,0)+(a.rig||[]).reduce((m,i)=>m+i.image.length,0),0);const refs=[...(asset.referenceAngles||[]),...(asset.accessories||[]),...(asset.outfits||[]).flatMap(o=>o.referenceAngles||[])].reduce((n,a)=>n+a.image.length,0);const walking=[...Object.values(asset.walkCycles||{}),...Object.values(asset.handCycles||{})].flatMap(frames=>Object.values(frames)).reduce((n,image)=>n+(image?.length||0),0);if(size+refs+walking>3400000)ctx.addIssue({code:"custom",message:"حجم أصل الشخصية أكبر من الحد المسموح"});}});
const audioLibraryHashes=Object.entries(studioApprovedAudioHashes).map(([hash,v])=>`${v.category}:${hash}`);
const eligibleAudioSQL="kind<>'music' OR ((payload->>'category')||':'||encode(sha256(convert_to(COALESCE(payload->>'audio',''),'UTF8')),'hex')) = ANY($1::text[])";
const restoreAudioSQL=eligibleAudioSQL.replace('$1','$3');
function validateCurrentAssetSound(data){
 if(data.kind==="music"&&!studioAudioAllowed(data.audio,data.category))return retiredStudioAudioMessage;
 if(data.kind==="hero"&&data.voice?.voiceId!==undefined&&!isStudioCairoVoice(data.voice.voiceId))return retiredStudioVoiceMessage;
 return null;
}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function registerStudioAssetRoutes(app,{pool,requireAdmin,requirePermission,requireRole,roles,route}){
 const auth=[requireAdmin,requirePermission("assistant"),requireRole(...roles)],path="/api/admin/content-studio/assets";
 app.get(path,...auth,route(async(req,res)=>{
  const q=await pool.query(`SELECT id,kind,name,archived,revision,updated_at,
    payload->>'category' AS category,payload->>'locationType' AS "locationType",
    (kind<>'hero' OR COALESCE((payload->'images') @> '[{"pose":"stand"}]'::jsonb,false)) AS "renderReady"
    FROM content_studio_assets WHERE ${eligibleAudioSQL} ORDER BY archived,updated_at DESC LIMIT 200`,[audioLibraryHashes]);
  res.json({assets:q.rows,capabilities:{motionFrames:true}});
 }));
 app.get(path+"/:id/thumbnail",...auth,route(async(req,res)=>{
  if(!uuid.test(req.params.id))return res.status(404).end();
  const q=await pool.query("SELECT COALESCE(payload->'images'->0->>'image',payload->'referenceAngles'->0->>'image') AS image FROM content_studio_assets WHERE id=$1",[req.params.id]);
  const image=q.rows[0]?.image;
  if(!validWebp(image))return res.status(404).end();
  res.set("Cache-Control","private, max-age=300").type("image/webp").send(Buffer.from(image,"base64"));
 }));
 app.get(path+"/:id/walk/:direction",...auth,route(async(req,res)=>{
  const {id,direction}=req.params,rev=Number(req.query.revision);
  if(!uuid.test(id)||!["right","left","front","back"].includes(direction)||!Number.isSafeInteger(rev)||rev<1||rev>2147483647)return res.status(400).json({error:"اتجاه أو إصدار غير صالح."});
  const q=await pool.query("SELECT revision,payload->'walkCycles'->$2::text AS frames FROM content_studio_assets WHERE id=$1 AND revision=$3 AND kind='hero' AND NOT archived",[id,direction,rev]);
  if(!q.rowCount)return res.status(409).json({error:"إصدار الشخصية اتغير أو مش متاح. اختار الشخصية من المكتبة من جديد."});
  const parsed=gaitFrames.safeParse(q.rows[0].frames);
  if(!parsed.success||Object.keys(parsed.data).length!==4||new Set(Object.values(parsed.data)).size!==4)return res.status(404).json({error:"مراحل المشي لهذا الاتجاه مش مكتملة."});
  res.set("Cache-Control","private, no-store").json({revision:q.rows[0].revision,frames:parsed.data});
 }));
 app.get(path+"/:id",...auth,route(async(req,res)=>{
  if(!uuid.test(req.params.id))return res.status(404).end();
  const q=await pool.query("SELECT id,kind,name,payload,archived,revision FROM content_studio_assets WHERE id=$1",[req.params.id]);
  if(!q.rowCount||(q.rows[0].kind==="music"&&!studioAudioAllowed(q.rows[0].payload?.audio,q.rows[0].payload?.category)))return res.status(404).end();res.json({asset:q.rows[0]});
 }));
 app.post(path,...auth,route(async(req,res)=>{
  const p=assetSchema.safeParse(req.body);if(!p.success)return res.status(400).json({error:"راجع اسم الأصل والصور والوضعيات."});
  const soundError=validateCurrentAssetSound(p.data);if(soundError)return res.status(400).json({error:soundError});
  const c=await pool.connect();try{await c.query("BEGIN");await c.query("LOCK TABLE content_studio_assets IN SHARE ROW EXCLUSIVE MODE");
   const count=await c.query("SELECT count(*)::int AS n FROM content_studio_assets");if(count.rows[0].n>=200){await c.query("ROLLBACK");return res.status(409).json({error:"المكتبة ممتلئة. احذف أصلًا غير مستخدم."});}
   const r=await c.query("INSERT INTO content_studio_assets(kind,name,payload) VALUES($1,$2,$3::jsonb) RETURNING id,kind,name,archived,revision",[p.data.kind,p.data.name,JSON.stringify(p.data)]);await c.query("COMMIT");res.status(201).json({asset:r.rows[0]});
  }catch(e){await c.query("ROLLBACK");throw e}finally{c.release()}
 }));
 app.patch(path+"/:id",...auth,route(async(req,res)=>{
  if(!uuid.test(req.params.id))return res.status(404).end();
  const p=assetSchema.safeParse(req.body);if(!p.success)return res.status(400).json({error:"راجع بيانات الأصل."});
  const soundError=validateCurrentAssetSound(p.data);if(soundError)return res.status(400).json({error:soundError});
  const r=await pool.query("UPDATE content_studio_assets SET name=$2,payload=$3::jsonb,revision=revision+1,updated_at=now() WHERE id=$1 AND kind=$4 RETURNING id,kind,name,archived,revision",[req.params.id,p.data.name,JSON.stringify(p.data),p.data.kind]);if(!r.rowCount)return res.status(404).end();res.json({asset:r.rows[0]});
 }));
 app.post(path+"/:id/archive",...auth,route(async(req,res)=>{
  if(!uuid.test(req.params.id)||typeof req.body?.archived!=="boolean")return res.status(400).end();
  const r=await pool.query(`UPDATE content_studio_assets SET archived=$2,updated_at=now() WHERE id=$1 AND ($2::boolean OR (${restoreAudioSQL})) RETURNING id`,[req.params.id,req.body.archived,audioLibraryHashes]);if(!r.rowCount)return res.status(404).end();res.json({ok:true});
 }));
 app.delete(path+"/:id",...auth,route(async(req,res)=>{
  if(!uuid.test(req.params.id))return res.status(404).end();
  const r=await pool.query("DELETE FROM content_studio_assets WHERE id=$1 RETURNING id",[req.params.id]);if(!r.rowCount)return res.status(404).end();res.json({ok:true});
 }));
}

