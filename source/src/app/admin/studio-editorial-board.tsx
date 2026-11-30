"use client";
import {cameraAngles,cameraDistances,editorialClock,editorialRows,editorialShotLimit,editorialDurationLimit,type CartoonPlan} from "./cartoon-plan";

const shotTypes={dialogue:"حوار",reaction:"رد فعل من غير حوار",insert:"لقطة تفصيلية من غير حوار"} as const;

export default function StudioEditorialBoard({plan,active,disabled,onSelect,onMove,onInsert,onAdd,onInsertCinema}:{plan:CartoonPlan;active:number;disabled:boolean;onSelect:(index:number)=>void;onMove:(index:number,direction:-1|1)=>void;onInsert:()=>void;onAdd:()=>void;onInsertCinema?:()=>void}){
 const rows=editorialRows(plan);
 const canAdd=rows.length<editorialShotLimit&&(rows.at(-1)?.end||0)+3<=editorialDurationLimit;
 return <section className="cartoon-placement" aria-label="لوحة ترتيب اللقطات">
  <h4>لوحة ترتيب اللقطات</h4>
  <p>راجع ترتيب القصة وتوقيتها قبل الإنتاج. الأوقات المعروضة للخطة؛ مدة الجمل الدقيقة بتبان بعد توليد الصوت.</p>
  <ol className="cartoon-grid" style={{paddingInlineStart:24}}>
  {rows.map(row=>{
   const shot=plan.animation.shots[row.index];const image=shot.artwork?.image;
   return <li key={row.index} className="cartoon-placement">
   {image&&<img loading="lazy" alt="مرجع بصري للخلفية" src={"data:image/webp;base64,"+image} style={{height:88,maxWidth:"100%",objectFit:"contain"}}/>}
   <button type="button" className="button button-outline" aria-pressed={active===row.index} aria-label={"تحرير اللقطة "+(row.index+1)} onClick={()=>onSelect(row.index)} disabled={disabled}>اللقطة {row.index+1}</button>
   <div><bdi dir="ltr">{editorialClock(row.start)} – {editorialClock(row.end)}</bdi> · {shot.cinemaKit?"لقطة Blender ثلاثية الأبعاد":shotTypes[row.mode]}</div>
   <div>{cameraDistances[row.camera.distance]} · {cameraAngles[row.camera.angle]}</div>
   {row.cast.length>0&&<div>الشخصيات: {row.cast.join("، ")}</div>}
   {row.intent&&<div style={{overflowWrap:"anywhere"}}>{row.intent}</div>}
   {row.dialogue.length>0&&<ul>{row.dialogue.map((line,i)=><li key={i}><bdi dir="ltr">{editorialClock(line.start)}</bdi> {line.speaker}: {line.text||"جملة لسه من غير نص"}</li>)}</ul>}
   <div className="cartoon-actions">
    <button type="button" aria-label={"قدّم اللقطة "+(row.index+1)} disabled={disabled||row.index===0} onClick={()=>onMove(row.index,-1)}>قدّم</button>
    <button type="button" aria-label={"أخّر اللقطة "+(row.index+1)} disabled={disabled||row.index===rows.length-1} onClick={()=>onMove(row.index,1)}>أخّر</button>
   </div>
  </li>})}
  </ol>
  <div className="cartoon-actions">
   <button type="button" className="button button-outline" disabled={disabled||!canAdd} onClick={onAdd}>+ مشهد بحوار</button>
   <button type="button" className="button button-outline" disabled={disabled||!canAdd} onClick={onInsert}>+ لقطة تفصيلية بعد اللقطة المختارة</button>
   {onInsertCinema&&<button type="button" className="button button-outline" disabled={disabled||!canAdd} onClick={onInsertCinema}>+ لقطة Blender فاضية</button>}
   {!canAdd&&<small>الحد 6 لقطات ومجموع 32 ثانية.</small>}
  </div>
 </section>;
}
