import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {themes} from '../src/themes.js';
import {experienceProducts} from '../../src/lib/commerce-experience.ts';
import {photoSectors,productPhotoTile} from '../../src/lib/commerce-product-photos.ts';

test('every mapped photo atlas has 12 distinct tiles and valid image data',()=>{
 assert.equal(photoSectors.size,21);
 assert.deepEqual([...photoSectors].sort(),[...new Set(themes.map(t=>t.sector))].sort());
 for(const sector of photoSectors){
  const png=readFileSync(new URL('../../public/store-product-photos/'+sector+'.png',import.meta.url));
  assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.ok(png.readUInt32BE(16)>=1000&&png.readUInt32BE(20)>=700);
  assert.ok(Math.abs(png.readUInt32BE(16)/png.readUInt32BE(20)-4/3)<.1);
  const tiles=Array.from({length:12},(_,i)=>productPhotoTile(sector,i));
  assert.equal(new Set(tiles.map(t=>t.x+':'+t.y)).size,12);
  assert.ok(tiles.every(t=>t.url.endsWith(sector+'.png')));
 }
 for(const theme of themes){
  const products=experienceProducts(theme.sector,theme.id);
  assert.equal(new Set(products.map(p=>p.familyIndex)).size,12);
  for(const p of products){
   assert.ok(p.familyIndex>=0&&p.familyIndex<12);
   if(photoSectors.has(theme.sector))assert.ok(productPhotoTile(theme.sector,p.familyIndex));
  }
 }
 assert.equal(productPhotoTile('not-a-sector',0),null);
 assert.equal(productPhotoTile('fashion',12),null);
});
