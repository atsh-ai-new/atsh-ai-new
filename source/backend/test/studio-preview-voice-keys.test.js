import test from "node:test";
import assert from "node:assert/strict";
import {previewVoiceKeys} from "../src/layered-worker.js";
test("preview voice keys only change for effective synthesis input and voice epoch",()=>{
 const a={performancePolicy:{mode:"none"},cast:[{id:"c",voice:{voiceId:"local-msa",pitch:0,speed:1,intonation:1}}],
   shots:[{camera:"wide",dialogue:[{id:"l1",speakerId:"c",text:"مستنيين",start:.2},{id:"l2",speakerId:"c",text:"أهلا"}]}]};
 const b=structuredClone(a);
 b.shots[0].camera="close";
 b.shots[0].dialogue[0].start=.6;
 b.shots[0].dialogue[0].performance="horror";
 assert.deepEqual(previewVoiceKeys(a,"v1"),previewVoiceKeys(b,"v1"));
 b.shots[0].dialogue[0].pronunciation="ميستنيين";
 assert.notEqual(previewVoiceKeys(a,"v1").l1,previewVoiceKeys(b,"v1").l1);
 assert.equal(previewVoiceKeys(a,"v1").l2,previewVoiceKeys(b,"v1").l2);
 assert.notEqual(previewVoiceKeys(b,"v1").l2,previewVoiceKeys(b,"v2").l2);
});
