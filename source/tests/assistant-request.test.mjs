import assert from "node:assert/strict";
import {test} from "node:test";
import {requestVisitorAssistant} from "../src/lib/assistant-request.ts";
const message=[{role:"user",content:"help"}],location={page:"catalog"};
const mock=(...steps)=>{
 const calls=[];
 return {calls,fetcher:async(_path,init)=>{
  calls.push(JSON.parse(init.body));
  const [status,data]=steps[calls.length-1];
  return new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json"}});
 }};
};
test("old strict schema gets one context-free request after its exact pre-quota rejection",async()=>{
 const m=mock([400,{error:"Invalid messages"}],[200,{answer:"ok",model:"gpt"}]);
 const r=await requestVisitorAssistant(message,"en",location,m.fetcher);
 assert.equal(r.data.model,"gpt");
 assert.deepEqual(m.calls,[{messages:message,locale:"en",context:location},{messages:message,locale:"en"}]);
});
test("new recognises context on first request, preserves saved answer and doesn't duplicate",async()=>{
 const m=mock([200,{answer:"saved",model:"saved"}]);
 assert.equal((await requestVisitorAssistant(message,"en",location,m.fetcher)).data.model,"saved");
 assert.equal(m.calls.length,1);
});
test("never repeats a different HTTP/model failure, and retry is bounded",async()=>{
 for(const [status,error] of [[400,"Unexpected"],[429,"Invalid messages"],[502,"Invalid messages"],[503,"GPT assistant not configured"]]){
  const m=mock([status,{error}]);await requestVisitorAssistant(message,"ar",location,m.fetcher);assert.equal(m.calls.length,1);
 }
 const m=mock([400,{error:"Invalid messages"}],[400,{error:"Invalid messages"}]);
 await requestVisitorAssistant(message,"ar",location,m.fetcher);
 assert.equal(m.calls.length,2);
});
