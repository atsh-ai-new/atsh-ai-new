import type {AssistantContext} from "./assistant-navigation";

type Message={role:"user"|"assistant";content:string};
type Reply={answer?:string;model?:string;error?:string};
// The older backend returns exactly this 400 during validation, before quota/model calls.
export async function requestVisitorAssistant(messages:Message[],locale:"ar"|"en",context:AssistantContext,fetcher:typeof fetch=fetch){
 const history=messages.slice(-8).map(({role,content})=>({role,content:content.trim().slice(0,1200)})).filter(m=>m.content);
 const request=(contextValue?:AssistantContext)=>JSON.stringify({messages:history,locale,...(contextValue?{context:contextValue}:{})});
 while(history.length>1&&new TextEncoder().encode(request(context)).length>12*1024)history.shift();
 async function post(contextValue?:AssistantContext){
  const response=await fetcher("/api/visitor/assistant",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:request(contextValue)});
  const value:unknown=await response.json().catch(()=>null);
  const data:Reply=value&&typeof value==="object"&&!Array.isArray(value)?value:{};
  return { response,data };
 }
 const first=await post(context);
 if(first.response.status===400&&first.data.error==="Invalid messages"&&Object.keys(first.data).length===1&&history.at(-1)?.role==="user")return post();
 return first;
}
