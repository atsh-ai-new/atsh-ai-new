import {registerStudioOwnerReferences,sourceRoute,storageKeyFor} from "./studio-owner-references.js";
import {randomUUID} from "node:crypto";
import {readFile,rename,unlink,writeFile} from "node:fs/promises";
import {isAbsolute,resolve} from "node:path";

export const studioStockroomPath="/api/admin/studio-stockroom";
const escape=value=>String(value??"").replace(/[&<>"']/g,x=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"})[x]);
const validFile=/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,110}\.(?:blend|png|txt|json|zip)$/;
const caireneVoiceByCharacter=Object.freeze({
 snow:"egyptian-male",man:"egyptian-male-2",
 rain:"egyptian-female",female:"egyptian-female-2",
 boy:"egyptian-child-male",spring:"egyptian-child-female",
});
const castIds=Object.keys(caireneVoiceByCharacter);
const caireneVoiceLabels=Object.freeze({
 "egyptian-male":"راجل ١","egyptian-male-2":"راجل ٢",
 "egyptian-female":"ست ١","egyptian-female-2":"ست ٢",
 "egyptian-child-male":"ولد","egyptian-child-female":"بنت",
});
const supportedLocationCategories=["care","education","retail","offices","lifestyle","media","mobility","construction"];
function readLocations(raw){
 const value=JSON.parse(raw);
 if(value.schema!==1||value.scope!=="owner-studio-locations"||value.public!==false||value.selection!=="independent"||value.autoRenderApproved!==false)throw Error("Unsafe location library");
 const slug=/^[a-z][a-z0-9-]{1,60}$/;
 const text=(s,n=180)=>typeof s==="string"&&s.trim().length>0&&s.length<=n;
 if(!value.categories||Object.keys(value.categories).length!==supportedLocationCategories.length||!supportedLocationCategories.every(c=>Object.hasOwn(value.categories,c)&&text(value.categories[c],60)))throw Error("Unexpected location categories");
 if(!Array.isArray(value.files)||value.files.length<1||value.files.length>80||!Array.isArray(value.locations)||value.locations.length<1||value.locations.length>120)throw Error("Unexpected location entries");
 const allowedFiles=new Set(),seen=new Set();
 for(const f of value.files){
  if(Object.keys(f).some(k=>!["file","sha256","bytes"].includes(k))||typeof f.file!=="string"||!f.file.endsWith(".blend")||!validFile.test(f.file)||!/^([a-f0-9]{64})$/.test(f.sha256)||!Number.isSafeInteger(f.bytes)||f.bytes<1||allowedFiles.has(f.file))throw Error("Invalid location file");
  allowedFiles.add(f.file);
 }
 for(const l of value.locations){
  if(Object.keys(l).some(k=>!["id","title","category","asset","cameras","lights","scene","collection","description"].includes(k))||!slug.test(l.id)||seen.has(l.id)||!text(l.title)||!supportedLocationCategories.includes(l.category)||!allowedFiles.has(l.asset)||!Array.isArray(l.cameras)||l.cameras.length!==2||!l.cameras.every(c=>text(c))||!Number.isSafeInteger(l.lights)||l.lights<1||l.lights>30||!(text(l.scene)||text(l.collection)))throw Error("Invalid location record");
  seen.add(l.id);
 }
 const resourceKinds=["capture","decor","audio","edit"];
 if(!value.resourceCategories||Object.keys(value.resourceCategories).length!==resourceKinds.length||!resourceKinds.every(k=>Object.hasOwn(value.resourceCategories,k)&&text(value.resourceCategories[k],60))||!Array.isArray(value.resources)||value.resources.length>20)throw Error("Invalid toolkit categories");
 for(const f of value.resources){
  if(Object.keys(f).some(k=>!["file","sha256","bytes","category","title","description"].includes(k))||!resourceKinds.includes(f.category)||!text(f.title)||!text(f.description)||typeof f.file!=="string"||!f.file.endsWith(".zip")||!validFile.test(f.file)||!/^([a-f0-9]{64})$/.test(f.sha256)||!Number.isSafeInteger(f.bytes)||f.bytes<1||allowedFiles.has(f.file))throw Error("Invalid toolkit file");
  allowedFiles.add(f.file);
 }
 return {value,allowedFiles};
}
function readCatalog(raw,allowFull){
 const m=JSON.parse(raw);
 const releaseCast=new Map([["snow-only",["snow"]],["snow-karim",["snow","man"]],["snow-karim-women",["snow","man","rain","female"]],["native-six",["snow","man","rain","female","boy","spring"]],["spring-only",["spring"]],["snow-karim-spring",["snow","man","spring"]]]);
 const expected=releaseCast.get(m.releaseChannel)??(allowFull&&m.releaseChannel==="complete"?castIds:[]);
 if(m.scope!=="owner-stockroom"||m.public!==false||!expected.length||!Array.isArray(m.characters)||m.characters.length!==expected.length||!expected.every((id,i)=>m.characters[i]?.id===id))throw Error("Unsafe stockroom catalog");
 const permitted=new Set();
 for(const a of m.characters){
  if(a.autoRenderApproved!==false||!Array.isArray(a.files)||!a.files.length||!Array.isArray(a.views)||!Array.isArray(a.outfits))throw Error("Stockroom entry incomplete");
  a.caireneVoiceId=caireneVoiceByCharacter[a.id];
  if(a.cameraSlots!==undefined&&(!Array.isArray(a.cameraSlots)||a.cameraSlots.length!==8||!a.cameraSlots.every((v,i)=>v===i*45)))throw Error("Invalid embedded camera slots");
  const files=[...a.files,...a.views,...(a.details??[]),...(a.creditFiles??[])];
  for(const f of files){
   if(!validFile.test(f.file)||!/^([a-f0-9]{64})$/.test(f.sha256))throw Error("Unsafe catalog asset");
   permitted.add(f.file);
  }
 }
 return {m,permitted};
}
function html(m){
 const link=f=>studioStockroomPath+"/asset/"+encodeURIComponent(f.file);
 return '<!doctype html><html dir="rtl" lang="ar"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>مكتبة شخصيات ATSH</title><style>'+
 'body{margin:24px auto;max-width:1100px;padding:0 16px;background:#111a2c;color:#eef4ff;font:16px/1.6 system-ui}a{color:#abd9ff}nav li{display:inline-block;margin:5px}.cast{display:grid;grid-template-columns:repeat(auto-fit,minmax(325px,1fr));gap:15px}article{border:1px solid #54657b;background:#1c2b41;border-radius:14px;padding:16px;min-width:0}.views{display:grid;grid-template-columns:repeat(auto-fit,minmax(105px,1fr));gap:6px}figure{margin:0}img{width:100%;height:auto;display:block;border-radius:7px}small{color:#c8d9f1}</style>'+
 '<h1>مكتبة شخصيات ATSH AI</h1><p>مكتبة خاصة بصاحب المنصة. ملفات Blender أصلية قابلة للفتح. إتاحة الملف هنا مش معناها اعتماده على محرك الرندر الآلي.</p>'+
 '<nav aria-label="أقسام المكتبة"><ul>'+m.characters.map(a=>'<li><a href="#'+escape(a.id)+'">'+escape(a.name)+' · '+escape(a.role)+'</a></li>').join("")+'</ul></nav><main class="cast">'+m.characters.map(a=>
 '<article id="'+escape(a.id)+'"><h2>'+escape(a.name)+' <small>'+escape(a.role)+'</small></h2><p>'+escape(a.note)+'</p><p>الصوت القاهري: '+escape(caireneVoiceLabels[a.caireneVoiceId])+'</p><h3>الدولاب</h3><ul>'+a.outfits.map(o=>'<li>'+escape(o.label)+': '+escape(o.status)+'</li>').join("")+'</ul><h3>ملفات Blender</h3><ul>'+
 a.files.map(f=>'<li><a href="'+link(f)+'">'+escape(f.label)+'</a> <small>('+Math.round(f.bytes/1048576)+' MiB)</small></li>').join("")+
 '</ul><h3>الزوايا والمعاينات</h3><p>'+escape(a.viewsNote)+'</p><div class="views">'+[...a.views,...(a.details??[])].map(f=>'<figure><a href="'+link(f)+'"><img loading="lazy" src="'+link(f)+'" alt="'+escape(f.label)+'"></a><figcaption>'+escape(f.label)+'</figcaption></figure>').join("")+
 '</div><p>المصدر والترخيص: <a rel="noreferrer" href="'+escape(a.source)+'">'+escape(a.license)+'</a>'+(a.creditFiles??[]).map(f=>' · <a href="'+link(f)+'">'+escape(f.label)+'</a>').join("")+'</p></article>').join("")+'</main></html>';
}
export function registerStudioStockroom(app,{requireAdmin,requirePermission,route,pool},{
 directory=process.env.STUDIO_OWNER_STOCKROOM_DIR,aliasDirectory=process.env.STUDIO_OWNER_STOCKROOM_ALIAS_DIR,locationDirectory=process.env.STUDIO_OWNER_LOCATION_DIR,allowFull=process.env.STUDIO_OWNER_ENABLE_FULL_CAST==="1"
}={}){
 if(!directory&&!locationDirectory)return false;
 if([directory,aliasDirectory,locationDirectory].filter(Boolean).some(d=>!isAbsolute(d)))throw Error("Stockroom needs absolute release, aliases and location paths");
 const root=directory?resolve(directory):null,locationRoot=locationDirectory?resolve(locationDirectory):null;
 const auth=[requireAdmin,requirePermission("studio")];
 const headers=res=>res.set({"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'"});
 const baseline=()=>readFile(resolve(root,"manifest.json"),"utf8").then(raw=>readCatalog(raw,allowFull));
 if(root&&pool)registerStudioOwnerReferences(app,{pool,base:studioStockroomPath,baseline,auth,route,headers});
 const placeCatalog=()=>readFile(resolve(locationRoot,"locations.json"),"utf8").then(readLocations);
 const isName=value=>typeof value==="string"&&value.length>=1&&value.length<=60&&/^[\p{L}\p{M}\p{N}]+(?:[ .'-][\p{L}\p{M}\p{N}]+)*$/u.test(value);
 const catalog=async()=>{
  const result=await baseline();
  if(aliasDirectory)await Promise.all(result.m.characters.map(async a=>{
   try{const name=(await readFile(resolve(aliasDirectory,storageKeyFor(a)+".txt"),"utf8")).trim();if(isName(name))a.name=name;}
   catch(e){if(e.code!=="ENOENT")throw e;}
  }));
  result.m.canRename=Boolean(aliasDirectory);
  result.m.canEditReferences=Boolean(pool);
  if(pool){
   const {rows}=await pool.query(`SELECT DISTINCT ON (character_id) character_id,angle,revision FROM studio_owner_reference_images
    WHERE slot=0 AND angle IN (0,45) AND character_id=ANY($1::text[]) ORDER BY character_id,angle DESC`,[result.m.characters.map(storageKeyFor)]);
   for(const a of result.m.characters){
    const cover=rows.find(row=>row.character_id===storageKeyFor(a));
    if(cover)a.referenceCover=sourceRoute(studioStockroomPath,a.id,0,cover.angle)+"?v="+cover.revision;
   }
  }
  return result;
 };
 app.get(studioStockroomPath,...auth,route(async(_req,res)=>{headers(res);if(!root)return res.sendStatus(404);const {m}=await catalog();res.type("html").send(html(m));}));
 app.get(studioStockroomPath+"/manifest",...auth,route(async(_req,res)=>{headers(res);if(!root)return res.sendStatus(404);res.json((await catalog()).m);}));
 app.get(studioStockroomPath+"/locations",...auth,route(async(_req,res)=>{headers(res);if(!locationRoot)return res.sendStatus(404);res.json((await placeCatalog()).value);}));
 app.patch(studioStockroomPath+"/character/:id",...auth,route(async(req,res)=>{
  headers(res);
  if(!aliasDirectory||!root)return res.sendStatus(404);
  if(!req.is("application/json"))return res.sendStatus(415);
  const id=req.params.id,a=(await baseline()).m.characters.find(x=>x.id===id);
  if(!a)return res.sendStatus(404);
  const name=typeof req.body?.displayName==="string"?req.body.displayName.trim():"";
  if(Object.keys(req.body??{}).length!==1||!isName(name))return res.status(400).json({error:"اكتب اسم عرض صحيح من 1 إلى 60 حرفًا."});
  const tmp=resolve(aliasDirectory,".name-"+randomUUID());
  try{await writeFile(tmp,name+"\n",{mode:0o600,flag:"wx"});await rename(tmp,resolve(aliasDirectory,storageKeyFor(a)+".txt"));}
  finally{await unlink(tmp).catch(e=>{if(e.code!=="ENOENT")throw e;});}
  res.json({id,name});
 }));
 app.get(studioStockroomPath+"/asset/:file",...auth,route(async(req,res)=>{
  headers(res);
  const f=req.params.file;
  if(!validFile.test(f))return res.sendStatus(404);
  const assetRoot=(root&&(await baseline()).permitted.has(f))?root:(locationRoot&&/\.(blend|zip)$/.test(f)&&(await placeCatalog()).allowedFiles.has(f))?locationRoot:null;
  if(!assetRoot)return res.sendStatus(404);
  if(!/\.png$/.test(f))res.attachment(f);
  await new Promise((done,fail)=>res.sendFile(f,{root:assetRoot,dotfiles:"deny",cacheControl:false},error=>error?fail(error):done()));
 }));
 return true;
}
