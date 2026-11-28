import assert from "node:assert/strict";
import {test} from "node:test";
import {assistantContext,guideNextStep} from "../src/lib/assistant-navigation.ts";
import {publicAssistantAnalyticsPath} from "../src/lib/assistant-analytics.ts";
import {buildVisitorInstructions,publicVisitorSystems,verifiedVisitorContext,visitorRouteClasses} from "../backend/src/visitor-assistant.js";
import {routeClasses} from "../src/lib/assistant-navigation.ts";
const systems=[{slug:"eyadaty",name:"عيادتي"},{slug:"avocato",name:"محامي"}];
test("the context carries only known page class and verified public system slug",()=>{
 assert.deepEqual(routeClasses,visitorRouteClasses);
 assert.deepEqual(assistantContext("/en/catalog/eyadaty/pricing?draft=private#note",systems),{page:"system_pricing",systemSlug:"eyadaty"});
 assert.deepEqual(assistantContext("/catalog/not-published",systems),{page:"catalog"});
 assert.deepEqual(assistantContext("/en/account/checkout/secret-id?session=secret",systems),{page:"account"});
 assert.deepEqual(verifiedVisitorContext({page:"system",systemSlug:"not-published"},systems),{page:"catalog"});
 assert.deepEqual(verifiedVisitorContext({page:"home",systemSlug:"eyadaty"},systems),{page:"home"});
 assert.deepEqual(publicVisitorSystems({items:[{...systems[0],sectorId:"health"},{...systems[1],sectorId:"hidden"}],sectors:[{id:"health",isPublished:true},{id:"hidden",isPublished:false}]}).map(x=>x.slug),["eyadaty"]);
});
test("bilingual links remain actionable if GPT is unavailable",()=>{
 assert.equal(guideNextStep("clinic price",assistantContext("/en",systems),systems,true,false).href,"/en/catalog/eyadaty/pricing");
 assert.equal(guideNextStep("دكتور",assistantContext("/ar",systems),systems,false,false).href,"/catalog/eyadaty");
 assert.equal(guideNextStep("أفتح صيدلية",assistantContext("/ar",[]),[],false,false).href,"/catalog");
 assert.equal(guideNextStep("دخول",assistantContext("/configure",systems),systems,false,false).href,"/account/login");
 assert.equal(guideNextStep("track my invoice",assistantContext("/en",systems),systems,true,true).href,"/en/account/dashboard");
 assert.equal(guideNextStep("عايز أعمل متجر",assistantContext("/ar",systems),systems,false,false).href,"/stores");
});
test("prompt routes and analytics cannot carry private URL/query data",()=>{
 const prompt=buildVisitorInstructions({locale:"en",context:{page:"system_pricing",systemSlug:"eyadaty"},sectors:systems});
 assert.match(prompt,/"configure":"\/en\/configure"/);
 assert.match(prompt,/"currentPage":\{"page":"system_pricing","systemSlug":"eyadaty"\}/);
 assert.doesNotMatch(prompt,/#configurator|\/admin|draft=/);
 assert.equal(publicAssistantAnalyticsPath("/en/catalog/private-slug/pricing?project=secret"),"/en/catalog");
 assert.equal(publicAssistantAnalyticsPath("/ar/account/checkout/private"),null);
 assert.equal(publicAssistantAnalyticsPath("/en/commercial/legal/private-id"),null);
 assert.equal(publicAssistantAnalyticsPath("/unlisted/private-id?secret=1"),"/");
});
