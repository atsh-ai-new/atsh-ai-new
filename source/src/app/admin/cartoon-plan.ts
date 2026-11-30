export type ArtPose="stand"|"walk-a"|"walk-b"|"talk-open"|"sit"|"enter"|"exit"|"eat"|"wave"|"point"|"explain"|"think"|"tablet"|"closed"|"open";
export type ArtImage={pose:ArtPose;image:string};
export type RigPart="torso"|"head"|"left-arm"|"right-arm"|"left-leg"|"right-leg"|"mouth-open"|"eyes-closed";
export type RigLayer={part:RigPart;image:string;pivotX:number;pivotY:number};
export type Outfit={id:string;name:string;images:ArtImage[];rig?:RigLayer[]};
export const walkPhases=["contactA","passA","contactB","passB"] as const;
export const walkDirections={right:"يمين الشاشة",left:"شمال الشاشة",front:"ناحية الكاميرا",back:"بعيد عن الكاميرا"} as const;
export type WalkDirection=keyof typeof walkDirections;
type WalkCycles=Partial<Record<WalkDirection,Partial<Record<typeof walkPhases[number],string>>>>;
export function completeWalk(cycle:WalkCycles[WalkDirection]){return new Set(walkPhases.map(key=>cycle?.[key]).filter(Boolean)).size===4;}
export type ArtSnapshot={id:string;revision:number;images:ArtImage[];rig?:RigLayer[];outfits?:Outfit[];walkCycles?:WalkCycles;walkAvailable?:WalkDirection[]};
export function walkOptions(art?:ArtSnapshot){
 return (Object.keys(walkDirections) as WalkDirection[]).filter(k=>art?.walkAvailable?.includes(k)||completeWalk(art?.walkCycles?.[k]));
}
export function libraryArtSnapshot(art:Omit<ArtSnapshot,"walkAvailable">):ArtSnapshot{
 const {walkCycles,...still}=art;
 return {...still,walkAvailable:walkOptions({...still,walkCycles})};
}
export function setSceneWalk(plan:CartoonPlan,sceneIndex:number,characterId:string,art:ArtSnapshot,direction?:WalkDirection,frames?:WalkCycles[WalkDirection]):CartoonPlan{
 const shot=plan.animation.shots[sceneIndex], actor=plan.animation.cast.find(c=>c.id===characterId);
 const position=shot?.placements.find(p=>p.characterId===characterId);
 if(!position||!actor?.artwork||art.id!==actor.artwork.id||art.revision!==actor.artwork.revision)return plan;
 if(direction&&(!completeWalk(frames)||position.outfitId||shot.artwork?.mode==="full"||shot.dialogue.some(l=>l.speakerId===characterId)))return plan;
 const cast=direction&&!completeWalk(actor.artwork.walkCycles?.[direction])?plan.animation.cast.map(c=>c===actor?
  {...c,artwork:{...actor.artwork!,walkCycles:{...actor.artwork!.walkCycles,[direction]:frames}}}:c):plan.animation.cast;
 const shots=plan.animation.shots.map(s=>s===shot?{...s,placements:s.placements.map(p=>p===position?
  {...p,action:direction?"walk" as const:"stand" as const,gesture:"idle" as const,walkDirection:direction}:p)}:s);
 return {...plan,animation:{...plan.animation,cast,shots}};
}
export type StudioFormat="9:16"|"16:9";
export type SceneArtwork={id:string;revision:number;image:string;mode:"background"|"full";framing?:"fit"|"fill";layout?:"fit"|"cover"|"circle";entrance?:"none"|"fade"|"slide"};
export type PropArtwork={id:string;revision:number;image:string;x:number;y:number;size:number;foreground:boolean;stateImage?:string;motion?:"static"|"open"|"close"|"drive";motionStart?:number};
export type ScreenText={text:string;start:number;end:number;position:"top"|"middle"|"bottom"};
export type ArtAction="stand"|"walk"|"sit"|"stairs-up"|"stairs-down"|"enter"|"exit"|"eat"|"think"|"tablet";
export type VoiceId="local-msa"|"egyptian-male"|"egyptian-male-2"|"egyptian-female"|"egyptian-female-2"|"egyptian-child-male"|"egyptian-child-female"|"egyptian-teen-male"|"egyptian-teen-female"|"alexandrian-male"|"alexandrian-female"|"alexandrian-child-male"|"alexandrian-child-female"|"alexandrian-teen-male"|"alexandrian-teen-female"|"saidi-male"|"saidi-female"|"saidi-child-male"|"saidi-child-female"|"saidi-teen-male"|"saidi-teen-female"|"saudi-male"|"saudi-female"|"gulf-male"|"gulf-female";
export const studioCairoVoiceIds=["egyptian-male","egyptian-male-2","egyptian-female","egyptian-female-2","egyptian-child-male","egyptian-child-female"] as const;
export type StudioCairoVoiceId=(typeof studioCairoVoiceIds)[number];
export const isStudioCairoVoice=(id:unknown):id is StudioCairoVoiceId=>typeof id==="string"&&(studioCairoVoiceIds as readonly string[]).includes(id);
export const defaultStudioCairoVoice=(i:number):StudioCairoVoiceId=>(["egyptian-female","egyptian-male","egyptian-female-2","egyptian-male-2"] as const)[i%4];
export type Voice = {voiceId?:VoiceId;engine:"tiny-ar-msa";pitch:number;speed:number;intonation:number};
export type Character={id:string;name:string;skin:string;shirt:string;hairColor:string;hair:"short"|"long"|"bald";glasses:boolean;beard:boolean;voice:Voice;artwork?:ArtSnapshot;nativeModel?:"adam-v3"|"karim-v3"|"hanaa-v1"|"sherin-v1"|"omar-v1"|"salma-v1"};
export type Placement={characterId:string;position:"left"|"center-left"|"center"|"center-right"|"right";expression:"neutral"|"happy"|"curious"|"serious";gesture:"idle"|"wave"|"point"|"explain";outfitId?:string;walkDirection?:WalkDirection;pose:"stand"|"sit"|"walk";action?:ArtAction};
export const performanceNames={
 natural:"طبيعي",sales:"بيع مباشر",friendly_marketing:"تسويق ودي",promotion:"إعلان عرض",luxury:"إعلان فاخر",
 light_comedy:"فكاهة خفيفة",deadpan:"سخرية جافة",energetic:"حماس",warm:"دفا",sad:"حزن",controlled_anger:"غضب متحكّم فيه",
 storytelling:"حكي قصصي",documentary:"وثائقي",news:"تقديم إخباري",educational:"شرح تعليمي",
 horror:"رعب هادي",action:"أكشن",suspense:"تشويق",
} as const;
export type VoicePerformance=keyof typeof performanceNames;
export type PerformancePolicy={mode:"none"}|{mode:"line"}|{mode:"global";performance:VoicePerformance};
export function effectivePerformance(policy:PerformancePolicy|undefined,line:VoicePerformance|undefined):VoicePerformance{
 return (policy?.mode==="none"?undefined:policy?.mode==="global"?policy.performance:line)||"natural";
}
export function performancePolicyFor(a:Animation):PerformancePolicy{
 return a.performancePolicy||(a.shots.some(s=>s.dialogue.some(l=>l.performance&&l.performance!=="natural"))?{mode:"line"}:{mode:"none"});
}

