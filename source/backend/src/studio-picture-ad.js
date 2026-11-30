import sharp from "sharp";
import {isStudioCairoVoice} from "./studio-sound-policy.js";

export function validatePictureAd(plan){
  const a=plan.animation;
  if(!a?.pictureAd){
    if(a?.shots.some(s=>s.artwork?.layout!==undefined||s.artwork?.entrance!==undefined))throw Error("اختيارات عرض الصور مخصصة لإعلان بالصور.");
    return;
  }
  const voice=a.cast[0];
  if(a.renderer!=="layers-v1"||a.cast.length!==1||voice.id!=="narrator"||voice.artwork||voice.nativeModel||!isStudioCairoVoice(voice.voice?.voiceId)||a.music||a.musicTrack||!["9:16","16:9"].includes(plan.campaign.format))throw Error("إعلان الصور يحتاج راويًا قاهريًا واحدًا بدون شخصيات في المشهد.");
  if(a.shots.length!==plan.scenes.length||a.shots.some((s,i)=>s.sceneIndex!==i||s.artwork?.mode!=="full"||!s.artwork.layout||!s.artwork.entrance||s.placements.length||s.props?.length||s.effect||s.screenTexts?.length||s.dialogue.length!==1||s.dialogue[0].speakerId!=="narrator"||s.dialogue[0].start!==0||s.dialogue[0].text.length>90||s.dialogue[0].pronunciation.length>90||s.dialogue[0].mouthCues?.length)){
    throw Error("كل بطاقة تحتاج صورة وتعليقًا بصوت الراوي يبدأ مع اللقطة، بدون شخصيات أو مؤثرات.");
  }
  if(plan.campaign.totalDurationSeconds!==plan.scenes.reduce((sum,s)=>sum+s.seconds,0))throw Error("مدة الإعلان لا تطابق مجموع مدد البطاقات.");
}

// Existing normalized WebP size/header gate runs first. Fully decode each still
// in bounded order so malformed compressed images cannot become render jobs.
export async function verifyPictureFiles(plan){
 if(!plan.animation?.pictureAd)return true;
 try{
  for(const {artwork} of plan.animation.shots){
   const source=sharp(Buffer.from(artwork.image,"base64"),{limitInputPixels:2073600,failOn:"warning",pages:1});
   const info=await source.metadata();
   if(info.format!=="webp"||(info.pages??1)!==1)return false;
   await source.resize(1,1,{fastShrinkOnLoad:false}).raw().toBuffer();
  }
  return true;
 }catch{return false;}
}
