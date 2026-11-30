import {appendFile,readFile} from "node:fs/promises";

const path=process.env.ATSH_TEST_META_POSTS;
if(!path||process.env.NODE_ENV==="production"||process.env.ATSH_META_PAGE_TOKEN!=="fake-test-meta")throw Error("Use only isolated Graph test credentials.");
const fallback=globalThis.fetch;
const pageId="61587637301618",photos=new Map(),stories=new Map();
globalThis.fetch=async(input,options={})=>{
 const url=new URL(input instanceof Request?input.url:input);
 if(url.hostname==="graph.facebook.com"){
  if(options.headers?.Authorization!=="Bearer fake-test-meta")return new Response(null,{status:401});
  if(url.pathname.endsWith("/me"))return Response.json({id:process.env.ATSH_TEST_META_WRONG_PAGE==="true"?"123456789":"61587637301618"});
  const node=url.pathname.split("/").at(-1);
  if(options.method===undefined||options.method==="GET"){
   if(photos.has(node)){
    if(url.searchParams.get("fields")!=="id,from,page_story_id")throw Error("Unexpected photo fields");
    const {post,mode}=photos.get(node);
    if(mode==="photo-read-timeout")throw new DOMException("Synthetic read timeout","TimeoutError");
    return Response.json({id:node,from:{id:mode==="wrong-photo-page"?"1111111111":pageId},page_story_id:post});
   }
   if(stories.has(node)){
    if(url.searchParams.get("fields")!=="id,from,is_published,is_hidden")throw Error("Unexpected story fields");
    const {mode}=stories.get(node);
    return Response.json({id:node,from:{id:mode==="wrong-story-page"?"1111111111":pageId},is_published:mode!=="unpublished",is_hidden:false});
   }
  }
  if(url.pathname!=="/v27.0/61587637301618/photos"||options.method!=="POST")throw Error("Unexpected Graph API route");
  const data=options.body;
  if(!(data instanceof FormData)||data.get("published")!=="true"||data.get("source").type!=="image/jpeg")throw Error("Expected an organic JPEG post");
  const caption=String(data.get("caption"));
  const post="61587637301618_"+String(Math.floor(100000000+Math.random()*899999999));
  await appendFile(path,JSON.stringify({caption,size:data.get("source").size,id:post})+"\n",{mode:0o600});
  if(caption.startsWith("رفض تجريبي"))return Response.json({},{status:503});
  const mode=/^اختبار إيصال ([a-z-]+)/.exec(caption)?.[1];
  if(mode==="post-timeout")throw new DOMException("Synthetic post timeout","TimeoutError");
  if(mode){
   const id=post.split("_")[1]+"987654321";
   photos.set(id,{post,mode});stories.set(post,{mode});
   if(mode==="unsafe-id")return Response.json({id:Number(id)});
   if(mode==="wrong-post-id")return Response.json({id,post_id:"1111111111_987654321"});
   return Response.json({id});
  }
  return Response.json({id:"1234567890",post_id:post});
 }
 if(url.hostname==="atsh-ai.com"&&/^\/(images\/atsh-hero\.jpg|catalog-covers\/[a-z-]+\.webp)$/.test(url.pathname)){
  const image=await readFile(new URL("../../../public"+url.pathname,import.meta.url));
  return new Response(image,{headers:{"Content-Type":"image/"+(url.pathname.endsWith(".jpg")?"jpeg":"webp")}});
 }
 if(!["127.0.0.1","localhost"].includes(url.hostname))throw Error("External requests disabled in Facebook tests");
 return fallback(input,options);
};
