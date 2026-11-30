import {cinemaKitSchema,validateCinemaKit} from "./studio-cinema-kit.js";
import {validatePictureAd,verifyPictureFiles} from "./studio-picture-ad.js";
import {nativeModelIds,validateNativeModels} from "./studio-native-models.js";
import {artImage,heroImage,rigSchema,outfitsSchema,audioData,walkCyclesSchema} from "./content-studio-assets.js";
import { z } from "zod";
import {registerPortraitRoutes,portraitCancelSQL} from "./portrait-worker.js";
import {onlineStudioCairoCatalog,studioCairoVoiceSchema,voiceIdSchema,voicePerformanceModes,voicePerformanceSchema,performancePolicySchema,synthesizeStudioCairoVoice} from "./studio-voices.js";
import {registerLayeredRoutes,layeredCancelSQL,completeWalk} from "./layered-worker.js";
import {studioCinemaProtectedDraftId} from "./studio-cinema.js";
import { createHash } from "node:crypto";
const color=z.string().regex(/^#[0-9a-f]{6}$/i);
const id=z.string().regex(/^[a-z][a-z0-9_-]{0,31}$/);
const positions={"left":.18,"center-left":.38,"center":.5,"center-right":.62,"right":.82};
const voice=z.object({engine:z.literal("tiny-ar-msa"),voiceId:voiceIdSchema.optional(),pitch:z.number().min(-3).max(3),speed:z.number().min(.8).max(1.2),intonation:z.number().min(.8).max(1.2)}).strict();
const snapshot=z.object({id:z.string().uuid(),revision:z.number().int().min(1),images:z.array(heroImage).min(1).max(15).refine(v=>new Set(v.map(p=>p.pose)).size===v.length),rig:rigSchema.optional(),outfits:outfitsSchema.optional(),walkAvailable:z.array(z.enum(["right","left","front","back"])).max(4).refine(s=>s.length===new Set(s).size).optional(),walkCycles:walkCyclesSchema.refine(c=>Object.values(c).every(completeWalk),"اختر أربع صور مختلفة لكل اتجاه.").optional()}).strict();
const sceneArt=z.object({id:z.string().uuid(),revision:z.number().int().min(1),image:artImage,mode:z.enum(["background","full"]),framing:z.enum(["fit","fill"]).optional(),layout:z.enum(["fit","cover","circle"]).optional(),entrance:z.enum(["none","fade","slide"]).optional()}).strict();
const propArt=z.object({id:z.string().uuid(),revision:z.number().int().min(1),image:artImage,x:z.number().min(0).max(1),y:z.number().min(0).max(1),size:z.number().min(.1).max(1),foreground:z.boolean(),stateImage:artImage.optional(),motion:z.enum(["static","open","close","drive"]).optional(),motionStart:z.number().min(0).max(8).optional()}).strict();
const audioSnapshot=z.object({id:z.string().uuid(),revision:z.number().int().min(1),audio:audioData}).strict();
const effectSource=z.discriminatedUnion("kind",[
 z.object({kind:z.literal("hero"),characterId:id,assetId:z.string().uuid()}).strict(),
 z.object({kind:z.literal("prop"),assetId:z.string().uuid()}).strict(),
]);
const sceneEffect=audioSnapshot.extend({autoSource:effectSource.optional()});
const character=z.object({id,name:z.string().trim().min(1).max(30),skin:color,shirt:color,hairColor:color,hair:z.enum(["short","long","bald"]),glasses:z.boolean(),beard:z.boolean(),voice,artwork:snapshot.optional(),nativeModel:z.enum(nativeModelIds).optional()}).strict();
const placement=z.object({characterId:id,position:z.enum(["left","center-left","center","center-right","right"]),expression:z.enum(["neutral","happy","curious","serious"]),gesture:z.enum(["idle","wave","point","explain"]),outfitId:z.string().uuid().optional(),walkDirection:z.enum(["right","left","front","back"]).optional(),pose:z.enum(["sit","stand","walk"]).optional(),action:z.enum(["stand","walk","sit","stairs-up","stairs-down","enter","exit","eat","think","tablet"]).optional()}).strict();
const mouthCue=z.object({startMs:z.number().int().min(0).max(8000),endMs:z.number().int().min(40).max(8000),shape:z.enum(["closed","round","spread"])}).strict();
export const mouthCuesSchema=z.array(mouthCue).max(18).refine(cues=>cues.every((c,i)=>c.endMs-c.startMs>=40&&(!i||c.startMs>=cues[i-1].endMs)),"أشكال الفم لازم تكون مرتبة، من غير تداخل، وكل واحدة 40 مللي ثانية على الأقل.");
const line=z.object({id,speakerId:id,text:z.string().trim().min(1).max(180),pronunciation:z.string().max(180),performance:voicePerformanceSchema.optional(),mouthCues:mouthCuesSchema.optional(),start:z.number().min(0).max(8)}).strict();
export const LEGACY_SCENE_LIMIT=4;
export const LAYERED_SCENE_LIMIT=6;
export const characterAnimationSchema=z.object({version:z.literal(1),mode:z.literal("cartoon"),renderer:z.literal("layers-v1").optional(),pictureAd:z.literal(true).optional(),performancePolicy:performancePolicySchema.optional(),cast:z.array(character).min(1).max(4),shots:z.array(z.object({sceneIndex:z.number().int().min(0).max(LAYERED_SCENE_LIMIT-1),background:z.enum(["studio","office","technology"]),placements:z.array(placement).max(4),dialogue:z.array(line).max(4),artwork:sceneArt.optional(),cinemaKit:cinemaKitSchema.optional(),props:z.array(propArt).max(2).optional(),effect:sceneEffect.optional(),screenTexts:z.array(z.object({text:z.string().trim().min(1).max(90),start:z.number().min(0).max(8),end:z.number().min(0).max(8),position:z.enum(["top","middle","bottom"])}).strict()).max(3).optional()}).strict()).min(1).max(LAYERED_SCENE_LIMIT),subtitles:z.boolean(),music:z.boolean(),musicTrack:audioSnapshot.optional(),musicVolume:z.number().min(0).max(.3),speechVolume:z.number().min(.5).max(1.5),mouthIntensity:z.number().min(.5).max(1.5)}).strict();
export function refineCharacterPlan(plan,ctx){
  const a=plan.animation;
  if(a)try{validateNativeModels(plan);}catch(error){ctx.addIssue({code:"custom",message:error.message,path:["animation","cast"]});}
  if(a?.renderer!=="layers-v1"&&plan.scenes.length>LEGACY_SCENE_LIMIT)ctx.addIssue({code:"custom",message:"المسار السابق يسمح بأربع لقطات فقط.",path:["scenes"]});
  if(plan.scenes.reduce((sum,scene)=>sum+scene.seconds,0)>32)ctx.addIssue({code:"custom",message:"مجموع مدد اللقطات ما يزيدش عن 32 ثانية.",path:["scenes"]});
  if(!a)return;
  try{validatePictureAd(plan);validateCinemaKit(plan);}catch(error){ctx.addIssue({code:"custom",message:error.message,path:["animation"]});}
  const fail=(message,path=[])=>ctx.addIssue({code:"custom",message,path:["animation",...path]});
  const ids=new Set(a.cast.map(c=>c.id));if(ids.size!==a.cast.length||new Set(a.cast.map(c=>c.name.trim())).size!==a.cast.length)fail("أسماء وهويات الشخصيات يجب أن تكون مختلفة.");
  if(a.shots.length!==plan.scenes.length||new Set(a.shots.map(s=>s.sceneIndex)).size!==plan.scenes.length)fail("كل مشهد يحتاج إعداد حركة واحد.");
  const lines=new Set();let total=0;
  let artSize=0; for(const c of a.cast){for(const cycle of Object.values(c.artwork?.walkCycles||{}))for(const image of Object.values(cycle))artSize+=image.length;for(const i of c.artwork?.images||[])artSize+=i.image.length;for(const i of c.artwork?.rig||[])artSize+=i.image.length;for(const o of c.artwork?.outfits||[]){for(const i of o.images)artSize+=i.image.length;for(const i of o.rig||[])artSize+=i.image.length;}}for(const s of a.shots){artSize+=(s.artwork?.image.length||0)+(s.cinemaKit?.screen?.image.length||0);for(const p of s.props||[])artSize+=p.image.length+(p.stateImage?.length||0);} artSize+=a.musicTrack?.audio.length||0;for(const s of a.shots)artSize+=s.effect?.audio.length||0;if(artSize>3400000)fail("حجم صور المشروع أكبر من الحد المسموح.");
  for(const s of a.shots){
    const scene=plan.scenes[s.sceneIndex];if(!scene){fail("رقم مشهد غير صالح.");continue}
    if(a.renderer!=="layers-v1"&&(!s.placements.length||!s.dialogue.length))fail("المسار السابق محتاج شخصية وجملة واحدة على الأقل في كل مشهد.",["shots",s.sceneIndex]);
    if(a.renderer==="layers-v1"&&!s.placements.length&&!s.artwork&&!s.cinemaKit&&!s.props?.length&&!s.screenTexts?.length&&!scene.caption.trim())fail("اللقطة من غير شخصيات محتاجة صورة أو عنصر أو نص ظاهر.",["shots",s.sceneIndex]);
    const present=new Set(s.placements.map(p=>p.characterId));const slots=s.placements.map(p=>positions[p.position]).sort((a,b)=>a-b);
    if(present.size!==s.placements.length||[...present].some(i=>!ids.has(i))||slots.some((p,i)=>i>0&&p-slots[i-1]<.15))fail("وزّع الشخصيات دون تكرار أو تداخل في المشهد.");
    for(const p of s.placements){const c=a.cast.find(c=>c.id===p.characterId);if(c?.nativeModel)continue;const art=p.outfitId?c?.artwork?.outfits?.find(o=>o.id===p.outfitId):c?.artwork;if(p.walkDirection&&(p.action!=="walk"||p.outfitId||p.gesture!=="idle"||a.renderer!=="layers-v1"||s.artwork?.mode==="full"||s.dialogue.some(l=>l.speakerId===p.characterId)||!completeWalk(art?.walkCycles?.[p.walkDirection])))fail("المشي من المكتبة يحتاج أربع مراحل مختلفة، والملابس الأصلية، ومن غير كلام متزامن أو إشارة.");if(p.outfitId&&!art)fail("اختر ملابس محفوظة للشخصية.");if(p.action&&!c?.artwork&&s.artwork?.mode!=="full")fail("اختر صورًا للبطل قبل اختيار حركة الصور.");if(p.action&&p.action!=="stand"&&s.artwork?.mode!=="full"&&!p.walkDirection&&!(a.renderer==="layers-v1"&&art?.rig&&["walk","sit","stairs-up","stairs-down"].includes(p.action))){const poses=new Set(art?.images.map(i=>i.pose)||[]);if(p.action==="walk"||p.action.startsWith("stairs")){if(!poses.has("walk-a")||!poses.has("walk-b"))fail("حركة المشي والسلالم تحتاج صورتين لخطوتين مختلفتين.");}else if(!poses.has(p.action))fail("أضف صورة الوضعية المطلوبة للبطل.");}}
    const source=s.effect?.autoSource;
    if(source&&(s.artwork?.mode==="full"||(source.kind==="prop"
      ?!s.props?.some(p=>p.id===source.assetId)
      :!present.has(source.characterId)||!a.cast.some(c=>c.id===source.characterId&&c.artwork?.id===source.assetId))))fail("مصدر مؤثر المشهد التلقائي مش ظاهر.",["shots",s.sceneIndex,"effect"]);
    if(s.screenTexts?.some(t=>t.end<=t.start||t.end>scene.seconds))fail("راجع بداية ونهاية النص الظاهر على الشاشة.");
    const starts=new Set();
    for(const l of s.dialogue){total++;if(lines.has(l.id)||!(a.pictureAd?l.speakerId==="narrator":present.has(l.speakerId))||l.start>=scene.seconds-.1||starts.has(l.start)||/[A-Za-z]/.test(l.pronunciation||l.text))fail("تأكد من المتكلم ووقت البداية والنطق العربي لكل جملة.");lines.add(l.id);starts.add(l.start);
      if(l.mouthCues?.length){
       const placement=s.placements.find(p=>p.characterId===l.speakerId);
       const speaker=a.cast.find(c=>c.id===l.speakerId);
       const snapshot=speaker?.artwork;
       const art=placement?.outfitId?snapshot?.outfits?.find(o=>o.id===placement.outfitId):snapshot;
       if(a.renderer!=="layers-v1"||s.artwork?.mode==="full"||(!art?.rig&&!speaker?.nativeModel)||["eat","enter","exit","think","tablet"].includes(placement?.action||""))
        fail("ضبط الشفايف يحتاج بطل بطبقات وجه في وضعية تدعم التحريك.");
       if(l.mouthCues.at(-1).endMs>Math.round((scene.seconds-l.start)*1000))fail("شكل فم يمتد خارج وقت اللقطة.");
      }
    }
  }
  if(total>12)fail("الحد الأقصى 12 جملة.");
}
export function characterConfigured(){return Boolean(process.env.N8N_CHARACTER_PLAN_URL&&process.env.CHARACTER_SERVICE_TOKEN&&process.env.CHARACTER_SERVICE_URL&&process.env.N8N_AD_APPROVED_PLAN_TOKEN)}
export function characterWorkflow(plan){
  const isCartoon=Boolean(plan.animation);
  const url=new URL(isCartoon?process.env.N8N_CHARACTER_PLAN_URL:process.env.N8N_AD_APPROVED_PLAN_URL);
  if(url.username||url.password||url.hash||!["http:","https:"].includes(url.protocol))throw Error("Invalid workflow");
  if(process.env.NODE_ENV==="production"&&url.protocol!=="https:"&&!(process.env.N8N_ALLOW_INTERNAL_HTTP==="true"&&["localhost","127.0.0.1","n8n"].includes(url.hostname)))throw Error("Invalid workflow transport");
  return {url,token:process.env.N8N_AD_APPROVED_PLAN_TOKEN};
}
export function characterDraftView(row){
  const { _jobToken,_rendererJobId,_jobProgress,_productionError,_cancelRequested,_studioSaved,_studioTarget,_cinemaManifest,_godotPilot,...plan}=row.production_plan||{};
  return {...row,production_plan:plan,has_video:Boolean(row.video_size),studioSaved:_studioSaved!==false,studioTargetId:_studioTarget?.id||null,progress:_jobProgress||null,productionError:_productionError||null,cancelRequested:Boolean(_cancelRequested)};
}
export function registerCharacterRoutes(app,{pool,requireAdmin,requirePermission,route,rateLimit,updateSchema,auditChange}){
 const auth=[requireAdmin,requirePermission("studio")];
 const uuid=/^[0-9a-f-]{36}$/i;
 registerPortraitRoutes(app,{pool,auth,route,rateLimit,auditChange});
 registerLayeredRoutes(app,{pool,auth,route,rateLimit,auditChange});
 app.post("/api/admin/content-studio/manual",...auth,route(async(req,res)=>{
  const parsed=updateSchema.safeParse(req.body);if(!parsed.success||!parsed.data.productionPlan.animation)return res.status(400).json({error:parsed.error?.issues[0]?.message||"راجع تفاصيل المشروع."});
  if(!await verifyPictureFiles(parsed.data.productionPlan))return res.status(400).json({error:"إحدى صور الإعلان تالفة أو مش مدعومة. ارفعها من جديد."});
  const x=parsed.data;const plan={...x.productionPlan,approved:false,campaign:{...x.productionPlan.campaign,totalDurationSeconds:x.productionPlan.scenes.reduce((n,s)=>n+s.seconds,0)}};
  const c=await pool.connect();try{await c.query("BEGIN");
  let target;
  if(x.studioTargetId){
   if(x.studioTargetId.toLowerCase()===studioCinemaProtectedDraftId()?.toLowerCase()){await c.query("ROLLBACK");return res.status(404).end();}
   if(x.studioSaved!==false){await c.query("ROLLBACK");return res.status(400).json({error:"الهدف للمراجعة المؤقتة فقط."});}
   const q=await c.query("SELECT id,updated_at::text AS stamp,status FROM content_studio_drafts WHERE id=$1 AND production_plan->'animation'->>'renderer'='layers-v1' AND COALESCE(production_plan->>'_studioSaved','true')<>'false' FOR SHARE",[x.studioTargetId]);
   if(!q.rowCount||q.rows[0].status==="generating"){await c.query("ROLLBACK");return res.status(409).json({error:"المشروع الأصلي مش متاح دلوقتي."});}
   target={id:q.rows[0].id,stamp:q.rows[0].stamp};
  }
  if(x.studioSaved===false){
   await c.query("DELETE FROM content_studio_drafts WHERE production_plan->>'_studioSaved'='false' AND status<>'generating' AND updated_at<now()-interval '24 hours'");
  }
  const stored={...plan,...(x.studioSaved===undefined?{}:{_studioSaved:x.studioSaved}),...(target?{_studioTarget:target}:{})};
  const q=await c.query("INSERT INTO content_studio_drafts(title,source_filename,brief_markdown,production_plan,status,created_by,updated_by) VALUES($1,'cartoon-manual.txt',$2,$3::jsonb,$4,$5,$5) RETURNING id,title,source_filename,brief_markdown,production_plan,status,video_size,video_generated_at,updated_at",[x.title,x.briefMarkdown,JSON.stringify(stored),x.status,req.admin.email]);
  await auditChange(c,req.admin.email,"content_studio.manual","content_studio_draft",q.rows[0].id,null,{title:x.title,status:x.status});await c.query("COMMIT");res.status(201).json({draft:characterDraftView(q.rows[0])});
  }catch(e){await c.query("ROLLBACK");throw e}finally{c.release()}
 }));
 app.post("/api/admin/content-studio/:id/keep",...auth,route(async(req,res)=>{
  if(!z.string().uuid().safeParse(req.params.id).success)return res.status(404).end();
  const c=await pool.connect();try{
   await c.query("BEGIN");
   const q=await c.query("SELECT id,production_plan->'_studioTarget' AS target FROM content_studio_drafts WHERE id=$1 AND status='video_ready' AND video_data IS NOT NULL AND production_plan->'animation'->>'renderer'='layers-v1' FOR UPDATE",[req.params.id]);
   if(!q.rowCount){await c.query("ROLLBACK");return res.status(409).json({error:"لازم المعاينة تخلص قبل حفظ الفيديو."});}
   const target=q.rows[0].target;
   let projectId=req.params.id;
   if(target){
    if(typeof target.id==="string"&&target.id.toLowerCase()===studioCinemaProtectedDraftId()?.toLowerCase()){await c.query("ROLLBACK");return res.status(404).end();}
    const promoted=await c.query(`UPDATE content_studio_drafts d SET title=p.title,brief_markdown=p.brief_markdown,
     production_plan=(p.production_plan-'_studioTarget')||jsonb_build_object('_studioSaved',true),
     status='video_ready',video_data=p.video_data,video_size=p.video_size,video_generated_at=p.video_generated_at,
     updated_at=now(),updated_by=$4
     FROM content_studio_drafts p WHERE d.id=$2 AND p.id=$1 AND d.id<>p.id AND d.updated_at=$3::timestamptz
     AND d.status<>'generating' AND d.production_plan->'animation'->>'renderer'='layers-v1'
     AND COALESCE(d.production_plan->>'_studioSaved','true')<>'false' RETURNING d.id`,[req.params.id,target.id,target.stamp,req.admin.email]);
    if(!promoted.rowCount){await c.query("ROLLBACK");return res.status(409).json({error:"النسخة المحفوظة اتغيّرت. المعاينة لسه موجودة ولم تستبدل المشروع."});}
    projectId=promoted.rows[0].id;
    await c.query("DELETE FROM content_studio_drafts WHERE id=$1 AND production_plan->>'_studioSaved'='false'",[req.params.id]);
   }else{
    await c.query("UPDATE content_studio_drafts SET production_plan=production_plan||jsonb_build_object('_studioSaved',true),updated_at=now(),updated_by=$2 WHERE id=$1",[req.params.id,req.admin.email]);
   }
   await auditChange(c,req.admin.email,"content_studio.video_kept","content_studio_draft",projectId,null,{projectId});
   await c.query("COMMIT");res.json({saved:true,projectId});
  }catch(e){await c.query("ROLLBACK");throw e;}finally{c.release();}
 }));
 app.delete("/api/admin/content-studio/:id",...auth,route(async(req,res)=>{
  const parsed=z.object({title:z.string().trim().min(1).max(180)}).strict().safeParse(req.body);
  if(!z.string().uuid().safeParse(req.params.id).success)return res.status(404).end();
  if(!parsed.success)return res.status(400).json({error:"أكد اسم المشروع اللي هتحذفه."});
  const c=await pool.connect();try{await c.query("BEGIN");
   const found=await c.query("SELECT id,title,status FROM content_studio_drafts WHERE id=$1 AND production_plan->'animation'->>'renderer'='layers-v1' FOR UPDATE",[req.params.id]);
   const row=found.rows[0];
   if(!row){await c.query("ROLLBACK");return res.status(404).json({error:"المشروع مش موجود."});}
   if(row.status==="generating"||row.title!==parsed.data.title){await c.query("ROLLBACK");return res.status(409).json({error:"المشروع قيد الإنتاج أو اسمه اتغير. حدّث القائمة وحاول تاني."});}
   await c.query("DELETE FROM content_studio_drafts WHERE id=$1",[row.id]);
   await auditChange(c,req.admin.email,"content_studio.deleted","content_studio_draft",row.id,{title:row.title,status:row.status},null);
   await c.query("COMMIT");res.json({deleted:true});
  }catch(e){await c.query("ROLLBACK");throw e;}finally{c.release();}
 }));
 app.get("/api/admin/content-studio/voices",...auth,route(async(_req,res)=>res.set("Cache-Control","no-store").json({voices:await onlineStudioCairoCatalog(),performanceModes:voicePerformanceModes,performancePolicies:true})));
 app.post("/api/admin/content-studio/voice-preview",...auth,rateLimit({windowMs:60000,limit:5,standardHeaders:"draft-8",legacyHeaders:false}),route(async(req,res)=>{
  const p=z.object({text:z.string().trim().min(1).max(90),pronunciation:z.string().max(90),performance:voicePerformanceSchema.optional(),voiceId:studioCairoVoiceSchema,pitch:z.number().min(-3).max(3),speed:z.number().min(.8).max(1.2),intonation:z.number().min(.8).max(1.2)}).strict().safeParse(req.body);if(!p.success||/[A-Za-z]/.test(p.data.pronunciation||p.data.text))return res.status(400).json({error:"اختار صوت قاهري من الستة واكتب نصًا عربيًا قصيرًا."});
  try{const audio=await synthesizeStudioCairoVoice(p.data);res.type("audio/wav").set("Cache-Control","no-store").send(audio);}catch{return res.status(502).json({error:"الصوت غير متاح أو تعذرت معاينته."})}
 }));
 app.post("/api/integrations/content-studio/:id/progress",route(async(req,res)=>{
  const token=String(req.get("authorization")||"").replace(/^Bearer /,"");if(!uuid.test(req.params.id)||!/^([a-f0-9]{64})$/.test(token))return res.status(401).end();
  const p=z.object({jobId:z.string().regex(/^[0-9a-f]{32}$/),stage:z.enum(["created","voices_ready","timeline_ready","scenes_ready"])}).strict().safeParse(req.body);if(!p.success)return res.status(400).end();
  const q=await pool.query("UPDATE content_studio_drafts SET production_plan=production_plan||jsonb_build_object('_rendererJobId',$3::text,'_jobProgress',$4::text) WHERE id=$1 AND status='generating' AND production_plan->>'_jobToken'=$2 RETURNING production_plan->>'_cancelRequested' AS cancelled",[req.params.id,createHash("sha256").update(token).digest("hex"),p.data.jobId,p.data.stage]);
  if(!q.rowCount)return res.status(409).end();if(q.rows[0].cancelled==="true"){await cancelRenderer(p.data.jobId);return res.status(409).json({cancelled:true})}res.json({accepted:true});
 }));
 app.post("/api/admin/content-studio/:id/cancel",...auth,route(async(req,res)=>{
  if(!uuid.test(req.params.id))return res.status(404).end();
  const layered=await pool.query(layeredCancelSQL,[req.params.id]);
  if(layered.rowCount)return res.status(202).json({accepted:true});
  const portrait=await pool.query(portraitCancelSQL,[req.params.id]);
  if(portrait.rowCount)return res.status(202).json({accepted:true});
  const q=await pool.query("UPDATE content_studio_drafts SET production_plan=production_plan||jsonb_build_object('_cancelRequested',true) WHERE id=$1 AND status='generating' AND production_plan ? 'animation' RETURNING production_plan->>'_rendererJobId' AS renderer",[req.params.id]);
  if(!q.rowCount)return res.status(409).json({error:"لا يوجد إنتاج كرتوني جارٍ."});if(q.rows[0].renderer)await cancelRenderer(q.rows[0].renderer);res.status(202).json({accepted:true});
 }));
}
async function cancelRenderer(id){if(!/^[a-f0-9]{32}$/.test(id)||!characterConfigured())return;try{await fetch(new URL("/jobs/"+id+"/cancel",process.env.CHARACTER_SERVICE_URL),{method:"POST",headers:{Authorization:"Bearer "+process.env.CHARACTER_SERVICE_TOKEN,"Content-Type":"application/json"},body:"{}",redirect:"error",signal:AbortSignal.timeout(5000)});}catch{}}

