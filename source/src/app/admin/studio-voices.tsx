"use client";
import {useEffect,useRef,useState} from "react";
import {voiceStatus,voiceStatusText,type VoiceAvailability} from "./studio-voice-status";
import type {Voice,VoiceId} from "./cartoon-plan";
export const voiceNames:Record<VoiceId,string>={"local-msa":"الصوت المحلي الفصيح","egyptian-male":"مصري قاهري — رجل","egyptian-female":"مصري قاهري — سيدة","egyptian-male-2":"مصري قاهري — الرجل الثاني","egyptian-female-2":"مصري قاهري — السيدة الثانية","egyptian-child-male":"مصري قاهري — طفل صغير","egyptian-child-female":"مصري قاهري — طفلة صغيرة","egyptian-teen-male":"مصري قاهري — ولد مراهق","egyptian-teen-female":"مصري قاهري — بنت مراهقة","alexandrian-male":"إسكندراني — رجل","alexandrian-female":"إسكندراني — سيدة","alexandrian-child-male":"إسكندراني — طفل صغير","alexandrian-child-female":"إسكندراني — طفلة صغيرة","alexandrian-teen-male":"إسكندراني — ولد مراهق","alexandrian-teen-female":"إسكندراني — بنت مراهقة","saidi-male":"صعيدي — رجل","saidi-female":"صعيدي — سيدة","saidi-child-male":"صعيدي — طفل صغير","saidi-child-female":"صعيدي — طفلة صغيرة","saidi-teen-male":"صعيدي — ولد مراهق","saidi-teen-female":"صعيدي — بنت مراهقة","saudi-male":"سعودي — رجل","saudi-female":"سعودي — سيدة","gulf-male":"خليجي — رجل","gulf-female":"خليجي — سيدة"};
const groups=[{label:"مصري قاهري",ids:["egyptian-male","egyptian-male-2","egyptian-female","egyptian-female-2","egyptian-child-male","egyptian-child-female","egyptian-teen-male","egyptian-teen-female"]},{label:"إسكندراني",ids:["alexandrian-male","alexandrian-female","alexandrian-child-male","alexandrian-child-female","alexandrian-teen-male","alexandrian-teen-female"]},{label:"صعيدي",ids:["saidi-male","saidi-female","saidi-child-male","saidi-child-female","saidi-teen-male","saidi-teen-female"]},{label:"أصوات أخرى",ids:["local-msa","saudi-male","saudi-female","gulf-male","gulf-female"]}] as const;
const phrases:Record<string,string>={egyptian:"إزيك، عامل إيه؟ يلا نبدأ مع بعض.",alexandrian:"إزيك، الجو حلو النهارده، يلا نتمشى ع البحر.",saidi:"كيف حالك؟ إحنا معاك، وهنخلص الشغل سوا.",local:"أهلًا بكم، لنبدأ معًا.",saudi:"هلا والله، وش رايك نبدأ اليوم؟",gulf:"هلا ومرحبا، نحن وياك من البداية."};
export default function VoiceIdentity({voice,onChange,roster,onRefresh}:{voice:Omit<Voice,"engine">;onChange:(v:VoiceId)=>void;roster?:VoiceAvailability[]|null;onRefresh?:()=>void}){
 const [ownRoster,setOwnRoster]=useState<VoiceAvailability[]|null>(null),[retry,setRetry]=useState(0),[sample,setSample]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const catalogue=roster===undefined?ownRoster:roster;
 const available=(catalogue||[]).filter(v=>voiceStatus(catalogue,v.id)==="available").map(v=>v.id);
 const provisional=(catalogue||[]).filter(v=>v.provisional).map(v=>v.id);
 const selected=voice.voiceId||"local-msa";
 const [previewText,setPreviewText]=useState(phrases[selected.split("-")[0]]),[pronunciation,setPronunciation]=useState("");
 const request=useRef<AbortController|null>(null);
 const managed=roster!==undefined;
 useEffect(()=>{if(managed)return;const ctl=new AbortController();fetch("/api/admin/content-studio/voices",{credentials:"include",cache:"no-store",signal:ctl.signal})
  .then(r=>{if(!r.ok)throw Error("تعذر تحميل الأصوات");return r.json()})
  .then(r=>{if(!ctl.signal.aborted)setOwnRoster(Array.isArray(r.voices)?r.voices:null);})
  .catch(()=>{if(!ctl.signal.aborted)setOwnRoster(null);});return()=>ctl.abort();},[managed,retry]);
 useEffect(()=>()=>{if(sample)URL.revokeObjectURL(sample)},[sample]);
 useEffect(()=>{request.current?.abort();setBusy(false);setSample("");setError("");setPreviewText(phrases[selected.split("-")[0]]);setPronunciation("");return()=>request.current?.abort()},[selected]);
 return <div className="admin-field">
 <label>الصوت الثابت للشخصية<select value={selected} onChange={e=>onChange(e.target.value as VoiceId)}>{groups.map(g=><optgroup key={g.label} label={g.label}>{g.ids.map(id=><option key={id} value={id}>{voiceNames[id]}{" · "+(available.includes(id)&&provisional.includes(id)?"تجريبي مؤقت":voiceStatusText[voiceStatus(catalogue,id)])}</option>)}</optgroup>)}</select></label>
 <button type="button" disabled={busy} onClick={()=>onRefresh?onRefresh():setRetry(n=>n+1)}>تحقق من الأصوات مرة تانية</button>
 {provisional.includes(selected)&&<small>صوت اصطناعي مؤقت؛ اللكنة لم تُعتمد كصوت أصلي.</small>}<small>مكتبة مصر: {available.filter(id=>groups.slice(0,3).some(g=>(g.ids as readonly string[]).includes(id))).length} صوتًا متاحًا. لا يوجد استبدال تلقائي للهجة أو العمر أو الجنس.</small>
 <label>نص تجربة الصوت<input maxLength={90} value={previewText} onChange={e=>{setPreviewText(e.target.value);setPronunciation("");setSample("")}} disabled={busy}/></label>
 <label>ضبط النطق (اختياري)<input maxLength={90} placeholder="اكتب الجملة زي ما تحب تتنطق؛ النص الظاهر مش هيتغير" value={pronunciation} onChange={e=>{setPronunciation(e.target.value);setSample("")}} disabled={busy}/></label><small>استخدم نطقًا مصريًا مكتوبًا للكلمات الصعبة، دون تغيير النص الأصلي.</small>
 <button type="button" disabled={busy||!available.includes(selected)||!previewText.trim()} onClick={async()=>{const ctl=new AbortController();request.current?.abort();request.current=ctl;setBusy(true);setError("");setSample("");try{const r=await fetch("/api/admin/content-studio/voice-preview",{method:"POST",credentials:"include",signal:ctl.signal,headers:{"Content-Type":"application/json"},body:JSON.stringify({...voice,voiceId:selected,text:previewText,pronunciation:pronunciation.trim()})});if(!r.ok)throw Error("تعذر تشغيل عينة الصوت.");const blob=await r.blob();if(!ctl.signal.aborted)setSample(URL.createObjectURL(blob))}catch(e){if(!ctl.signal.aborted)setError(String(e))}finally{if(!ctl.signal.aborted)setBusy(false)}}}>{busy?"جارٍ توليد العينة…":"استمع إلى الصوت"}</button>
 {error&&<small role="alert">{error}</small>}{sample&&<audio controls src={sample}/>}
 </div>
}