export const mouthShapes={closed:"قفلة الشفايف (ب / م)",round:"فم مدوّر (و / ضمة)",spread:"فم مفرود (ي / كسرة)"} as const;
export type MouthCue={startMs:number;endMs:number;shape:keyof typeof mouthShapes};
export type Dialogue={mouthCues?:MouthCue[];id:string;speakerId:string;text:string;pronunciation:string;performance?:VoicePerformance;start:number};
export type AudioSnapshot={id:string;revision:number;audio:string};
export type AssetEffectSource={kind:"hero";characterId:string;assetId:string}|{kind:"prop";assetId:string};
export type SceneEffect=AudioSnapshot&{autoSource?:AssetEffectSource};
export const cinemaKitIds=["plinth-round","plinth-rect","screen-phone","screen-desktop","screen-laptop","table","shelves","cabinet","plant","box"] as const;
export const cinemaKitSlots=["left","center","right"] as const;
export type CinemaKitId=(typeof cinemaKitIds)[number];
export type CinemaKitSlot=(typeof cinemaKitSlots)[number];
export const cinemaKitScreenIds=["screen-phone","screen-desktop","screen-laptop"] as const;
export const isCinemaKitScreen=(id:unknown)=>typeof id==="string"&&(cinemaKitScreenIds as readonly string[]).includes(id);
export type CinemaKit={stage:"sweep";lighting:"neutral"|"contrast";world:"soft-white"|"studio-reflections";items:{id:CinemaKitId;slot:CinemaKitSlot}[];screen?:{slot:CinemaKitSlot;image:string}};
export function isCinemaKit(v:unknown):v is CinemaKit {
 if(!v||typeof v!=="object")return false;
 const k=v as CinemaKit;
 return k.stage==="sweep"&&["neutral","contrast"].includes(k.lighting)&&["soft-white","studio-reflections"].includes(k.world)&&
  Array.isArray(k.items)&&k.items.length>=1&&k.items.length<=3&&k.items.every(x=>x&&cinemaKitIds.includes(x.id)&&cinemaKitSlots.includes(x.slot))&&
  new Set(k.items.map(x=>x.id)).size===k.items.length&&new Set(k.items.map(x=>x.slot)).size===k.items.length&&
  (k.screen===undefined||Boolean(k.screen&&k.items.some(x=>x.slot===k.screen!.slot&&isCinemaKitScreen(x.id))&&typeof k.screen.image==="string"&&k.screen.image.length>=40&&k.screen.image.length<=245760&&k.screen.image.startsWith("UklG")&&/^[A-Za-z0-9+/]+={0,2}$/.test(k.screen.image)));
}
export const cinemaKitConflicts=(s:Shot)=>Boolean(s.artwork||s.props?.length||s.placements.length||s.dialogue.length);
export type Shot={sceneIndex:number;background:"studio"|"office"|"technology";placements:Placement[];dialogue:Dialogue[];artwork?:SceneArtwork;props?:PropArtwork[];screenTexts?:ScreenText[];effect?:SceneEffect;cinemaKit?:CinemaKit};
export const cameraDistances={wide:"بعيدة · المكان والجسم بالكامل",medium:"متوسطة · من الخصر لفوق",close:"قريبة · تركيز على أول متكلم أو بطل في الكادر"} as const;
export const cameraAngles={front:"أمام",left:"إطار من الشمال",right:"إطار من اليمين",high:"إطار من أعلى",low:"إطار من أسفل"} as const;
export type CameraDistance=keyof typeof cameraDistances;
export type CameraAngle=keyof typeof cameraAngles;
export function sceneCamera(camera:string):{distance:CameraDistance;angle:CameraAngle}{
 const [d,a]=camera.split(":");
 return {distance:Object.hasOwn(cameraDistances,d)?d as CameraDistance:"wide",angle:Object.hasOwn(cameraAngles,a)?a as CameraAngle:"front"};
}
export function sceneCameraValue(distance:CameraDistance,angle:CameraAngle):string{
 return angle==="front"?distance:`${distance}:${angle}`;
}
export type Scene={seconds:number;visual:string;characters:string;lighting:string;script:string;caption:string;motion:"zoom-in"|"zoom-out"|"static";camera:string;props:string;sound:string};
export type Animation={version:1;mode:"cartoon";pictureAd?:true;renderer?:"layers-v1";performancePolicy?:PerformancePolicy;cast:Character[];shots:Shot[];subtitles:boolean;music:boolean;musicTrack?:AudioSnapshot;musicVolume:number;speechVolume:number;mouthIntensity:number};
export type CartoonPlan={version:1;approved:false;title:string;campaign:{objective:string;audience:string;keyMessage:string;tone:string;format:string;totalDurationSeconds:number};brand:{palette:string;logoPlacement:string;logoRules:string};concept:string;voiceover:string;musicAndSound:string;cta:string;scenes:Scene[];postProduction:string;openQuestions:string[];productionChecklist:string[];animation:Animation};
export type Brief={product:string;audience:string;benefit:string;cta:string;style:"story"|"problem"|"intro";background:Shot["background"];seconds:number;castCount:number};
export const newId=(prefix:string)=>prefix+"-"+Math.random().toString(36).slice(2,11);
export const slot=(count:number,index:number):Placement["position"]=>(count===1?["center"]:count===2?["left","right"]:count===3?["left","center","right"]:["left","center-left","center-right","right"])[index] as Placement["position"];
export function newCharacter(index:number):Character{
 const names=["نور","آدم","سلمى","عمر"];
 return {id:newId("c"),name:names[index]||"شخصية "+(index+1),skin:["#D89B71","#B77B52","#E9B38F","#BC8A65"][index%4],shirt:["#395F9D","#198C87","#B45A80","#A67A36"][index%4],hairColor:"#28202B",hair:index===2?"long":"short",glasses:false,beard:index===3,voice:{engine:"tiny-ar-msa",voiceId:defaultStudioCairoVoice(index),pitch:0,speed:1,intonation:1}};
}
const localCopy={
 story:[["البداية","لحظة اختيار جديدة","هل نبدأ خطوة جديدة؟"],["التحدي","المشكلة في طريقنا","نحتاج حلًا أسهل."],["الحل","حل عملي وواضح","وجدنا الطريقة الأنسب."],["النهاية","الخطوة التالية","لنبدأ اليوم."]],
 problem:[["المشكلة","تحدي يومي","هذا يأخذ وقتًا طويلًا."],["الفرصة","طريقة مختلفة","هناك طريقة أسهل."],["الحل","اعرض القيمة","هكذا تصبح الأمور أبسط."],["الدعوة","ابدأ الخطوة","جرب الحل اليوم."]],
 intro:[["التعريف","مرحبًا بك","أهلًا بكم معنا."],["القيمة","ما نقدمه","معًا نحو تجربة أفضل."],["التميز","الفكرة الأساسية","لنصنع الفرق معًا."],["الدعوة","تواصل معنا","ابدأ الآن."]]
} as const;
const spoken=(s:string,fallback:string)=>s.trim()&&!/[A-Za-z]/.test(s)&&s.trim().split(/\s+/).length<=5?s.trim():fallback;
export function localPlan(b:Brief):CartoonPlan{
 const count=Math.max(1,Math.min(4,Math.ceil(b.seconds/8)));const duration=Math.max(3,Math.min(8,Math.floor(b.seconds/count)));
 const cast=Array.from({length:Math.max(1,Math.min(4,b.castCount))},(_,i)=>newCharacter(i));
 const steps=localCopy[b.style];const selected=count===1?[steps[3]]:count===2?[steps[0],steps[3]]:count===3?[steps[0],steps[2],steps[3]]:steps;
 const scenes:Scene[]=selected.map(([label,caption,dialogue],i)=>({seconds:duration+(i<b.seconds-duration*count?1:0),visual:"Original 2D animated advertisement, "+(b.background==="office"?"professional office":b.background==="technology"?"modern technology studio":"warm presentation studio")+", clear composition and warm lighting",characters:cast.map(c=>c.name).join("، "),lighting:"إضاءة ناعمة وواضحة",script:label+" — "+(i===count-1?b.cta:b.benefit||b.product),caption:(i===count-1?b.cta||caption:i===count-2?b.benefit||caption:caption).slice(0,42),motion:i===0?"zoom-in":"static",camera:"كادر رأسي",props:"ديكور الخلفية المحلية",sound:dialogue}));
 const shots:Shot[]=scenes.map((s,i)=>({sceneIndex:i,background:b.background,placements:cast.map((c,j)=>({characterId:c.id,position:slot(cast.length,j),expression:i===0?"curious":"happy",gesture:j===i%cast.length?"explain":"idle",pose:i===0&&cast.length===1?"walk":"stand"})),dialogue:[{id:newId("l"),speakerId:cast[i%cast.length].id,text:i===count-1?spoken(b.cta,selected[i][2]):i===count-2?spoken(b.benefit,selected[i][2]):selected[i][2],pronunciation:"",start:.3}]}));
 return {version:1,approved:false,title:b.product.trim().slice(0,180),campaign:{objective:"إعلان تعريفي أو ترويجي",audience:b.audience.slice(0,240),keyMessage:b.benefit.slice(0,240),tone:"واضح ودود",format:"9:16",totalDurationSeconds:scenes.reduce((n,s)=>n+s.seconds,0)},brand:{palette:"",logoPlacement:"",logoRules:""},concept:"إعلان كرتوني عن "+b.product+" — "+(b.benefit||"تقديم الخدمة بصورة مختصرة"),voiceover:"",musicAndSound:"حوار قاهري، والصوت الإضافي اختياري من مكتبة السينما",cta:b.cta.slice(0,28),scenes,postProduction:"مراجعة الحوار وتوقيت الجمل ثم التصدير الرأسي",openQuestions:[],productionChecklist:["تأكيد الفكرة","مراجعة الشخصيات والحوار","اعتماد الإنتاج"],animation:{version:1,mode:"cartoon",cast,shots,subtitles:true,music:false,musicVolume:.12,speechVolume:1,mouthIntensity:1}};
}
export const editorialShotLimit=6;
export const editorialDurationLimit=32;
export function validateCartoon(p:CartoonPlan):string[]{
 const err:string[]=[];const a=p.animation;const slots={"left":.18,"center-left":.38,"center":.5,"center-right":.62,"right":.82};
 const shotLimit=a.renderer==="layers-v1"?editorialShotLimit:4;
 if(p.scenes.length>shotLimit||p.scenes.length!==a.shots.length)err.push("راجع عدد اللقطات وترتيبها.");
 if(p.scenes.reduce((n,s)=>n+s.seconds,0)>editorialDurationLimit)err.push("مجموع مدد اللقطات ما يزيدش عن 32 ثانية.");
 if(p.title.trim().length<2)err.push("اكتب اسم الحملة.");
 if(a.cast.some(c=>!c.name.trim())||new Set(a.cast.map(c=>c.name.trim())).size!==a.cast.length)err.push("أسماء الشخصيات يجب أن تكون مختلفة.");
 for(let i=0;i<p.scenes.length;i++){const s=p.scenes[i],shot=a.shots[i];if(!shot){err.push("مشهد بلا حركة.");continue}const pre=new Set(shot.placements.map(q=>q.characterId)),pos=shot.placements.map(q=>slots[q.position]).sort((x,y)=>x-y);if((a.renderer!=="layers-v1"&&!pre.size)||pre.size!==shot.placements.length||pos.some((v,k)=>k>0&&v-pos[k-1]<.15))err.push("المشهد "+(i+1)+": وزّع الشخصيات دون تداخل.");if((a.renderer!=="layers-v1"&&!shot.dialogue.length)||shot.dialogue.some(l=>!pre.has(l.speakerId)||!l.text.trim()||/[A-Za-z]/.test(l.pronunciation||l.text)||l.start>=s.seconds-.1||l.start<0)||new Set(shot.dialogue.map(l=>l.start)).size!==shot.dialogue.length)err.push("المشهد "+(i+1)+": راجع المتكلم والنطق العربي والتوقيت.");if(a.renderer==="layers-v1"&&!pre.size&&!shot.artwork&&!shot.props?.length&&!shot.screenTexts?.length&&!s.caption.trim()&&!shot.cinemaKit)err.push("المشهد "+(i+1)+": أضف صورة أو عنصر أو نص ظاهر للقطة من غير شخصيات.");}
 for(const s of a.shots)if(s.cinemaKit&&(!isCinemaKit(s.cinemaKit)||a.renderer!=="layers-v1"||a.pictureAd||p.scenes[s.sceneIndex]?.motion!=="static"||cinemaKitConflicts(s)))err.push("المشهد "+(s.sceneIndex+1)+": مكتبة Blender تحتاج كاميرا ثابتة ولقطة من غير خلفية 2D أو عناصر صور أو شخصيات أو حوار.");
 for(const s of a.shots)for(const l of s.dialogue){
  if(l.mouthCues?.some((c,i)=>!Number.isInteger(c.startMs)||!Number.isInteger(c.endMs)||c.startMs<0||c.endMs-c.startMs<40||c.endMs>Math.round((p.scenes[s.sceneIndex].seconds-l.start)*1000)||(i>0&&c.startMs<l.mouthCues![i-1].endMs)))err.push("راجع ترتيب وتوقيت أشكال الفم في المشهد "+(s.sceneIndex+1)+".");
 }
 for(const s of a.shots)if(s.screenTexts?.some(t=>!t.text.trim()||t.start<0||t.end<=t.start||t.end>p.scenes[s.sceneIndex].seconds))err.push("راجع توقيت النص الظاهر على الشاشة.");
 const artSize=a.cast.reduce((n,c)=>n+(c.artwork?[c.artwork,...(c.artwork.outfits||[])].reduce((m,a)=>m+("walkCycles" in a?Object.values(a.walkCycles as WalkCycles||{}).flatMap(x=>Object.values(x||{})).reduce((n,v)=>n+v.length,0):0)+a.images.reduce((k,i)=>k+i.image.length,0)+(a.rig||[]).reduce((k,i)=>k+i.image.length,0),0):0),0)+a.shots.reduce((n,s)=>n+(s.artwork?.image.length||0)+(s.cinemaKit?.screen?.image.length||0)+(s.props?.reduce((m,p)=>m+p.image.length+(p.stateImage?.length||0),0)||0),0);if(artSize+(a.musicTrack?.audio.length||0)+a.shots.reduce((n,s)=>n+(s.effect?.audio.length||0),0)>3400000)err.push("حجم صور المشروع أكبر من الحد المسموح.");
 for(const s of a.shots)for(const x of s.placements){if(s.artwork?.mode==="full"||a.cast.find(c=>c.id===x.characterId)?.nativeModel||!x.action||x.action==="stand")continue;const art0=a.cast.find(c=>c.id===x.characterId)?.artwork;const art=x.outfitId?art0?.outfits?.find(o=>o.id===x.outfitId):art0; if(x.walkDirection){if(x.action!=="walk"||x.outfitId||x.gesture!=="idle"||a.renderer!=="layers-v1"||s.dialogue.some(l=>l.speakerId===x.characterId)||!completeWalk(art0?.walkCycles?.[x.walkDirection]))err.push("راجع مراحل المشي والملابس الأصلية والكلام في نفس المشهد.");continue;}if(a.renderer==="layers-v1"&&art?.rig&&["walk","sit","stairs-up","stairs-down"].includes(x.action))continue;const poses=new Set(art?.images.map(i=>i.pose)||[]);if(x.action==="walk"||x.action.startsWith("stairs")){if(!poses.has("walk-a")||!poses.has("walk-b"))err.push("المشي والسلالم يتطلبان صورتين لخطوتين مختلفتين.");}else if(!poses.has(x.action as ArtPose))err.push("صورة الوضعية المطلوبة غير موجودة.");}
 if(a.shots.reduce((n,s)=>n+s.dialogue.length,0)>12)err.push("الحد الأقصى 12 جملة.");
 return err;
}


