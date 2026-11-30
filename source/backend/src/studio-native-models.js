export const nativeModelIds=["adam-v3","karim-v3"];
const hex=/^[a-f0-9]{64}$/;
export const nativeRelease=(env=process.env)=>hex.test(env.STUDIO_NATIVE_MODELS_SHA256||"")?env.STUDIO_NATIVE_MODELS_SHA256:null;
export const hasNativeModels=(plan)=>Boolean(plan?.animation?.cast?.some(c=>c.nativeModel));
export function validateNativeModels(plan){
 if(!hasNativeModels(plan))return;
 const a=plan.animation;
 if(a.renderer!=="layers-v1")throw Error("المجسم ثلاثي الأبعاد يحتاج محرك الستوديو.");
 for(const c of a.cast)if(c.nativeModel&&(!nativeModelIds.includes(c.nativeModel)||c.artwork))throw Error("اختار المجسم أو صور البطل، مش الاتنين.");
 let actorSeconds=0;
 for(const shot of a.shots){
  if(shot.artwork?.mode==="full")continue;
  for(const p of shot.placements){
   const c=a.cast.find(v=>v.id===p.characterId);
   if(!c?.nativeModel)continue;
   const action=p.action||p.pose||"stand";
   if(!["stand","walk"].includes(action)||p.outfitId||p.walkDirection||p.gesture!=="idle")
    throw Error("آدم وكريم 3D: استخدم الوقوف أو المشي، من غير إيماءة أو طقم بديل في نفس اللقطة.");
   const seconds=plan.scenes[shot.sceneIndex]?.seconds;
   if(!Number.isInteger(seconds)||seconds<3||seconds>8)throw Error("حدد مدة لقطة صحيحة للمجسم.");
   actorSeconds+=seconds;
  }
 }
 if(!actorSeconds||actorSeconds>16)throw Error("حدد ظهور الشخصية ثلاثية الأبعاد لمدة لا تتجاوز 16 ثانية إجماليًا.");
}
