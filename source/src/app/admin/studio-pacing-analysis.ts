const windowSeconds=.05;
const quietFloor=10**(-43/20);
const minimumGapSeconds=1.5;
export const maxPacingSeconds=180;
export const maxPacingBytes=48*1024*1024;
export type QuietGap={start:number;end:number};
export type PacingAnalysis={gaps:QuietGap[];audible:boolean};

/** Track quiet windows in the final mix. This does not identify speech or edit media. */
export function analyzePacing(channels:readonly Float32Array[],sampleRate:number):PacingAnalysis {
 const length=channels[0]?.length??0;
 if(!length||!Number.isFinite(sampleRate)||sampleRate<1000||length/sampleRate>maxPacingSeconds||channels.some(c=>c.length!==length))
  return {gaps:[],audible:false};
 const window=Math.round(sampleRate*windowSeconds),gaps:QuietGap[]=[];
 let quietStart:number|null=null,audible=false;
 function close(end:number) {
  if(quietStart!==null&&(end-quietStart)/sampleRate>=minimumGapSeconds)
   gaps.push({start:quietStart/sampleRate,end:end/sampleRate});
  quietStart=null;
 }
 for(let start=0;start<length;start+=window){
  const end=Math.min(start+window,length);
  const loud=channels.some(channel=>{
   let squares=0;
   for(let i=start;i<end;i++)squares+=channel[i]*channel[i];
   return squares>quietFloor**2*(end-start);
  });
  if(loud){audible=true;close(start);}
  else if(quietStart===null)quietStart=start;
 }
 close(length);
 return {gaps:audible?gaps:[],audible};
}

export function pacingTime(seconds:number){
 const ticks=Math.round(Math.max(0,seconds)*10);
 return Math.floor(ticks/600)+":"+String(Math.floor(ticks/10)%60).padStart(2,"0")+"."+ticks%10;
}
