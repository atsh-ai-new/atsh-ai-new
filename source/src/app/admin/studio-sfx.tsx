"use client";
import {useEffect,useState} from "react";
import type {Animation,AudioSnapshot,Shot} from "./cartoon-plan";
import {libraryRequest,type AssetEntry} from "./studio-assets";
import clipBytes from "./studio-sfx-audio.json";

const clips=[
 {key:"horse",id:"3c323d31-f488-5a89-93e4-aff52df1d093",kind:"hero",category:"animal",asset:"حصان عربي",label:"صهيل حصان"},
 {key:"donkey",id:"d8aceec5-8a32-502d-a842-d23a3d3258c4",kind:"hero",category:"animal",asset:"حمار مصري",label:"نهيق حمار"},
 {key:"cow",id:"7f956706-c483-5815-967d-e673473ab2bf",kind:"hero",category:"animal",asset:"بقرة بلدي",label:"خوار بقرة"},
 {key:"parrot",id:"f7cf0f40-f8ed-5a4a-a380-e3db7e1d7374",kind:"hero",category:"animal",asset:"بغبغان أخضر",label:"نداء ببغاء أخضر"},
 {key:"motorcycle",id:"28294a90-a9af-5738-b38f-b6be0d02b1dd",kind:"prop",category:"vehicle",asset:"موتوسيكل توصيل",label:"تشغيل موتوسيكل"},
 {key:"boat",id:"cdcb01f3-365e-5232-82f8-7cc91553352e",kind:"prop",category:"vehicle",asset:"مركب نيلي بموتور",label:"موتور مركب نهري"},
] as const;
type Clip=(typeof clips)[number];
const src=(clip:Clip)=>"/studio-library/sfx/"+clip.key+".mp3";

export function effectsForShot(entries:AssetEntry[],cast:Animation["cast"],shot:Shot){
 if(shot.artwork?.mode==="full")return [];
 const heroes=new Set(shot.placements.map(p=>cast.find(c=>c.id===p.characterId)?.artwork?.id).filter(Boolean));
 const props=new Set(shot.props?.map(p=>p.id)||[]);
 return clips.filter(c=>entries.some(a=>!a.archived&&a.kind===c.kind&&a.category===c.category&&a.name===c.asset&&(c.kind==="hero"?heroes:props).has(a.id)));
}

const snapshot=(clip:Clip):AudioSnapshot=>({id:clip.id,revision:1,audio:clipBytes[clip.key]});
export function defaultAssetEffect(asset:Pick<AssetEntry,"name"|"kind"|"category">){
 const clip=clips.find(c=>c.asset===asset.name&&c.kind===asset.kind&&c.category===asset.category);
 return clip?snapshot(clip):undefined;
}
export default function StudioSfx({cast,shot,disabled,onPick}:{cast:Animation["cast"];shot:Shot;disabled:boolean;onPick:(v:AudioSnapshot)=>void}){
 const [entries,setEntries]=useState<AssetEntry[]>([]);
 const targets=shot.artwork?.mode==="full"?"":[...shot.placements.map(p=>cast.find(c=>c.id===p.characterId)?.artwork?.id),...(shot.props||[]).map(p=>p.id)].filter(Boolean).sort().join(",");
 const available=effectsForShot(entries,cast,shot);
 const [choice,setChoice]=useState<Clip["key"]|"">("");
 const selected=available.find(c=>c.key===choice)||available.find(c=>c.id===shot.effect?.id)||available[0];
 useEffect(()=>{
  if(!targets)return;
  let live=true;
  void libraryRequest<{assets:AssetEntry[]}>().then(r=>{if(live)setEntries(r.assets)}).catch(()=>{});
  return()=>{live=false};
 },[targets]);
 if(!selected)return null;
 const same=shot.effect?.id===selected.id,automatic=same&&Boolean(shot.effect?.autoSource);
 return <div className="admin-field">
  <label>صوت مناسب للعناصر الظاهرة في المشهد
   <select disabled={disabled} value={selected.key} onChange={e=>setChoice(e.target.value as Clip["key"])}>
    {available.map(c=><option key={c.key} value={c.key}>{c.label}</option>)}
   </select>
  </label>
  <audio key={selected.key} controls preload="none" src={src(selected)} aria-label={"معاينة "+selected.label}/>
  <button type="button" disabled={disabled||same&&!automatic} onClick={()=>onPick(snapshot(selected))}>
    {automatic?"ثبّت المؤثر يدويًا":same?"المؤثر مضاف":shot.effect?"استبدل المؤثر بالصوت ده":"أضف الصوت للمشهد"}
  </button>
  <small>صوت المشهد والموسيقى بينخفضوا تلقائيًا وقت الكلام في الفيديو النهائي.</small>
 </div>;
}
