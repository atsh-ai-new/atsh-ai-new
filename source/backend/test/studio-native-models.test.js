import assert from 'node:assert/strict';
import test from 'node:test';
import {validateNativeModels,nativeRelease} from '../src/studio-native-models.js';
const sample=()=>({scenes:[{seconds:3}],animation:{renderer:'layers-v1',cast:[{id:'one',nativeModel:'adam-v3'}],shots:[{sceneIndex:0,placements:[{characterId:'one',action:'walk',gesture:'idle'}]}]}});
test('ordinary 3D path accepts only known ids, supported placements and bounded runtime',()=>{
 const p=sample();assert.doesNotThrow(()=>validateNativeModels(p)); 
 for(const mutation of [
  p=>{p.animation.cast[0].nativeModel='../server.blend'},
  p=>{p.animation.cast[0].artwork={}},
  p=>{p.animation.shots[0].placements[0].action='stairs-up'},
  p=>{p.animation.shots[0].placements[0].outfitId='something'},
  p=>{p.animation.shots[0].placements[0].gesture='wave'},
  p=>{p.animation.renderer=undefined},
  p=>{p.scenes[0].seconds=17},
 ]){const p=sample();mutation(p);assert.throws(()=>validateNativeModels(p));}
 assert.equal(nativeRelease({STUDIO_NATIVE_MODELS_SHA256:'b'.repeat(64)}),'b'.repeat(64));
 assert.equal(nativeRelease({STUDIO_NATIVE_MODELS_SHA256:'/tmp'}),null);
});
