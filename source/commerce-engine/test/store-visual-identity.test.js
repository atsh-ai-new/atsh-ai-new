import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {themes} from '../src/themes.js';
import {storeVisualIdentity} from '../../src/lib/store-visual-identity.ts';

test('each of 168 themes has an independent photographic cover scene and bilingual identity',()=>{
 const scenes=new Set(),names=new Set(),files=new Map();
 for(const theme of themes){
  const ar=storeVisualIdentity(theme.id,false);
  const en=storeVisualIdentity(theme.id,true);
  assert.ok(ar.name&&ar.headline&&en.name&&en.headline);
  assert.equal(ar.photo,en.photo);
  assert.ok(!ar.photo.includes('store-product-photos'));
  const key=ar.photo+(ar.atlas?'#'+theme.id.split('-').at(-1):'');
  assert.ok(!scenes.has(key),key);
  scenes.add(key);
  assert.ok(!names.has(en.name),en.name);
  names.add(en.name);
  if(!files.has(ar.photo)){
   const data=readFileSync(new URL('../../public'+ar.photo,import.meta.url));
   assert.equal(data.subarray(0,4).toString(),'RIFF');
   assert.equal(data.subarray(8,12).toString(),'WEBP');
   const hash=createHash('sha256').update(data).digest('hex');
   assert.ok(![...files.values()].includes(hash),'Duplicated cover source');
   files.set(ar.photo,hash);
  }
 }
 assert.equal(scenes.size,168);
 assert.equal(files.size,51);
});
