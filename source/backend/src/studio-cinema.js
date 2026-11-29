import {createHash} from "node:crypto";

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const hex=/^[0-9a-f]{64}$/;
export const validCinemaDigest=value=>typeof value==="string"&&hex.test(value);

function canonical(value){
 if(Array.isArray(value))return value.map(canonical);
 if(value!==null&&typeof value==="object")return Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])]));
 return value;
}
export function cinemaPlanDigest(value){
 const plan=Object.fromEntries(Object.entries(value).filter(([key])=>!key.startsWith("_")));
 return createHash("sha256").update(JSON.stringify(canonical(plan))).digest("hex");
}
export const studioCinemaProtectedDraftId=(env=process.env)=>uuid.test(env.STUDIO_CINEMA_DRAFT_ID||"") ? env.STUDIO_CINEMA_DRAFT_ID : null;
export function studioCinemaConfig(env=process.env){
 const id=studioCinemaProtectedDraftId(env);
 const {STUDIO_CINEMA_PLAN_SHA256:plan,STUDIO_CINEMA_MANIFEST_SHA256:manifest}=env;
 return id&&validCinemaDigest(plan)&&validCinemaDigest(manifest)?{id,plan,manifest}:null;
}
export function cinemaPreviewEligible(plan,config){
 return plan?.animation?.renderer==="layers-v1"&&plan._studioSaved===false&&!plan._studioTarget
  &&cinemaPlanDigest(plan)===config.plan;
}
