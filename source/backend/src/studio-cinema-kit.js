import { z } from "zod";
import {artImage} from "./content-studio-assets.js";

export const cinemaKitReleaseDigest="c6e36674e20503466bcf70cf75767fd3033858a863724eeb5677408b7400108a";
export const cinemaKitRelease=(env=process.env)=>env.STUDIO_CINEMA_KIT_SHA256===cinemaKitReleaseDigest?cinemaKitReleaseDigest:null;
export const cinemaKitAssetIds=["plinth-round","plinth-rect","screen-phone","screen-desktop","screen-laptop","table","shelves","cabinet","plant","box"];
const screenIds=new Set(["screen-phone","screen-desktop","screen-laptop"]);
export const cinemaKitSchema=z.object({
 stage:z.literal("sweep"),
 lighting:z.enum(["neutral","contrast"]),
 world:z.enum(["soft-white","studio-reflections"]),
 items:z.array(z.object({id:z.enum(cinemaKitAssetIds),slot:z.enum(["left","center","right"])}).strict()).min(1).max(3),
 screen:z.object({slot:z.enum(["left","center","right"]),image:artImage}).strict().optional()
}).strict().refine(v=>new Set(v.items.map(x=>x.slot)).size===v.items.length&&new Set(v.items.map(x=>x.id)).size===v.items.length,"اختار قطعة مختلفة لكل مكان.").refine(v=>!v.screen||v.items.some(x=>x.slot===v.screen.slot&&screenIds.has(x.id)),"اختار شاشة Blender موجودة في اللقطة للصورة.");
export const hasCinemaKit=plan=>Boolean(plan?.animation?.shots?.some(s=>s.cinemaKit));
export function validateCinemaKit(plan){
 if(!hasCinemaKit(plan))return;
 const a=plan.animation;
 if(a.renderer!=="layers-v1"||a.pictureAd||!["9:16","16:9"].includes(plan.campaign?.format))throw Error("أصول Blender متاحة في مسار الاستوديو، رأسي أو أفقي.");
 for(const s of a.shots){
  if(!s.cinemaKit)continue;
  if(!cinemaKitSchema.safeParse(s.cinemaKit).success)throw Error("اختيار غير صالح من مكتبة Blender.");
  if(s.artwork||s.props?.length||s.placements?.length||s.dialogue?.length)throw Error("خلّي لقطة Blender مستقلة عن صور الخلفية والشخصيات والحوار.");
  if(plan.scenes?.[s.sceneIndex]?.motion!=="static")throw Error("اختار كاميرا ثابتة داخل لقطة Blender.");
 }
}
