"use client";

import {useEffect,useState,type RefObject} from "react";
import {mouthWindow,waveformBins} from "./studio-dialogue-timing";

type Cue={shape:"closed"|"round"|"spread";startMs:number;endMs:number};

export default function StudioDialogueWaveform({file,player,limit,cues,onInsert,disabled}:{
 file:Blob;player:RefObject<HTMLAudioElement|null>;limit:number;cues:Cue[];onInsert:(cue:Cue)=>void;disabled?:boolean;
}){
 const [bars,setBars]=useState<number[]>([]);
 const [at,setAt]=useState(0);
 const [duration,setDuration]=useState(0);
 const [shape,setShape]=useState<Cue["shape"]>("closed");
 useEffect(()=>{
  let fresh=true;
  setBars([]);setAt(0);setDuration(0);
  const audio=player.current;
  const sync=()=>{if(audio){setAt(audio.currentTime);if(Number.isFinite(audio.duration))setDuration(audio.duration);}};
  audio?.addEventListener("timeupdate",sync);
  audio?.addEventListener("loadedmetadata",sync);
  sync();
  if(typeof OfflineAudioContext!=="undefined"&&file.size<=4*1024*1024)void (async()=>{
   try{
    const data=await new OfflineAudioContext(1,1,8000).decodeAudioData(await file.arrayBuffer());
    if(fresh&&data.duration<=20)setBars(waveformBins(data.getChannelData(0)));
   }catch{/* Manual time ranges and the standard audio player still work. */}
  })();
  return()=>{fresh=false;audio?.removeEventListener("timeupdate",sync);audio?.removeEventListener("loadedmetadata",sync);};
 },[file,player]);
 const end=Math.min(limit,Math.floor(duration*1000)),window=mouthWindow(at,end,cues);
 return <div className="cartoon-wide" aria-label="خط توقيت أشكال الفم">
  {bars.length>0&&<svg aria-hidden="true" viewBox="0 0 144 32" style={{display:"block",width:"100%",height:40,color:"var(--navy, #15335c)",background:"#e9f0f7",borderRadius:8}} preserveAspectRatio="none">
   {bars.map((v,i)=><line key={i} x1={i*2+1} x2={i*2+1} y1={16-14*v} y2={16+14*v} stroke="currentColor" strokeWidth={1}/>)}
   {duration>0&&<line x1={144*at/duration} x2={144*at/duration} y1={0} y2={32} stroke="#9d3120" strokeWidth={1}/>}
  </svg>}
  <label className="admin-field">موضع التشغيل في الجملة · <bdi>{at.toFixed(2)} ث</bdi>
   <input type="range" aria-label="موضع التشغيل في الجملة" dir="ltr" min={0} max={duration||1} step={.04} disabled={!duration||disabled} value={at}
    onChange={event=>{const next=Number(event.target.value);if(player.current){player.current.pause();player.current.currentTime=next;}setAt(next);}}/>
  </label>
  <label className="admin-field">شكل الفم عند الموضع<select disabled={disabled} value={shape} onChange={e=>setShape(e.target.value as Cue["shape"])}>
    <option value="closed">قفلة</option><option value="round">تدوير</option><option value="spread">فرد</option>
  </select></label>
  <button type="button" className="button button-outline" disabled={!window||disabled} onClick={()=>{if(window)onInsert({...window,shape});}}>حدد شكل الفم هنا</button>
  <small>العلامة اختيارية؛ الإخراج يستخدم توقيت الجملة. العلامات الموجودة مش بتتمسح، والصوت مش بيتغيّر.</small>
 </div>;
}
