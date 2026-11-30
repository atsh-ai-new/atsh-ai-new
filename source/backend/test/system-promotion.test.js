import test from 'node:test';
import assert from 'node:assert/strict';
import {applySystemPromotion} from '../src/system-promotion.js';
import {priceSectorSelection} from '../src/sector-pricing.js';
import {calculateUnifiedPricing} from '../src/pricing-engine.js';
import {deriveQuoteFromOrder} from '../src/order-quote.js';

const offer=(discount_percent,day)=>({discount_percent,ends_at:new Date(`2026-12-${String(day).padStart(2,"0")}T15:00:00Z`)});
const copy={price:900,list_price:1000,initial_price:950,discount_percent:10,period:'fixed'};
const rent={price:18500,list_price:18500,initial_price:18500,discount_percent:0,period:'yearly'};
const prices={copy,rent};

test('individual promotion wins without stacking, maintains real basis and a timed global fallback',()=>{
 const promotions=new Map([['*',offer('20',5)],['market',offer('35.50',3)]]);
 const market=applySystemPromotion('market',prices,promotions);
 assert.deepEqual(market.copy,{...copy,price:645,discount_percent:35.5,promotion:{
  endsAt:offer(35.5,3).ends_at,regularPrice:900,regularDiscount:10,
  fallback:{price:800,discount_percent:20,endsAt:offer(20,5).ends_at}
 }});
 assert.equal(market.rent.price,11932.5);
 assert.equal(applySystemPromotion('eyadaty',prices,promotions).copy.price,800);
 assert.equal(applySystemPromotion('commerce-engine',prices,promotions),prices);
 assert.deepEqual(Object.keys(market),['copy','rent']);
 assert.equal(prices.copy.price,900);
 assert.equal(prices.copy.list_price,1000);
});

test('no offer cannot change regular prices and a weaker offer will not increase them',()=>{
 assert.equal(applySystemPromotion('market',prices,new Map()),prices);
 assert.equal(applySystemPromotion('market',prices,new Map([['*',offer(5,5)]])).copy,copy);
 assert.equal(applySystemPromotion('market',null,new Map([['*',offer(25,5)]])),null);
});

test('system-only amount reaches invoice and quote; add-ons and tax still calculate independently',()=>{
 const ownershipPrices=applySystemPromotion('market',prices,new Map([['*',offer(20,5)]]));
 const sector=priceSectorSelection([{slug:'market',name:'Market',published:true,basePrice:ownershipPrices.copy.price,ownershipPrices,pricedAddons:[{code:'branding',name:'Branding',price:200,pricingType:'fixed'}]}],'market',['branding'],{},'copy');
 assert.equal(sector.subtotal,1000);
 const total=calculateUnifiedPricing({sectorQuote:sector,vatRate:14});
 assert.equal(total.total,1140);
 const quote=deriveQuoteFromOrder({total:total.total,snapshot:{sector,options:[],package:{name:'Package',price:0},vatAmount:total.vatAmount,vatRate:14,total:total.total}});
 assert.equal(quote.items[0].unitPricePiasters,80000);
 assert.equal(quote.totalPiasters,114000);
});
