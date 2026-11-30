export const nativeModelIds=["adam-v3","karim-v3","hanaa-v1","sherin-v1","omar-v1","salma-v1"];
const hex=/^[a-f0-9]{64}$/;
export const nativeRelease=(env=process.env)=>hex.test(env.STUDIO_NATIVE_MODELS_SHA256||"")?env.STUDIO_NATIVE_MODELS_SHA256:null;
export const womenNativeModels=new Set(["hanaa-v1","sherin-v1"]);
export const womenRelease=(env=process.env)=>Boolean(nativeRelease(env)&&nativeRelease(env)===env.STUDIO_NATIVE_MODELS_WOMEN_SHA256);
export const hasWomenModels=plan=>Boolean(plan?.animation?.cast?.some(c=>womenNativeModels.has(c.nativeModel)));
export const kidsNativeModels=new Set(["omar-v1","salma-v1"]);
export const kidsRelease=(env=process.env)=>Boolean(womenRelease(env)&&nativeRelease(env)===env.STUDIO_NATIVE_MODELS_KIDS_SHA256);
export const hasKidsModels=plan=>Boolean(plan?.animation?.cast?.some(c=>kidsNativeModels.has(c.nativeModel)));
export const hasKidsMotion=plan=>Boolean(plan?.animation?.shots?.some(s=>s.artwork?.mode!=="full"&&s.placements?.some(p=>["walk","sit"].includes(p.action||p.pose)&&plan.animation.cast?.some(c=>c.id===p.characterId&&kidsNativeModels.has(c.nativeModel)))));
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
   if(!(womenNativeModels.has(c.nativeModel)?["stand"]:kidsNativeModels.has(c.nativeModel)?["stand","walk","sit"]:["stand","walk"]).includes(action)||p.outfitId||p.walkDirection||p.gesture!=="idle")
    throw Error(kidsNativeModels.has(c.nativeModel)?"عمر وسلمى 3D: الوقوف أو المشي أو القعدة، من غير إيماءة أو طقم بديل.":womenNativeModels.has(c.nativeModel)?"ريم وندا 3D: الوقوف فقط، من غير إيماءة أو طقم بديل في نفس اللقطة.":"آدم وكريم 3D: الوقوف أو المشي من غير إيماءة أو طقم بديل.");
   const seconds=plan.scenes[shot.sceneIndex]?.seconds;
   if(!Number.isInteger(seconds)||seconds<3||seconds>8)throw Error("حدد مدة لقطة صحيحة للمجسم.");
   if(kidsNativeModels.has(c.nativeModel)&&action!=="stand"&&seconds>4)throw Error("مشي وقعدة عمر وسلمى: خلّي مدة اللقطة من ٣ إلى ٤ ثواني.");
   actorSeconds+=seconds;
  }
 }
 if(!actorSeconds||actorSeconds>16)throw Error("حدد ظهور الشخصية ثلاثية الأبعاد لمدة لا تتجاوز 16 ثانية إجماليًا.");
}
