import test from 'node:test';
import assert from 'node:assert/strict';
import {mouthWindow,waveformBins} from '../src/app/admin/studio-dialogue-timing.ts';
test('waveform keeps quiet and strong frames separate',()=>{
 const a=waveformBins(new Float32Array([0,0,.5,-.5,1,-1,0,0]),4);
 assert.deepEqual(a,[0,.5,1,0]);
 assert.deepEqual(waveformBins(new Float32Array(),4),[]);
});
test('visual placement snaps to 25fps and never overlaps or overwrites an existing cue',()=>{
 assert.deepEqual(mouthWindow(.299,1500,[]),{startMs:280,endMs:400});
 assert.deepEqual(mouthWindow(.299,1500,[{startMs:360,endMs:560}]),{startMs:280,endMs:360});
 assert.equal(mouthWindow(.299,300,[]),null);
 assert.equal(mouthWindow(.299,1500,[{startMs:275,endMs:400}]),null);
});