// Preserve the user's dialogue, never send the optional stage direction to TTS.
export const quickMoveCues={left:"خطوة واحدة ناحية الشمال",right:"خطوة واحدة ناحية اليمين","slow-left":"خطوة واحدة ناحية الشمال ببطء","slow-right":"خطوة واحدة ناحية اليمين ببطء",startle:"[حركة: فزع]",dread:"[حركة: رعب]"} as const;
export type QuickMove=""|keyof typeof quickMoveCues;
const panelStep=/^\[[^:\[\]\r\n]{1,40}: خطوة واحدة ناحية (?:الشمال|اليمين)(?: ببطء)?\]$/u;
export function updateNamedStep(visual:string,name:string,move:Exclude<QuickMove,"startle"|"dread">):string{
 const other=visual.split(/\r?\n/u).filter(v=>!panelStep.test(v.trim())).join("\n").trimEnd();
 if(!move)return other;
 if(!name.trim()||name.length>40||/[:\[\]\r\n]/u.test(name))return visual;
 const updated=[other,`[${name}: ${quickMoveCues[move]}]`].filter(Boolean).join("\n");
 return updated.length<=600?updated:visual;
}
export const QUICK_DIALOGUE_START=.3;
// This is a conservative estimate from a preview, not a guarantee about a new take.
export function quickDurationForPreview(duration:number):number|null{
 if(!Number.isFinite(duration)||duration<=0)return null;
 return Math.max(3,Math.ceil(duration+QUICK_DIALOGUE_START));
}
const quickDirection=/^\[([^\[\]]{1,160})\]\s*$/u;
export function quickSpokenText(input:string){
 const lines=input.trim().split(/\r?\n/);
 if(quickDirection.test(lines[0]))lines.shift();
 return lines.join(" ").replace(/\s+/gu," ").trim();
}
export function singleScriptPlan(character:Character,input:string,seconds:number,options:{artwork?:SceneArtwork;move?:QuickMove;performance?:VoicePerformance;format?:StudioFormat}={}):CartoonPlan {
 const lines=input.trim().split(/\r?\n/);
 const direction=lines[0]?.match(quickDirection);
 if(direction&&options.move)throw Error("حدد الحركة مرة واحدة: من القائمة أو بين القوسين.");
 if(options.move&&!character.artwork?.rig?.length)throw Error("الخطوة الجانبية تحتاج شخصية مجهزة بطبقات تحريك.");
 const text=quickSpokenText(input);
 if(!character.artwork?.images.some(p=>p.pose==="stand"))throw Error("اختار شخصية بصورة وقوف من المكتبة.");
 if(!text||text.length>90||!/\p{Script=Arabic}/u.test(text)||/[A-Za-z[\]]/u.test(text))throw Error("اكتب جملة حوار بالعربي لحد 90 حرف. لو فيه توجيه، حطه بين [ ] في أول سطر لوحده.");
 if(!Number.isInteger(seconds)||seconds<3||seconds>8)throw Error("مدة اللقطة من 3 إلى 8 ثواني.");
 const title=("مشهد "+character.name).slice(0,180);
 const plan=localPlan({product:title,audience:"",benefit:"",cta:"",style:"story",background:"office",seconds,castCount:1});
 const visual=(options.move?quickMoveCues[options.move]:direction?.[1].trim())||"لقطة كاملة ثابتة للشخصية";
 const l={id:newId("l"),speakerId:character.id,text,pronunciation:"",...(options.performance&&options.performance!=="natural"?{performance:options.performance}:{}),start:QUICK_DIALOGUE_START};
 return {...plan,campaign:{...plan.campaign,format:options.format||"9:16"},concept:"لقطة من سيناريو مكتوب",musicAndSound:"الحوار فقط",scenes:[
   {...plan.scenes[0],seconds,visual,characters:character.name,script:text,sound:text,caption:"",camera:"wide",motion:"static"}
 ],animation:{...plan.animation,renderer:"layers-v1",music:false,subtitles:false,cast:[character],shots:[
   {...plan.animation.shots[0],artwork:options.artwork,placements:[{characterId:character.id,position:"center",expression:"neutral",gesture:"idle",pose:"stand",action:"stand"}],dialogue:[l]}
 ]}};
}

