import {appendFile} from "node:fs/promises";

const log=process.env.ATSH_TEST_BREVO_OUTPUT;
if(!log||process.env.NODE_ENV==="production"||process.env.BREVO_API_KEY!=="local-fake-brevo")throw Error("Local fake mail transport only.");
const original=globalThis.fetch;
globalThis.fetch=async(input,options)=>{
 const url=new URL(input instanceof Request?input.url:input);
 if(url.origin==="https://api.brevo.com"&&url.pathname==="/v3/smtp/email"){
  const body=JSON.parse(options.body);
  if(!body.to?.every(x=>x.email.endsWith("@example.test")))throw Error("The fake accepts test addresses only.");
  await appendFile(log,JSON.stringify(body)+"\n",{mode:0o600});
  return new Response(JSON.stringify({messageId:"fake-accept"}),{status:body.textContent==="رفض تجريبي من مزود البريد"?503:201});
 }
 if(!["127.0.0.1","localhost"].includes(url.hostname))throw Error("External requests disabled during local email tests.");
 return original(input,options);
};
