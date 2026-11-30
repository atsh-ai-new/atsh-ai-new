import {test,expect} from "@playwright/test";
import {randomUUID} from "node:crypto";
import {selectAdminTab,openAdminNavigation,closeAdminNavigation} from "./admin-navigation";

const owner=process.env.STUDIO_REFERENCE_TEST_OWNER_EMAIL;
const password=process.env.STUDIO_REFERENCE_TEST_OWNER_PASSWORD;
const stock="/api/admin/studio-stockroom",studio="/api/admin/content-studio";
const fixture=process.env.STUDIO_PERMISSION_TEST_DRAFT;
const fixture2=process.env.STUDIO_PERMISSION_TEST_DRAFT_SECOND;
const protectedDraft=process.env.STUDIO_PERMISSION_TEST_PROTECTED;
const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAIAAAD8GO2jAAAALUlEQVR4nGP852bAQEvARFPTRy0YtWDUglELRi0YtWDUglELRi0YtWDUAioCAC2jAbRyNaSxAAAAAElFTkSuQmCC","base64");

test("one Studio permission controls private production, assets and native wardrobes, not publishing",async({page,playwright,baseURL},info)=>{
 test.setTimeout(110000);
 if(!owner||!password||!fixture||!fixture2||!protectedDraft||!baseURL||new URL(baseURL).hostname!=="127.0.0.1")throw Error("Run with disposable local team and Studio fixtures.");
 const origin={Origin:baseURL},id=info.project.name.startsWith("mobile")?fixture2:fixture;
 const administrator=await playwright.request.newContext({baseURL,extraHTTPHeaders:origin});
 await expect((await administrator.post("/api/admin/login",{data:{email:owner,password}})).status()).toBe(200);
 const logins=[];
 for(const [role,assistant,content] of [["viewer",true,false],["editor",false,false],["editor",false,true]] as const){
  const email="permission-"+randomUUID()+"@example.test";
  expect((await administrator.post("/api/admin/team",{data:{email,displayName:"Studio QA",role,password,permissions:{studio:assistant,assistant:false,content}}})).status()).toBe(201);
  logins.push({email,password});
 }
 const [allowed,denied,publisher]=logins;
 expect((await page.request.post("/api/admin/login",{headers:origin,data:allowed})).status()).toBe(200);
 const manifest=await page.request.get(stock+"/manifest");
 expect(manifest.status()).toBe(200);
 expect(manifest.headers()["cache-control"]).toContain("no-store");
 const entry=(await manifest.json()).characters[0];
 const original=stock+"/asset/"+entry.views.find((v:{angle:number})=>v.angle===0).file;
 const stream=await page.request.head(original);
 expect(stream.status()).toBe(200);
 expect(stream.headers()["cache-control"]).toContain("no-store");
 expect(stream.headers()["x-content-type-options"]).toBe("nosniff");
 expect((await page.request.get(stock+"/locations")).status()).toBe(200);
 expect((await page.request.get(studio+"/voices")).status()).toBe(200);
 expect((await page.request.get(studio+"/layered/status")).status()).toBe(200);
 expect((await page.request.get(studio+"/portrait/status")).status()).toBe(200);
 const references=stock+"/character/"+entry.id+"/references";
 const slot=references+"/0/0";
 expect((await page.request.post(references,{headers:origin,data:{label:"بدلة الاختبار "+info.project.name}})).status()).toBe(201);
 await page.goto("/admin");
 await selectAdminTab(page,"الاستوديو","الاستوديو");
 await page.getByRole("button",{name:"المكتبة",exact:true}).click();
 await page.getByRole("button",{name:new RegExp("^معاينة "+entry.name)}).click();
 const front=page.getByRole("region",{name:"صور مرجع الشخصية"}).getByRole("article",{name:"0° · أمام",exact:true});
 await expect(front.getByRole("link",{name:"نزّل الصورة الحالية"})).toBeVisible();
 await front.locator("input").setInputFiles({name:"test-angle.png",mimeType:"image/png",buffer:png});
 await expect(front.getByRole("button",{name:"ارجع للأصل"})).toBeVisible();
 expect((await page.request.get(slot)).status()).toBe(200);
 await front.getByRole("button",{name:"ارجع للأصل"}).click();
 await expect(front.getByRole("img")).toHaveAttribute("src",original);
 expect((await page.request.get(slot)).status()).toBe(404);

 const tiny=await page.evaluate(()=>{const c=document.createElement("canvas");c.width=32;c.height=32;return c.toDataURL("image/webp").split(",")[1];});
 const background={kind:"background",category:"background",locationType:"office",name:"Studio test background",images:[{pose:"stand",image:tiny}]};
 const assets=studio+"/assets";
 const added=await page.request.post(assets,{headers:origin,data:background});
 expect(added.status()).toBe(201);
 const asset=assets+"/"+(await added.json()).asset.id;
 expect((await page.request.patch(asset,{headers:origin,data:{...background,name:"Studio updated background"}})).status()).toBe(200);
 expect((await page.request.post(asset+"/archive",{headers:origin,data:{archived:true}})).status()).toBe(200);
 expect((await page.request.post(asset+"/archive",{headers:origin,data:{archived:false}})).status()).toBe(200);
 expect((await page.request.delete(asset,{headers:origin})).status()).toBe(200);
 expect((await page.request.get(asset)).status()).toBe(404);

 const draft=studio+"/"+id;
 const list=await(await page.request.get(studio)).json();
 expect(list.drafts.some((x:{id:string})=>x.id===protectedDraft)).toBe(false);
 expect((await page.request.get(studio+"/"+protectedDraft)).status()).toBe(404);
 expect((await page.request.get(draft)).status()).toBe(200);
 expect((await page.request.post(draft+"/produce",{headers:{...origin,"Content-Type":"application/vnd.atsh-ad-production+json"},data:"{}"})).status()).toBe(202);
 expect((await (await page.request.get(draft)).json()).draft.production_plan._jobToken).toBeUndefined();
 // Wait for fake worker to finish, then the single permission may stage but not publish.
 await expect.poll(async()=> (await page.request.get(draft+"/video")).status()).toBe(200);
 const stagedDraft=studio+"/"+(info.project.name.startsWith("mobile")?"33333333-3333-4333-8333-333333333333":"44444444-4444-4444-8444-444444444444");
 expect((await page.request.post(stagedDraft+"/platform-queue",{headers:origin,data:{}})).status()).toBe(201);
 expect((await page.request.get("/api/admin/team")).status()).toBe(403);
 expect((await page.request.patch("/api/admin/pages/video-campaigns",{headers:origin,data:{locale:"ar",content:{campaigns:[]},isPublished:true}})).status()).toBe(403);
 const {videos}=await(await page.request.get("/api/admin/studio-video-staging")).json();
 const f=videos.find((v:{title:string})=>v.title.includes(id));
 expect(f).toBeTruthy();
 expect((await page.request.get("/api/site-video/"+f.id)).status()).toBe(404);
 expect((await page.request.get("/api/admin/studio-video-staging/"+f.id)).status()).toBe(200);
 await selectAdminTab(page,"الاستوديو","فيديوهات المنصة");
 await expect(page.getByRole("heading",{name:"فيديوهات المنصة",exact:true,level:2})).toBeVisible();
 await expect(page.getByText(f.title,{exact:true})).toBeVisible();
 await expect(page.getByRole("button",{name:"حفظ ونشر",exact:true})).toHaveCount(0);
 for(const person of [denied,publisher]){
  const context=await playwright.request.newContext({baseURL,extraHTTPHeaders:origin});
  expect((await context.post("/api/admin/login",{data:person})).status()).toBe(200);
  for(const path of [stock,stock+"/manifest",stock+"/locations",original,references,studio,assets,draft+"/video"]){
   expect((await context.get(path)).status()).toBe(403);
  }
  expect((await context.delete(slot)).status()).toBe(403);
  expect((await context.delete(asset)).status()).toBe(403);
  expect((await context.post(draft+"/produce",{headers:{"Content-Type":"application/vnd.atsh-ad-production+json"},data:"{}"})).status()).toBe(403);
  expect((await context.get("/api/admin/studio-video-staging")).status()).toBe(403);
  await context.dispose();
 }
 const deniedBrowser=await page.context().browser()!.newContext({baseURL,viewport:page.viewportSize()??undefined,isMobile:info.project.name.startsWith("mobile"),hasTouch:info.project.name.startsWith("mobile")});
 expect((await deniedBrowser.request.post("/api/admin/login",{headers:origin,data:denied})).status()).toBe(200);
 const deniedPage=await deniedBrowser.newPage();
 await deniedPage.goto("/admin");
 const nav=await openAdminNavigation(deniedPage);
 await expect(nav.getByRole("button",{name:"الاستوديو",exact:true})).toHaveCount(0);
 await closeAdminNavigation(deniedPage);
 await deniedBrowser.close();
 expect((await administrator.get(stock+"/manifest")).status()).toBe(200);
 await administrator.dispose();
});
