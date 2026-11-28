// Only the lifecycle label crosses the event bridge, never a message or URL.
export const assistantLifecycleLabels=["assistant_open","assistant_message_sent","assistant_gpt_replied","assistant_saved_replied","assistant_fallback"] as const;
export type AssistantLifecycleLabel=typeof assistantLifecycleLabels[number];
export const assistantLifecycleEvent="atsh:assistant-lifecycle";
export function trackAssistantLifecycle(label:AssistantLifecycleLabel){
 window.dispatchEvent(new CustomEvent(assistantLifecycleEvent,{detail:label}));
}
export function publicAssistantAnalyticsPath(pathname:string):string|null{
 const prefix=/^\/en(?:[/?#]|$)/.test(pathname)?"/en":"";
 const first=(pathname.split(/[?#]/,1)[0].replace(/^\/(en|ar)(?=\/|$)/,"").split("/")[1]||"").toLowerCase();
 if(["admin","team","customer","customer-portal","account","api","login","commercial","demos","assistant-knowledge"].includes(first))return null;
 return prefix+"/"+(["catalog","packages","stores","configure","start","services","templates"].includes(first)?first:"");
}
