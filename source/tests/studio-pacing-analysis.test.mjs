import assert from 'node:assert/strict';
import test from 'node:test';
import {analyzePacing,maxPacingSeconds,pacingTime} from '../src/app/admin/studio-pacing-analysis.ts';

const sampleRate=8000;
function samples(...segments) {
 const signal=new Float32Array(segments.reduce((t,[seconds])=>t+seconds*sampleRate,0));
 let at=0;
 for(const [seconds,level] of segments) {
  const next=at+seconds*sampleRate;
  for(let i=at;i<next;i++)signal[i]=level*Math.sin(2*Math.PI*440*i/sampleRate);
  at=next;
 }
 return signal;
}

test('retains timestamps for leading, middle and trailing gaps, without marking a short pause',()=>{
 const rendered=samples([1.5,0],[1,.2],[.5,0],[1,.2],[1.75,.001],[1,.2],[1.5,0]);
 assert.deepEqual(analyzePacing([rendered],sampleRate),{
  audible:true,gaps:[{start:0,end:1.5},{start:4,end:5.75},{start:6.75,end:8.25}],
 });
 assert.equal(pacingTime(60.15),'1:00.2');
});

test('activity on either channel masks quiet and out-of-phase channels do not cancel',()=>{
 const mixed=samples([1,.2],[2,0],[1,.2]);
 assert.equal(analyzePacing([mixed,mixed.map(x=>-x)],sampleRate).gaps.length,1);
 const music=samples([4,.05]);
 assert.deepEqual(analyzePacing([mixed,music],sampleRate),{audible:true,gaps:[]});
});

test('an entirely quiet track or a track exceeding the limit gives no misleading timings',()=>{
 for(const signal of [samples([3,.001]),samples([maxPacingSeconds+1,.2])]){
  assert.deepEqual(analyzePacing([signal],sampleRate),{audible:false,gaps:[]});
 }
});