// Board reflects picture decisions before rendering; its times are cut-relative.
export function editorialRows(plan: CartoonPlan){
 let start=0;
 return plan.scenes.map((scene,i)=>{
  const shot=plan.animation.shots[i];
  const end=start+scene.seconds;
  const cast=shot.placements.map(p=>plan.animation.cast.find(c=>c.id===p.characterId)?.name).filter(Boolean);
  const mode:"dialogue"|"reaction"|"insert"=shot.dialogue.length?"dialogue":cast.length&&shot.artwork?.mode!=="full"?"reaction":"insert";
  const row={index:i,start,end,cast,mode,camera:sceneCamera(scene.camera),intent:scene.script.trim()||scene.visual.trim(),dialogue:[...shot.dialogue].sort((a,b)=>a.start-b.start).map(line=>({start:start+line.start,speaker:plan.animation.cast.find(c=>c.id===line.speakerId)?.name,text:line.text}))};
  start=end;
  return row;
 });
}

export function editorialClock(seconds: number){
 const tenths=Math.round(seconds*10);
 const whole=Math.floor(tenths/10);
 return String(Math.floor(whole/60)).padStart(2,"0")+":"+String(whole%60).padStart(2,"0")+(tenths%10?"."+tenths%10:"");
}

function setEditorialSequence(plan: CartoonPlan, scenes: Scene[], shots: Shot[]): CartoonPlan{
 return {...plan,scenes,campaign:{...plan.campaign,totalDurationSeconds:scenes.reduce((sum,scene)=>sum+scene.seconds,0)},animation:{...plan.animation,shots:shots.map((s,i)=>({...s,sceneIndex:i}))}};
}

