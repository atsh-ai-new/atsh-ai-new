"use client";

import {useRef,useState,type RefObject} from "react";
import {analyzePacing,maxPacingBytes,maxPacingSeconds,pacingTime,type PacingAnalysis} from "./studio-pacing-analysis";

type ReviewState={status:"idle"|"working"|"unsupported"}|{status:"ready";analysis:PacingAnalysis};

export default function StudioPacingReview({file,player,hasBackingTrack}:{file:Blob;player:RefObject<HTMLVideoElement|null>;hasBackingTrack:boolean}){
 const [state,setState]=useState<ReviewState>({status:"idle"});
 const started=useRef(false);
 const [waitingForVideo,setWaitingForVideo]=useState(false);

 async function review(){
  if(started.current)return;
  const seconds=player.current?.duration;
  if(typeof OfflineAudioContext==="undefined"||file.size>maxPacingBytes||(seconds??0)>maxPacingSeconds){
   setState({status:"unsupported"});return;
  }
  if(!seconds||!Number.isFinite(seconds)){setWaitingForVideo(true);return;}
  started.current=true;
  setWaitingForVideo(false);
  setState({status:"working"});
  try{
   // Decode the already downloaded preview without a second fetch, external
   // upload, or audio playback. Analysis samples are downsampled, not the video.
   const context=new OfflineAudioContext(1,1,8000);
   const audio=await context.decodeAudioData(await file.arrayBuffer());
   const channels=Array.from({length:audio.numberOfChannels},(_,i)=>audio.getChannelData(i));
   if(!audio.length||audio.duration>maxPacingSeconds)throw Error();
   setState({status:"ready",analysis:analyzePacing(channels,audio.sampleRate)});
  }catch{
   setState({status:"unsupported"});
  }
 }

 function seek(seconds:number){
  const video=player.current;
  if(!video||!Number.isFinite(video.duration))return;
  video.currentTime=Math.min(seconds,video.duration);
 }

 return <section className="cartoon-panel" aria-label="مراجعة إيقاع المعاينة">
  <h4>مراجعة إيقاع المعاينة</h4>
  <p>نحدد الفترات الهادية في الصوت النهائي عشان تراجعها. التحليل هنا في المتصفح، ومش بيقصّ أو بيعدّل الفيديو.</p>
  {hasBackingTrack&&<p><small>الموسيقى أو المؤثرات ممكن تغطي الوقفات بين الجُمل؛ التحليل مش بيفصل الكلام عن الخلفية.</small></p>}
  {state.status==="idle"&&<button type="button" className="button button-outline" onClick={()=>void review()}>افحص الوقفات الطويلة</button>}
  {state.status==="idle"&&waitingForVideo&&<p role="status">استنى المعاينة تتحمل في المشغّل واضغط فحص تاني.</p>}
  {state.status==="working"&&<p role="status">جارٍ فحص الصوت...</p>}
  {state.status==="unsupported"&&<p role="status">تعذر قراءة صوت المعاينة هنا. تقدر تراجع الإيقاع يدويًا في مشغّل الفيديو.</p>}
  {state.status==="ready"&&(!state.analysis.audible?<p role="status">مفيش صوت واضح اتقاس في المعاينة. راجع المزيج يدويًا.</p>:!state.analysis.gaps.length?
   <p role="status">مفيش فترة هادية طويلة اتقاست في الصوت النهائي؛ راجع الإيقاع بالسمع قبل الاعتماد.</p>:<>
    <p role="status">لقينا {state.analysis.gaps.length} وقفة هادية طويلة. راجع لو اللقطة ممكن تقصر، أو لو الوقفة مقصودة سيبها.</p>
    <ul>{state.analysis.gaps.map(gap=><li key={gap.start}>
     <button type="button" className="button button-outline" onClick={()=>seek(gap.start)} aria-label={"راجع الوقفة عند "+pacingTime(gap.start)}>
      <bdi dir="ltr">{pacingTime(gap.start)} – {pacingTime(gap.end)}</bdi> · {(gap.end-gap.start).toFixed(1)} ثانية
     </button></li>)}</ul>
   </>)}
 </section>;
}
