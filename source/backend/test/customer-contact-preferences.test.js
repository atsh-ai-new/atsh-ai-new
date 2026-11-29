import test from "node:test";
import assert from "node:assert/strict";
import {contactPreference,optedInWhatsApp} from "../src/customer-contact-preferences.js";

test("only explicit consent and a supplied phone create a WhatsApp preference",()=>{
 for(const value of [undefined,{}, {whatsappConsent:true}, {whatsappConsent:true,whatsappNumber:"  "},
  {whatsappNumber:"+201001234567"}, {whatsappNumber:"not even a number",whatsappConsent:false}]){
  assert.deepEqual(optedInWhatsApp(value),{number:null});
 }
 assert.equal(contactPreference.safeParse({whatsappNumber:"+201001234567",whatsappConsent:"true"}).success,false);
 assert.equal(contactPreference.safeParse({customerAccountId:"someone else",whatsappConsent:false}).success,false);
});
test("normalizes Egyptian Arabic and international numbers but rejects invalid opted-in numbers",()=>{
 const consent=whatsappNumber=>optedInWhatsApp({whatsappNumber,whatsappConsent:true});
 for(const number of ["0100 123 4567","٠١٠٠١٢٣٤٥٦٧","۰۱۰۰۱۲۳۴۵۶۷","+20 (100) 123-4567","00201001234567"]){
  assert.deepEqual(consent(number),{number:"+201001234567"});
 }
 assert.deepEqual(consent("+44 7700 900999"),{number:"+447700900999"});
 for(const number of ["01001234","0201234567","+20201234567","01001234567\nanything","+0 1001234567","https://wa.me/201001234567"]){
  assert.deepEqual(consent(number),{invalid:true});
 }
});
