import test from "node:test";
import assert from "node:assert/strict";
import {defaultAssistantFaq,publishedAssistantFaq,savedAssistantAnswer} from "../src/assistant-public-knowledge.js";
import {buildVisitorInstructions} from "../src/visitor-assistant.js";

test("baseline covers both locales; matching never requires a GPT request",()=>{
 assert.equal(defaultAssistantFaq("ar").length,7);
 assert.equal(defaultAssistantFaq("en").length,7);
 assert.match(savedAssistantAnswer("  إزاي أفحص الدومين؟؟   ","ar"),/مش حجز/);
 assert.match(savedAssistantAnswer("DO YOU PRODUCE PROMOTIONAL VIDEOS?","en"),/internal team tool/);
 assert.equal(savedAssistantAnswer("I want a different custom contract","en"),undefined);
});
test("published admin copies win by exact match without hiding safe baseline answers",()=>{
 const knowledge={faq:[{question:"إزاي أفحص الدومين؟",answer:"المعتمد الجديد"},{question:"broken",answer:""}]};
 const merged=publishedAssistantFaq("ar",knowledge);
 assert.equal(merged.length,7);
 assert.equal(savedAssistantAnswer("ازاي افحص الدومين؟","ar",knowledge),"المعتمد الجديد");
 assert.ok(!merged.some(r=>r.question==="broken"));
});
test("visitor prompt has approved routes, actual store readiness signal and central options",()=>{
 const options=[{code:"extra_page",price:100,pricing_type:"per_page",category_code:"content"}];
 const prompt=buildVisitorInstructions({options,locale:"en",storePricingReady:false});
 assert.match(prompt,/"stores":"\/en\/stores"/);
 assert.match(prompt,/"storePricingReady":false/);
 assert.match(prompt,/"code":"extra_page"/);
 assert.match(prompt,/internal team tool/);
 assert.doesNotMatch(prompt,/\/admin|#configurator/);
 assert.match(buildVisitorInstructions({storePricingReady:true}),/"storePricingReady":true/);
});

test("diacritics and tatweel do not split Arabic FAQ words or require provider fallback",()=>{
 let providerCalls=0;
 const reply=(question,knowledge)=>savedAssistantAnswer(question,"ar",knowledge)??(providerCalls++,"provider");
 assert.match(reply("إزّاي\u00a0 أَفْحَص الدومـين؟"),/مش حجز/);
 const knowledge={faq:[{question:"إزّاي أفحص الدومين؟",answer:"رد الإدارة"}]};
 assert.equal(reply("إزاي أفحص الدومين؟",knowledge),"رد الإدارة");
 assert.equal(providerCalls,0);
 assert.equal(reply("إزاي أفحص الدو مين؟"),"provider");
 assert.equal(providerCalls,1);
});
