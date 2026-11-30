import {test,expect} from "@playwright/test";
import {selectAdminTab} from "./admin-navigation";
import {createHash,randomUUID} from "node:crypto";

// Run with a disposable local ATSH database and owner-only stockroom fixture.
const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAIAAAD8GO2jAAAALUlEQVR4nGP852bAQEvARFPTRy0YtWDUglELRi0YtWDUglELRi0YtWDUAioCAC2jAbRyNaSxAAAAAElFTkSuQmCC","base64");
const sha=(data:Buffer)=>createHash("sha256").update(data).digest("hex");
const stockroom="/api/admin/studio-stockroom";
const adminEmail=process.env.STUDIO_REFERENCE_TEST_OWNER_EMAIL;
const password=process.env.STUDIO_REFERENCE_TEST_OWNER_PASSWORD;

test("owner Studio manages private, independent reference angles and outfit drafts",async({page:initialPage,playwright,baseURL},info)=>{
 let page=initialPage;
 const context=page.context();
 test.setTimeout(120000);
 if(!adminEmail||!password||!baseURL||new URL(baseURL).hostname!=="127.0.0.1")throw Error("Use disposable local owner and stockroom fixtures.");
 const origin=baseURL,headers={Origin:origin};
 const login=await page.request.post("/api/admin/login",{headers,data:{email:adminEmail,password}});
 expect(login.ok()).toBeTruthy();
 const character=info.project.name.startsWith("mobile")?"man":"snow";
 const manifestResponse=await page.request.get(stockroom+"/manifest");
 expect(manifestResponse.status()).toBe(200);
 const manifest=await manifestResponse.json();
 expect(manifest.canEditReferences).toBe(true);
 const entry=manifest.characters.find((a:{id:string})=>a.id===character);
 expect(entry.autoRenderApproved).toBe(false);
 const path=stockroom+"/character/"+character+"/references";
 const original=stockroom+"/asset/"+entry.views.find((v:{angle:number})=>v.angle===0).file;
 const originalBytes=await (await page.request.get(original)).body();
 const originalHash=sha(originalBytes);
 const anonymous=await playwright.request.newContext({baseURL,extraHTTPHeaders:headers});
 expect((await anonymous.get(path)).status()).toBe(401);
 expect((await anonymous.put(path+"/0/0",{data:png,headers:{"Content-Type":"image/png"}})).status()).toBe(401);
 await anonymous.dispose();
 const staffEmail="staff-"+randomUUID()+"@example.test";
 const member=await page.request.post("/api/admin/team",{headers,data:{email:staffEmail,displayName:"Test staff",role:"admin",password,permissions:{studio:false,assistant:false}}});
 expect(member.status()).toBe(201);
 const staff=await playwright.request.newContext({baseURL,extraHTTPHeaders:headers});
 expect((await staff.post("/api/admin/login",{data:{email:staffEmail,password}})).ok()).toBeTruthy();
 expect((await staff.get(path)).status()).toBe(403);
 expect((await staff.get(path+"/0/0")).status()).toBe(403);
 expect((await staff.put(path+"/0/0",{data:png,headers:{"Content-Type":"image/png"}})).status()).toBe(403);
 expect((await staff.post(path,{data:{label:"الطقم الخاص"}})).status()).toBe(403);
 expect((await staff.delete(path+"/0/0")).status()).toBe(403);
 await staff.dispose();
 expect((await page.request.put(path+"/0/0",{data:png,headers:{"Content-Type":"image/png"}})).status()).toBe(403); // Missing trusted Origin.
 for(const invalid of [
  {suffix:"0/15",type:"image/png",data:png,status:404},
  {suffix:"0/0",type:"image/svg+xml",data:"<svg/>",status:415},
  {suffix:"0/0",type:"image/png",data:png.subarray(0,33),status:415},
  {suffix:"0/0",type:"image/jpeg",data:png,status:415},
  {suffix:"0/0",type:"image/png",data:Buffer.alloc(5*1024*1024+1),status:413},
 ]){
  const res=await page.request.put(path+"/"+invalid.suffix,{data:invalid.data,headers:{...headers,"Content-Type":invalid.type}});
  expect(res.status()).toBe(invalid.status);
 }
 await page.goto("/admin");
 await selectAdminTab(page,"الاستوديو","الاستوديو");
 await page.getByRole("button",{name:"المكتبة",exact:true}).click();
 await page.getByRole("button",{name:new RegExp("^معاينة "+entry.name)}).click();
 let photos=page.getByRole("region",{name:"صور مرجع الشخصية"});
 let front=photos.getByRole("article",{name:"0° · أمام",exact:true});
 await expect(photos.getByRole("article")).toHaveCount(8);
 const [download]=await Promise.all([page.waitForEvent("download"),front.getByRole("link",{name:"نزّل الصورة الحالية"}).click()]);
 expect(download.suggestedFilename()).toBe(character+"-0-0.png");
 await front.locator("input").setInputFiles({name:"updated.png",mimeType:"image/png",buffer:png});
 await expect(front.getByRole("button",{name:"ارجع للأصل"})).toBeVisible();
 const replaceUrl=await front.getByRole("img").getAttribute("src");
 const file=await page.request.get(replaceUrl!);
 expect(file.headers()["content-type"]).toContain("image/webp");
 expect(file.headers()["cache-control"]).toContain("no-store");
 expect(file.headers()["x-content-type-options"]).toBe("nosniff");
 const revisionHash=sha(await file.body());
 expect(revisionHash).not.toBe(originalHash);
 expect(sha(await(await page.request.get(original)).body())).toBe(originalHash);
 await page.close();
 page=await context.newPage();
 await page.goto("/admin",{waitUntil:"domcontentloaded"});
 await selectAdminTab(page,"الاستوديو","الاستوديو");
 await page.getByRole("button",{name:"المكتبة",exact:true}).click();
 await page.getByRole("button",{name:new RegExp("^معاينة "+entry.name)}).click();
 photos=page.getByRole("region",{name:"صور مرجع الشخصية"});
 front=photos.getByRole("article",{name:"0° · أمام",exact:true});
 await expect(front.getByRole("img")).toHaveAttribute("src",replaceUrl!);
 const card=page.getByRole("img",{name:"معاينة "+entry.name,exact:true});
 await expect(card).toHaveAttribute("src",replaceUrl!);
 await page.getByRole("navigation",{name:"أقسام دولاب الشخصية"}).getByRole("button",{name:"الملابس",exact:true}).click();
 await photos.getByRole("button",{name:"أضف طقم لبس بالصور"}).click();
 const outfitName="لبس التصوير "+(info.project.name.startsWith("mobile")?"موبايل":"كمبيوتر");
 await photos.getByRole("textbox",{name:"اسم الطقم"}).fill(outfitName);
 await photos.getByRole("button",{name:"احفظ الطقم"}).click();
 await expect(photos).toContainText("0 من ٨ صور");
 await expect(photos.getByRole("article")).toHaveCount(8);
 let angle=photos.getByRole("article",{name:"90° · جانب",exact:true});
 await angle.locator("input").setInputFiles({name:"outfit.png",mimeType:"image/png",buffer:png});
 await expect(photos).toContainText("1 من ٨ صور");
 await expect(photos).toContainText("مسودة غير مكتملة");
 await expect(front).toContainText("لسه مفيش صورة للطقم");
 expect(sha(await(await page.request.get(replaceUrl!)).body())).toBe(revisionHash);
 await page.close();
 page=await context.newPage();
 await page.goto("/admin",{waitUntil:"domcontentloaded"});
 await selectAdminTab(page,"الاستوديو","الاستوديو");
 await page.getByRole("button",{name:"المكتبة",exact:true}).click();
 await page.getByRole("button",{name:new RegExp("^معاينة "+entry.name)}).click();
 photos=page.getByRole("region",{name:"صور مرجع الشخصية"});
 front=photos.getByRole("article",{name:"0° · أمام",exact:true});
 await page.getByRole("navigation",{name:"أقسام دولاب الشخصية"}).getByRole("button",{name:"الملابس",exact:true}).click();
 await photos.getByRole("combobox",{name:"طقم صور المرجع"}).selectOption({label:outfitName});
 angle=photos.getByRole("article",{name:"90° · جانب",exact:true});
 await expect(angle.getByRole("img")).toBeVisible();
 await expect(photos).toContainText("1 من ٨ صور");
 await page.getByRole("navigation",{name:"أقسام دولاب الشخصية"}).getByRole("button",{name:"الزوايا",exact:true}).click();
 await front.getByRole("button",{name:"ارجع للأصل"}).click();
 await expect(front.getByRole("img")).toHaveAttribute("src",original);
 expect((await page.request.get(replaceUrl!)).status()).toBe(404);
 expect(sha(await(await page.request.get(original)).body())).toBe(originalHash);
 expect((await (await page.request.get(stockroom+"/manifest")).json()).characters.find((a:{id:string})=>a.id===character).files).toEqual(entry.files);
 const cameraOnly=manifest.characters.find((a:{id:string;views:[]})=>a.id==="spring"&&a.views.length===0);
 if(cameraOnly){
  await page.getByRole("button",{name:/^المعاينة داخل Blender/}).filter({hasText:cameraOnly.name}).click();
  await expect(photos.getByRole("article")).toHaveCount(8);
  await expect(photos.getByText("مفيش صورة أصلية محفوظة للزاوية دي.",{exact:true})).toHaveCount(8);
  await expect(photos.getByRole("link",{name:"نزّل الصورة الحالية"})).toHaveCount(0);
 }
 const dimensions=await photos.evaluate(section=>{
  const root=document.documentElement;
  const current={document:root.scrollWidth,content:section.scrollWidth,layout:section.clientWidth};
  const previous=section.style.display;
  section.style.display="none";
  const withoutReferences=root.scrollWidth;
  section.style.display=previous;
  return {...current,withoutReferences};
 });
 expect(dimensions.content).toBeLessThanOrEqual(dimensions.layout+1);
 expect(dimensions.document).toBeLessThanOrEqual(dimensions.withoutReferences+1);
});
