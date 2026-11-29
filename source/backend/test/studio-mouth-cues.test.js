import test from "node:test";
import assert from "node:assert/strict";
import {mouthCuesSchema} from "../src/character-studio.js";
import {previewVoiceKeys} from "../src/layered-worker.js";
const cue=(startMs,endMs,shape="closed")=>({startMs,endMs,shape});
test("mouth cues are bounded, ordered and don't change synthesized speech keys",()=>{
 const accepted=[cue(0,110),cue(110,240,"round"),cue(260,400,"spread")];
 assert.equal(mouthCuesSchema.safeParse(accepted).success,true);
 for(const x of [[cue(0,39)],[cue(-4,50)],[cue(250,310),cue(300,390)],[cue(0,150,"custom")],Array(19).fill(cue(0,100))]){
  assert.equal(mouthCuesSchema.safeParse(x).success,false);
 }
 const a={cast:[{id:"n",voice:{voiceId:"local-msa",speed:1,pitch:0,intonation:1}}],shots:[{dialogue:[{id:"l",speakerId:"n",text:"بكرة",pronunciation:""}]}]};
 const b=structuredClone(a);b.shots[0].dialogue[0].mouthCues=accepted;
 assert.deepEqual(previewVoiceKeys(a,"v"),previewVoiceKeys(b,"v"));
});
