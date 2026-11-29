export function waveformBins(samples:Float32Array,count=72){
 if(!samples.length||!Number.isInteger(count)||count<1||count>120)return [];
 let max=.035;
 const peaks=Array.from({length:count},(_,i)=>{
  const a=Math.floor(i*samples.length/count),b=Math.floor((i+1)*samples.length/count);
  let peak=0;
  for(let j=a;j<b;j++)peak=Math.max(peak,Math.abs(samples[j]));
  max=Math.max(max,peak);return peak;
 });
 return peaks.map(peak=>Math.min(1,peak/max));
}
export function mouthWindow(seconds:number,endMs:number,existing:readonly {startMs:number;endMs:number}[]){
 if(!Number.isFinite(seconds)||!Number.isFinite(endMs)||seconds<0||existing.length>=18)return null;
 // Align to the Studio's 25 fps raster without moving existing user cues.
 const startMs=Math.floor(seconds*25+1e-7)*40;
 if(existing.some(c=>c.startMs<=startMs&&c.endMs>startMs))return null;
 const next=Math.min(endMs,startMs+120,...existing.filter(c=>c.startMs>startMs).map(c=>c.startMs));
 return next-startMs>=40?{startMs,endMs:next}:null;
}
