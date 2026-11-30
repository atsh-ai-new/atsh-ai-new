import {cinemaKitRelease,hasCinemaKit,validateCinemaKit} from "./studio-cinema-kit.js";
import {nativeRelease,hasNativeModels,womenRelease,hasWomenModels,kidsRelease,hasKidsModels,hasKidsMotion,validateNativeModels} from "./studio-native-models.js";
import {validatePictureAd} from "./studio-picture-ad.js";
import {createHash,randomBytes,timingSafeEqual} from "node:crypto";
import {requireCurrentStudioSound} from "./studio-sound-policy.js";
import {studioCairoVoiceAvailable,synthesizeStudioCairoVoice,resolveVoicePerformance,prepareVoicePerformance} from "./studio-voices.js";
import {contentVideoTimeoutMinutes} from "./content-video-timeout.js";

import {studioCinemaConfig,studioCinemaProtectedDraftId,validCinemaDigest,cinemaPreviewEligible} from "./studio-cinema.js";

export const completeWalk=cycle=>new Set(["contactA","passA","contactB","passB"].map(key=>cycle?.[key]).filter(Boolean)).size===4;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const key=/^[a-f0-9]{64}$/;
const digest=t=>createHash("sha256").update(t).digest("hex");
const voiceCacheEpoch=randomBytes(16).toString("hex"); // A new API process invalidates old voice snapshots.
function lineVoiceInput(a,line,character){
 const {pitch,speed,intonation,voiceId}=character.voice;
 return {text:line.text,pronunciation:line.pronunciation||"",performance:resolveVoicePerformance(a.performancePolicy,line.performance),pitch,speed,intonation,voiceId};
}
export function previewVoiceKeys(a,epoch=voiceCacheEpoch){
 return Object.fromEntries(a.shots.flatMap(s=>s.dialogue.map(line=>{
  const character=a.cast.find(c=>c.id===line.speakerId);
  if(!character)return [line.id,null];
  const prepared=prepareVoicePerformance(lineVoiceInput(a,line,character));
  const normalized=prepared.voiceId&&prepared.voiceId!=="local-msa"?{...prepared,pitch:0,intonation:1}:prepared;
  return [line.id,digest(JSON.stringify([epoch,process.env.STUDIO_VOICE_PROFILE_REVISION||"",normalized]))];
 })));
}
export function layeredConfigured(){return key.test(process.env.LAYERED_WORKER_TOKEN||"")&&Boolean(process.env.CHARACTER_SERVICE_URL&&process.env.CHARACTER_SERVICE_TOKEN);}
export function layeredAuthorized(header,secret=process.env.LAYERED_WORKER_TOKEN){
 return typeof secret==="string"&&key.test(secret)&&typeof header==="string"&&/^Bearer [a-f0-9]{64}$/.test(header)&&timingSafeEqual(Buffer.from(header.slice(7)),Buffer.from(secret));
}
export function layeredInput(plan){
 const a=plan?.animation;
 if(!a||a.renderer!=="layers-v1"||!["9:16","16:9"].includes(plan.campaign.format))throw Error("اختر محرك الأنيميشن 2.5D ومقاس الشاشة.");
 validateNativeModels(plan);
 validatePictureAd(plan);
 validateCinemaKit(plan);
 requireCurrentStudioSound(a);
 for(const shot of a.shots){
  if(shot.dialogue.some(l=>!studioCairoVoiceAvailable(a.cast.find(c=>c.id===l.speakerId)?.voice.voiceId)))throw Error("أحد أصوات الشخصيات غير مجهز.");
  if(shot.dialogue.some(l=>l.text.length>90||(l.pronunciation||"").length>90))throw Error("اختصر كل جملة إلى 90 حرفًا.");
  if(shot.props?.some(p=>["open","close"].includes(p.motion)&&!p.stateImage))throw Error("حركة الباب تتطلب صورة الحالة الأخرى.");
  if(shot.artwork?.mode==="full")continue;
  for(const p of shot.placements){
   const c=a.cast.find(c=>c.id===p.characterId);
   if(c?.nativeModel)continue;
   const art=p.outfitId?c?.artwork?.outfits?.find(o=>o.id===p.outfitId):c?.artwork;
   if(!art?.images.some(i=>i.pose==="stand"))throw Error("أضف صورة وقوف لكل بطل من المكتبة.");
   if(!art.rig&&p.gesture!=="idle"&&!art.images.some(i=>i.pose===p.gesture))throw Error("حركة اليدين تحتاج بطلًا مجهزًا بطبقات التحريك أو اختر استماع.");
   const action=p.action||p.pose||"stand";
   const poses=new Set(art.images.map(i=>i.pose));
   if(p.walkDirection&&(action!=="walk"||p.outfitId||p.gesture!=="idle"||shot.dialogue.some(l=>l.speakerId===p.characterId)||!completeWalk(art.walkCycles?.[p.walkDirection])))throw Error("المشي من المكتبة يحتاج أربع مراحل مختلفة وعدم الكلام في نفس المشهد.");
   if(!p.walkDirection&&(action.startsWith("stairs")||action==="walk")){if(!art.rig&&!(poses.has("walk-a")&&poses.has("walk-b")))throw Error("المشي يحتاج طبقات التحريك أو صورتين للخطوات.");}
   if(["sit","enter","exit","eat","think","tablet"].includes(action)&&!poses.has(action)&&!(art.rig&&action==="sit"))throw Error("أضف صورة الوضعية المطلوبة.");
   if(shot.dialogue.some(l=>l.speakerId===c.id)&&!art.rig&&!poses.has("talk-open"))throw Error("أضف وضعية الفم المفتوح للبطل المتكلم أو جهزه بطبقات التحريك.");
  }
 }
 return plan;
}
export const studioGodotPilotTitle=(env=process.env)=>{
 const title=env.STUDIO_GODOT_PILOT_TITLE;
 return typeof title==="string"&&title.length<=180&&title.trim()?title:null;
};
export function godotPilotEligible(row,admin){
 const plan=row?.production_plan;
 return row?.status==="reviewed"&&row.pilot_fresh===true&&admin?.role==="owner"&&
  typeof admin.email==="string"&&admin.email.length>0&&row.updated_by===admin.email&&
  plan?.animation?.renderer==="layers-v1"&&plan._studioSaved===false&&plan._studioTarget==null;
}
export const layeredCancelSQL="UPDATE content_studio_drafts SET status='reviewed',updated_at=now(),production_plan=(production_plan-'_jobToken'-'_jobProgress'-'_rendererJobId'-'_cancelRequested'-'_cinemaManifest'-'_godotPilot')||jsonb_build_object('_productionError','character_cancelled') WHERE id=$1 AND status='generating' AND production_plan->>'_jobProgress' IN ('layered_queued','layered_running','layered_voices','layered_rendering') RETURNING id";
export function registerLayeredRoutes(app,{pool,auth,route,rateLimit,auditChange}){
 const nativeOnline=()=>Boolean(nativeRelease()&&lastNativeRelease===nativeRelease()&&Date.now()-lastNativeSeen<90000);
 const kidsMotionOnline=()=>nativeOnline()&&kidsRelease()&&Date.now()-lastKidsMotionSeen<90000&&lastKidsMotionSeen>0;
 const cinemaKitOnline=()=>Boolean(cinemaKitRelease()&&lastCinemaKitSeen>0&&Date.now()-lastCinemaKitSeen<90000);
 const pictureAdsOnline=()=>lastPictureAdsSeen>0&&Date.now()-lastPictureAdsSeen<90000;
 let lastCinemaKitSeen=0,lastPictureAdsSeen=0,lastKidsMotionSeen=0,lastNativeSeen=0,lastNativeRelease=null,lastSeen=0,lastCacheSeen=0,lastMouthCuesSeen=0,cinemaSeenAt=0,lastCinemaManifest=null,godotSeenAt=0,lastGodotTitle=null;
 const base="/api/admin/content-studio",api="/api/integrations/layered-worker";
 const limit=()=>rateLimit({windowMs:60000,limit:40,standardHeaders:"draft-8",legacyHeaders:false});
 const authenticate=(req,res,next)=>{if(!layeredConfigured()||!layeredAuthorized(req.get("authorization")))return res.status(401).end();lastSeen=Date.now();next();};
 app.get(base+"/layered/status",...auth,route(async(req,res)=>{
  const found=req.admin.role==="owner"?studioCinemaConfig():null;
  const cinemaPilot=found?{id:found.id,online:lastCinemaManifest===found.manifest&&Date.now()-cinemaSeenAt<90000}:null;
  res.set("Cache-Control","no-store").json({configured:layeredConfigured(),online:layeredConfigured()&&Date.now()-lastSeen<90000,pictureAds:layeredConfigured()&&pictureAdsOnline(),cinemaKit:layeredConfigured()&&cinemaKitOnline(),shotCache:Date.now()-lastCacheSeen<90000,mouthCues:Date.now()-lastMouthCuesSeen<90000,nativeModels:nativeOnline(),nativeWomen:nativeOnline()&&womenRelease(),nativeKids:nativeOnline()&&kidsRelease(),nativeKidsMotion:kidsMotionOnline(),...(cinemaPilot?{cinemaPilot}:{})});
 }));
 app.post(base+"/:id/layered",...auth,limit(),route(async(req,res)=>{
  if(!uuid.test(req.params.id))return res.status(404).end();
  const protectedDraft=studioCinemaProtectedDraftId()===req.params.id.toLowerCase();
  const pilot=protectedDraft?studioCinemaConfig():null;
  if(protectedDraft&&req.admin.role!=="owner")return res.status(404).end();
  if(protectedDraft&&(!pilot||lastCinemaManifest!==pilot.manifest||Date.now()-cinemaSeenAt>=90000))return res.status(503).json({error:"عامل الإخراج السينمائي الخاص غير متصل."});
  if(!layeredConfigured())return res.status(503).json({error:"محرك الأنيميشن على السيرفر غير مهيأ."});
  const c=await pool.connect();
  try{
   await c.query("BEGIN");
   const q=await c.query("SELECT status,title,updated_by,production_plan,created_at>=now()-interval '30 minutes' AS pilot_fresh FROM content_studio_drafts WHERE id=$1 FOR UPDATE",[req.params.id]);
   if(!q.rowCount||q.rows[0].status!=="reviewed"){await c.query("ROLLBACK");return res.status(409).json({error:"احفظ واعتمد المشروع أولًا."});}
   const row=q.rows[0],godotTitle=studioGodotPilotTitle();
   const godotPilot=godotTitle!==null&&row.title===godotTitle;
   if(godotPilot&&req.admin.role!=="owner"){
    await c.query("ROLLBACK");return res.status(404).end();
   }
   if(godotPilot&&(protectedDraft||!godotPilotEligible(row,req.admin))){
    await c.query("ROLLBACK");return res.status(409).json({error:"اختبار الحركة يحتاج معاينة خاصة جديدة اعتمدها المالك."});
   }
   if(godotPilot&&(lastGodotTitle!==godotTitle||Date.now()-godotSeenAt>=90000)){
    await c.query("ROLLBACK");return res.status(503).json({error:"عامل اختبار الحركة الخاص غير متصل."});
   }
   if(pilot&&!cinemaPreviewEligible(q.rows[0].production_plan,pilot)){
    await c.query("ROLLBACK");return res.status(409).json({error:"الخطة الحالية غير مطابقة للنسخة السينمائية المعتمدة."});
   }
   if(row.production_plan.animation?.pictureAd===true&&(pilot||godotPilot||!pictureAdsOnline())){
    await c.query("ROLLBACK");return res.status(503).json({error:"محرك إعلان الصور غير متصل دلوقتي. احفظ الإعلان وجرّب تاني."});
   }
   if(hasCinemaKit(row.production_plan)&&(pilot||godotPilot||!cinemaKitOnline())){
    await c.query("ROLLBACK");return res.status(503).json({error:"محرك أصول Blender غير متصل. احفظ المشروع وجرّب تاني."});
   }
   if(!pilot&&hasNativeModels(row.production_plan)&&(godotPilot||!nativeOnline()||(hasWomenModels(row.production_plan)&&!womenRelease())||(hasKidsModels(row.production_plan)&&!kidsRelease())||(hasKidsMotion(row.production_plan)&&!kidsMotionOnline()))){
    await c.query("ROLLBACK");return res.status(503).json({error:"عامل رندر الشخصيات ثلاثية الأبعاد غير متصل."});
   }
   try{const plan=pilot?null:layeredInput(q.rows[0].production_plan);
    if(!godotPilot&&Date.now()-lastMouthCuesSeen>=90000&&plan?.animation.shots.some(s=>s.dialogue.some(l=>l.mouthCues?.length)))throw Error("محرك الإخراج المتصل لا يدعم ضبط أشكال الفم بعد.");
   }catch(e){await c.query("ROLLBACK");return res.status(400).json({error:e.message});}
   const godotMarker=godotPilot?"||jsonb_build_object('_godotPilot',true)":"";
   await c.query("UPDATE content_studio_drafts SET status='generating',updated_at=now(),updated_by=$2,production_plan=(production_plan-'_jobToken'-'_jobProgress'-'_rendererJobId'-'_cancelRequested'-'_productionError'-'_cinemaManifest'-'_godotPilot')||jsonb_build_object('_jobProgress','layered_queued')||jsonb_strip_nulls(jsonb_build_object('_cinemaManifest',$3::text))"+godotMarker+" WHERE id=$1",[req.params.id,req.admin.email,pilot?.manifest??null]);
   await auditChange(c,req.admin.email,"content_studio.layered_queued","content_studio_draft",req.params.id,{status:"reviewed"},{status:"generating"});
   await c.query("COMMIT");res.status(202).json({status:"generating",progress:"layered_queued"});
  }catch(e){await c.query("ROLLBACK");throw e;}finally{c.release();}
 }));
 const claimJobs=godotLane=>route(async(req,res)=>{
  const configuredCinema=studioCinemaConfig();
  const cinemaClaim=req.body?.cinemaManifest,godotClaim=req.body?.godotPilot;
  const godotTitle=studioGodotPilotTitle();
  const nativeClaim=req.body?.nativeModels;
  if(nativeClaim!==undefined&&(godotLane||cinemaClaim!==undefined||!nativeRelease()||nativeClaim!==nativeRelease()))return res.status(409).end();
  const kitClaim=req.body?.cinemaKit;
  const acceptsCinemaKit=typeof kitClaim==="string"&&nativeClaim!==undefined&&!godotLane&&godotClaim===undefined&&cinemaClaim===undefined&&kitClaim===cinemaKitRelease();
  if(kitClaim!==undefined&&!acceptsCinemaKit)return res.status(409).end();
  if(acceptsCinemaKit)lastCinemaKitSeen=Date.now();
  const acceptsKidsMotion=nativeClaim!==undefined&&req.body?.nativeKidsMotion===true&&kidsRelease();
  if(nativeClaim!==undefined){lastNativeRelease=nativeClaim;lastNativeSeen=Date.now();if(acceptsKidsMotion)lastKidsMotionSeen=lastNativeSeen;}
  const acceptsPictures=!godotLane&&cinemaClaim===undefined&&nativeClaim===undefined&&req.body?.pictureAds===true;
  const supportsMouthCues=req.body?.mouthCues===true;
  const supportsShotCache=req.body?.shotCache===true;
  if((godotClaim!==undefined)!==godotLane)return res.status(409).end();
  if(godotLane){
   if(godotClaim!==true||cinemaClaim!==undefined||!godotTitle||!supportsMouthCues||req.body?.shotCache!==false)return res.status(409).end();
   godotSeenAt=Date.now();lastGodotTitle=godotTitle;
  }else if(cinemaClaim!==undefined){
   if(!validCinemaDigest(cinemaClaim)||configuredCinema?.manifest!==cinemaClaim)return res.status(409).end();
   cinemaSeenAt=Date.now();lastCinemaManifest=cinemaClaim;
  }else{
   if(acceptsPictures)lastPictureAdsSeen=Date.now();
   if(supportsShotCache)lastCacheSeen=Date.now();
   if(supportsMouthCues)lastMouthCuesSeen=Date.now();
  }
  const token=randomBytes(32).toString("hex");
  const q=await pool.query(`WITH pending AS (SELECT id FROM content_studio_drafts WHERE status='generating' AND production_plan->>'_jobProgress'='layered_queued' AND (CASE WHEN $6::boolean THEN production_plan->'_godotPilot'='true'::jsonb AND title=$7::text ELSE NOT (production_plan ? '_godotPilot') END) AND (($4::text IS NULL AND production_plan->>'_cinemaManifest' IS NULL) OR ($4::text IS NOT NULL AND id=$5::uuid AND production_plan->>'_cinemaManifest'=$4::text)) AND ($4::text IS NOT NULL OR $3::boolean OR NOT EXISTS (SELECT 1 FROM jsonb_array_elements(COALESCE(production_plan->'animation'->'shots','[]'::jsonb)) AS shot(value), LATERAL jsonb_array_elements(COALESCE(shot.value->'dialogue','[]'::jsonb)) AS line(value) WHERE jsonb_array_length(COALESCE(line.value->'mouthCues','[]'::jsonb))>0)) AND ($4::text IS NOT NULL OR $8::text IS NOT NULL OR NOT EXISTS (
      SELECT 1 FROM jsonb_array_elements(COALESCE(production_plan->'animation'->'cast','[]'::jsonb)) AS performer(value) WHERE performer.value ? 'nativeModel')) AND ($9::boolean OR NOT EXISTS (SELECT 1 FROM jsonb_array_elements(COALESCE(production_plan->'animation'->'cast','[]'::jsonb)) AS performer(value) WHERE performer.value->>'nativeModel' IN ('omar-v1','salma-v1'))) AND ($10::boolean OR NOT EXISTS (
       SELECT 1 FROM jsonb_array_elements(COALESCE(production_plan->'animation'->'shots','[]'::jsonb)) AS shot(value)
       CROSS JOIN LATERAL jsonb_array_elements(COALESCE(shot.value->'placements','[]'::jsonb)) AS placed(value)
       JOIN LATERAL jsonb_array_elements(COALESCE(production_plan->'animation'->'cast','[]'::jsonb)) AS actor(value)
         ON actor.value->>'id'=placed.value->>'characterId'
       WHERE COALESCE(shot.value->'artwork'->>'mode','')<>'full'
       AND actor.value->>'nativeModel' IN ('omar-v1','salma-v1') AND COALESCE(placed.value->>'action',placed.value->>'pose') IN ('walk','sit'))) AND ($11::boolean OR production_plan->'animation'->'pictureAd' IS DISTINCT FROM 'true'::jsonb) AND ($12::boolean OR NOT EXISTS (SELECT 1 FROM jsonb_array_elements(COALESCE(production_plan->'animation'->'shots','[]'::jsonb)) AS shot(value) WHERE shot.value ? 'cinemaKit')) AND updated_at>=now()-make_interval(mins => $2::integer) ORDER BY updated_at,id FOR UPDATE SKIP LOCKED LIMIT 1)
  UPDATE content_studio_drafts d SET updated_at=now(),production_plan=d.production_plan||jsonb_build_object('_jobProgress','layered_running','_jobToken',$1::text) FROM pending WHERE d.id=pending.id RETURNING d.id,d.production_plan,d.updated_by`,[digest(token),contentVideoTimeoutMinutes(),supportsMouthCues,cinemaClaim??null,configuredCinema?.id??null,godotClaim===true,godotClaim===true?godotTitle:null,nativeClaim??null,kidsRelease(),acceptsKidsMotion,acceptsPictures,acceptsCinemaKit]);
  res.set("Cache-Control","no-store");if(!q.rowCount)return res.status(204).end();
  const { _jobToken,_jobProgress,_cinemaManifest,_godotPilot,...plan}=q.rows[0].production_plan;
  const row=q.rows[0];
  if(_cinemaManifest){
   // The dedicated worker only needs the locked format and shot durations.
   return res.json({id:row.id,jobToken:token,cinemaManifest:_cinemaManifest,plan:{campaign:{format:plan.campaign.format},scenes:plan.scenes.map(s=>({seconds:s.seconds}))}});
  }
  try{requireCurrentStudioSound(plan.animation);}catch(e){
   await pool.query("UPDATE content_studio_drafts SET status='reviewed',updated_at=now(),production_plan=(production_plan-'_jobToken'-'_jobProgress'-'_godotPilot')||jsonb_build_object('_productionError','retired_studio_audio') WHERE id=$1 AND production_plan->>'_jobToken'=$2",[row.id,digest(token)]);
   return res.status(204).end();
  }
  if(_godotPilot===true)return res.json({id:row.id,jobToken:token,godotPilot:true,plan});
  const keepPreview=supportsShotCache&&plan._studioSaved===false&&typeof row.updated_by==="string"&&row.updated_by;
  const keys=keepPreview?previewVoiceKeys(plan.animation):null;
  const scope=keys&&Object.values(keys).every(Boolean)?digest(JSON.stringify([row.id,row.updated_by])):null;
  res.json({id:row.id,jobToken:token,plan,...(hasNativeModels(plan)||hasCinemaKit(plan)?{nativeModels:nativeClaim}:{}),...(hasCinemaKit(plan)?{cinemaKit:kitClaim}:{}),...(scope?{previewCacheScope:scope,previewVoiceKeys:keys}:{})});
 });
 // A rollback to an older backend returns 404 here rather than letting the
 // canary worker claim an unrelated ordinary job from the legacy endpoint.
 app.post(api+"/claim",limit(),authenticate,claimJobs(false));
 app.post(api+"/godot-claim",limit(),authenticate,claimJobs(true));
 app.post(api+"/heartbeat",limit(),authenticate,route(async(req,res)=>{
  const {id,jobToken,stage}=req.body||{};
  if(typeof id!=="string"||!uuid.test(id)||!key.test(jobToken||"")||!["layered_running","layered_voices","layered_rendering"].includes(stage))return res.status(400).end();
  const q=await pool.query("UPDATE content_studio_drafts SET updated_at=now(),production_plan=production_plan||jsonb_build_object('_jobProgress',$3::text) WHERE id=$1 AND status='generating' AND production_plan->>'_jobProgress' IN ('layered_running','layered_voices','layered_rendering') AND production_plan->>'_jobToken'=$2 RETURNING id,title,production_plan->'_godotPilot' AS godot_pilot,production_plan->>'_cinemaManifest' AS cinema_manifest",[id,digest(jobToken),stage]);
  if(q.rowCount){
   const row=q.rows[0];
   if(row.godot_pilot===true){
    if(req.body?.mouthCues===true&&row.title===studioGodotPilotTitle()){godotSeenAt=Date.now();lastGodotTitle=row.title;}
   }else if(!row.cinema_manifest){
    const reported=req.body?.nativeModels;
    if(cinemaKitRelease()&&req.body?.cinemaKit===cinemaKitRelease()&&typeof reported==="string"&&reported===nativeRelease())lastCinemaKitSeen=Date.now();
    if(reported===undefined&&req.body?.pictureAds===true)lastPictureAdsSeen=Date.now();
    if(typeof reported==="string"&&reported===nativeRelease()){lastNativeRelease=reported;lastNativeSeen=Date.now();if(req.body?.nativeKidsMotion===true&&kidsRelease())lastKidsMotionSeen=lastNativeSeen;}
    if(req.body?.mouthCues===true)lastMouthCuesSeen=Date.now();
    if(req.body?.shotCache===true)lastCacheSeen=Date.now();
   }
  }
  res.status(q.rowCount?204:409).end();
 }));
 // Synthesise only a line in the claimed saved project (no arbitrary TTS proxy).
 app.post(api+"/voice",limit(),authenticate,route(async(req,res)=>{
  const {id,jobToken,lineId}=req.body||{};
  if(typeof id!=="string"||!uuid.test(id)||!key.test(jobToken||"")||typeof lineId!=="string")return res.status(400).end();
  const q=await pool.query("SELECT production_plan FROM content_studio_drafts WHERE id=$1 AND status='generating' AND production_plan->>'_jobToken'=$2 AND production_plan->>'_cinemaManifest' IS NULL AND production_plan->>'_jobProgress' IN ('layered_running','layered_voices','layered_rendering')",[id,digest(jobToken)]);
  if(!q.rowCount)return res.status(409).end();
  const a=q.rows[0].production_plan.animation,line=a.shots.flatMap(s=>s.dialogue).find(l=>l.id===lineId),c=a.cast.find(c=>c.id===line?.speakerId);
  if(!line||!c)return res.status(404).end();
  try{
   const audio=await synthesizeStudioCairoVoice(lineVoiceInput(a,line,c));
   res.type("audio/wav").set("Cache-Control","no-store").send(audio);
  }catch{return res.status(502).end();}
 }));
}

