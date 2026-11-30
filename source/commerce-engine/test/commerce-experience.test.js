import test from 'node:test';
import assert from 'node:assert/strict';
import {sectors,themes} from '../src/themes.js';
import {commerceFields,profiles,experienceProducts,quoteDemo,advanceOrder,remainingStock} from '../../src/lib/commerce-experience.ts';
test('all 168 original IDs retain exactly one field and 36 valid demo SKUs',()=>{
 const grouped=commerceFields.flatMap(f=>f.sectors);
 assert.equal(grouped.length,21);assert.equal(new Set(grouped).size,21);
 assert.deepEqual([...grouped].sort(),sectors.map(s=>s.id).sort());
 for(const theme of themes){
  const profile=profiles[theme.sector];assert.ok(profile);
  const products=experienceProducts(theme.sector,theme.id);
  assert.equal(products.length,36);assert.equal(new Set(products.map(p=>p.id)).size,36);
  assert.equal(new Set(products.map(p=>p.sku)).size,36);
  assert.ok(products.every(p=>p.price>0&&p.stock>0&&p.name&&p.en&&p.category>=0&&p.category<3));
 }
});
test('order reserves inventory, tracks fulfillment, and refunds restore stock',()=>{
 const p=experienceProducts('fashion','fashion-atelier')[0];
 const lines=[{id:p.id,name:p.name,en:p.en,price:p.price,quantity:2}];
 const totals=quoteDemo(lines,'DEMO10','standard','fashion');
 assert.equal(totals.total,2*p.price-Math.round(2*p.price*.1)+45);
 let order={id:'DEMO-1',lines,...totals,status:'pending',payment:'cod',delivery:'standard',history:['pending']};
 assert.equal(remainingStock(p,[order]),p.stock-2);
 assert.throws(()=>advanceOrder(order,'delivered'));
 for(const next of ['confirmed','packed','shipped','delivered','return_requested','returned'])order=advanceOrder(order,next);
 assert.equal(order.history.length,7);assert.equal(remainingStock(p,[order]),p.stock);
 assert.equal(quoteDemo(lines,'','pickup','fashion').shipping,0);
 assert.equal(quoteDemo(lines,'','standard','digital').shipping,0);
});
test('cancelled and returned orders do not consume stock',()=>{
 const p=experienceProducts('auto','auto-gridline')[0]; const lines=[{id:p.id,name:p.name,en:p.en,price:p.price,quantity:1}];
 const order={id:'DEMO-1',lines,...quoteDemo(lines,'','standard','auto'),status:'pending',payment:'cod',delivery:'standard',history:['pending']};
 assert.equal(remainingStock(p,[advanceOrder(order,'cancelled')]),p.stock);
});
