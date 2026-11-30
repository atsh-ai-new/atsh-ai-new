import {expect,test} from "@playwright/test";
import {selectAdminTab} from "./admin-navigation";
import {studioCairoVoiceIds} from "../src/app/admin/cartoon-plan";
import type {CartoonPlan} from "../src/app/admin/cartoon-plan";

const prefix="/api/admin/content-studio";
const pictures=[
 "iVBORw0KGgoAAAANSUhEUgAAAAwAAAAICAIAAABChommAAAAFUlEQVR4nGO8I2LDQAgwEVQx7BUBAGOfATwVYFgxAAAAAElFTkSuQmCC",
 "iVBORw0KGgoAAAANSUhEUgAAAAwAAAAICAIAAABChommAAAAFElEQVR4nGNkaGhgIASYCKoY9ooAL/cBEDR+AwkAAAAASUVORK5CYII=",
 "iVBORw0KGgoAAAANSUhEUgAAAAwAAAAICAIAAABChommAAAAFElEQVR4nGP8/5+BIGAirGS4KwIAVTkCDuMGFAIAAAAASUVORK5CYII=",
].map(picture=>Buffer.from(picture,"base64"));
test("Studio photo ads: manual + idea routes, independent cards, private draft and gated production",async({page})=>{
 const id="16f2f785-985d-4b20-bc01-0cd1d07fa8b6";
 let manualWrites=0, renderWrites=0, allowed=false, savedPlan:CartoonPlan|null=null;
 const draft=()=>({id,title:savedPlan?.title,status:"draft",production_plan:savedPlan,renderer:"layers-v1",studioSaved:true,has_video:false,brief_markdown:"صور خاصة"});
 await page.route("**/api/admin/**",async route=>{
  const req=route.request(), f=new URL(req.url()).pathname;
  if(f==="/api/admin/me")return route.fulfill({json:{authenticated:true,email:"owner@example.test",role:"owner",permissions:{}}});
  if(f===prefix+"/status")return route.fulfill({json:{studioWorkspace:true,studioEditorial:true}});
  if(f===prefix+"/layered/status")return route.fulfill({json:{configured:true,online:true,pictureAds:allowed}});
  if(f===prefix+"/voices")return route.fulfill({json:{voices:studioCairoVoiceIds.map(id=>({id,available:true,verified:true}))}});
  if(f===prefix+"/manual"&&req.method()==="POST"){
   manualWrites++;savedPlan=req.postDataJSON().productionPlan;
   return route.fulfill({status:201,json:{draft:draft()}});
  }
  if(f===prefix+"/"+id&&req.method()==="GET")return route.fulfill({json:{draft:draft()}});
  if(f===prefix+"/"+id+"/layered"){renderWrites++;return route.fulfill({status:202,json:{status:"generating"}});}
  if(f===prefix)return route.fulfill({json:{drafts:savedPlan?[draft()]:[]}});
  return route.fulfill({json:{}});
 });
 await page.goto("/admin");
 await selectAdminTab(page,"الاستوديو","الاستوديو");
 const nav=page.getByRole("navigation",{name:"مساحة المشروع"});
 await expect(nav.getByRole("button",{name:"إنشاء إعلان",exact:true})).toBeVisible();
 await nav.getByRole("button",{name:"إعلان بالصور",exact:true}).click();
 await page.getByRole("button",{name:"كمّل من غير المساعد",exact:true}).click();
 let editor=page.getByRole("region",{name:"محرر إعلان بالصور"});
 await expect(editor.getByLabel("نص التعليق الصوتي",{exact:true})).toHaveValue("");
 await expect(editor.getByLabel("صوت التعليق القاهري").locator("option")).toHaveCount(6);
 await expect(editor.getByText("بطاقة دائرية",{exact:true})).toBeVisible();
 await editor.getByLabel("اسم إعلان الصور").fill("صور المتجر");
 await editor.getByLabel("صوت التعليق القاهري").selectOption("egyptian-female-2");
 await editor.getByLabel("نص التعليق الصوتي",{exact:true}).fill("النص اللي كتبته بنفسي.");
 await editor.locator('input[type=file]').first().setInputFiles({name:"my-photo.png",mimeType:"image/png",buffer:pictures[0]});
 await expect(editor.getByLabel("استبدل الصورة")).toBeVisible();
 await editor.getByRole("button",{name:"بطاقة دائرية",exact:true}).click();
 await editor.getByLabel("حركة الدخول").selectOption("slide");
 const before=await editor.locator("img").first().getAttribute("src");
 await page.getByRole("button",{name:"مساعد الفكرة أو إكمال يدوي"}).click();
 await page.getByRole("button",{name:"مساعد الفكرة",exact:true}).click();
 await page.getByLabel("فكرة الإعلان باختصار").fill("إدارة الطلبات");
 await page.getByRole("button",{name:"إنشاء",exact:true}).click();
 editor=page.getByRole("region",{name:"محرر إعلان بالصور"});
 const cards=editor.getByRole("article",{name:/بطاقة الصورة/});
 await expect(cards).toHaveCount(3);
 await expect(cards.first().getByLabel("نص التعليق الصوتي")).toHaveValue("النص اللي كتبته بنفسي.");
 await expect(cards.first().locator("img").first()).toHaveAttribute("src",before!);
 await expect(cards.first().getByRole("button",{name:"بطاقة دائرية",exact:true})).toHaveAttribute("aria-pressed","true");
 await expect(cards.nth(1).getByLabel("نص التعليق الصوتي")).not.toHaveValue("");
 await expect(cards.nth(1).getByLabel("مدة البطاقة المطلوبة")).toHaveValue(/^[3-8]$/);
 await expect(cards.nth(1).getByLabel("حركة الدخول")).toHaveValue("fade");
 for(let i=1;i<3;i++){
  await cards.nth(i).locator('input[type=file]').setInputFiles({name:"my-other-photo.png",mimeType:"image/png",buffer:pictures[i]});
  await expect(cards.nth(i).getByLabel("استبدل الصورة")).toBeVisible();
 }
 const second=await cards.nth(1).locator("img").first().getAttribute("src");
 expect(before).not.toBe(second);
 await cards.nth(1).getByRole("button",{name:"تقديم البطاقة 2"}).click();
 await expect(cards.first().locator("img").first()).toHaveAttribute("src",second!);
 await expect(cards.nth(1).locator("img").first()).toHaveAttribute("src",before!);
 await expect(cards.nth(1).getByLabel("نص التعليق الصوتي")).toHaveValue("النص اللي كتبته بنفسي.");
 await page.getByRole("button",{name:"حفظ مسودة",exact:true}).click();
 await expect(page.getByRole("status").filter({hasText:"تم حفظ المشروع بطلبك."})).toBeVisible();
 expect(manualWrites).toBe(1);expect(renderWrites).toBe(0);
 const captured=savedPlan as CartoonPlan|null;
 expect(captured?.animation.pictureAd).toBe(true);
 expect(captured?.animation.cast[0].voice.voiceId).toBe("egyptian-female-2");
 expect(captured?.animation.shots[1].placements).toEqual([]);
 expect(captured?.animation.shots[1].artwork).toMatchObject({layout:"circle",entrance:"slide"});
 await nav.getByRole("button",{name:"المشروعات المحفوظة",exact:true}).click();
 await page.getByRole("button",{name:"فتح المشروع",exact:true}).click();
 await expect(editor).toBeVisible();
 await page.getByRole("button",{name:"التالي",exact:true}).click();
 await expect(page.getByRole("heading",{name:"راجع إعلان الصور قبل الإنتاج"})).toBeVisible();
 await expect(page.getByRole("button",{name:"إنتاج",exact:true})).toBeDisabled();
 expect(renderWrites).toBe(0);
 allowed=true;
 await page.reload();
 await selectAdminTab(page,"الاستوديو","الاستوديو");
 await page.getByRole("button",{name:"فتح المشروع",exact:true}).click();
 await expect(editor).toBeVisible();
 await expect(cards.first().locator("img").first()).toHaveAttribute("src",second!);
 await expect(cards.nth(1).locator("img").first()).toHaveAttribute("src",before!);
 await page.getByRole("button",{name:"التالي",exact:true}).click();
 await expect(page.getByRole("button",{name:"إنتاج",exact:true})).toBeEnabled();
 expect(renderWrites).toBe(0);
});