export function moveEditorialShot(plan: CartoonPlan,index: number,direction: -1|1): CartoonPlan{
 const next=index+direction;
 if(plan.animation.renderer!=="layers-v1"||!Number.isInteger(index)||index<0||index>=plan.scenes.length||next<0||next>=plan.scenes.length||plan.animation.shots.length!==plan.scenes.length)return plan;
 const reorder=<T>(items:T[])=>{
  const copy=items.slice();
  [copy[next],copy[index]]=[copy[index],copy[next]];
  return copy;
 };
 return setEditorialSequence(plan,reorder(plan.scenes),reorder(plan.animation.shots));
}

export function insertEditorialCutaway(plan: CartoonPlan,index: number,inheritBackground=true): CartoonPlan{
 const prior=plan.animation.shots[index];
 if(plan.animation.renderer!=="layers-v1"||!Number.isInteger(index)||!prior||plan.scenes.length>=editorialShotLimit||plan.scenes.reduce((n,s)=>n+s.seconds,0)+3>editorialDurationLimit||plan.scenes.length!==plan.animation.shots.length)return plan;
 const scene: Scene={seconds:3,visual:"لقطة تفصيلية من غير حوار",characters:"",lighting:plan.scenes[index].lighting,script:"",caption:"",motion:"static",camera:"wide",props:"",sound:""};
 // Carry only the shared background. No actor, spoken line, effect, or composited plate is copied.
 const artwork=inheritBackground&&prior.artwork?.mode==="background"?prior.artwork:undefined;
 const shot: Shot={sceneIndex:index+1,background:prior.background,placements:[],dialogue:[],artwork};
 return setEditorialSequence(plan,[...plan.scenes.slice(0,index+1),scene,...plan.scenes.slice(index+1)],[...plan.animation.shots.slice(0,index+1),shot,...plan.animation.shots.slice(index+1)]);
}
