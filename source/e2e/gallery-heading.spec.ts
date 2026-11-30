import {test,expect} from "@playwright/test";
import {selectAdminTab} from "./admin-navigation";
for(const locale of ["ar","en"]){
 test("gallery copy reflects published content and hides empty fields "+locale,async({page})=>{
  let content={galleryHeading:"Test gallery "+locale,galleryDescription:"Test description "+locale};
  await page.route("**/api/site-content/home?*",route=>route.fulfill({json:{page:{content}}}));
  await page.goto(locale==="en"?"/en/catalog":"/catalog");
  await expect(page.getByRole("heading",{name:content.galleryHeading,exact:true})).toBeVisible();
  await expect(page.getByText(content.galleryDescription,{exact:true})).toBeVisible();
  content={galleryHeading:"",galleryDescription:""};
  await page.reload();
  await expect(page.getByText("Test gallery "+locale,{exact:true})).toHaveCount(0);
  await expect(page.getByText("Test description "+locale,{exact:true})).toHaveCount(0);
  await expect(page.getByRole("navigation",{name:locale==="en"?"Industry sectors":"القطاعات الرئيسية"})).toBeVisible();
 });
}

test("homepage system controls share one fold and packages remain separate",async({page})=>{
 const systemContent={
  galleryHeading:"عنوان المعرض المحفوظ",galleryDescription:"وصف المعرض المحفوظ",
  featuredSystemsHeading:"عنوان الأنظمة المحفوظ",
  packageSystemSlugs:["market","avocato","","","",""],packageSystemVisibility:[true,true,true,true,true,true],
  featuredSystemSlugs:["eyadaty","","",""],featuredSystemVisibility:[true,true,true,true],
  packagesTitle:"عنوان الباقات المحفوظ"
 };
 const pages=[
  {slug:"home",locale:"ar",is_published:true,content:systemContent},
  {slug:"home",locale:"en",is_published:true,content:{galleryHeading:"Gallery",featuredSystemsHeading:"Featured",packagesTitle:"Packages"}}
 ];
 let saved:Record<string,unknown>|undefined;
 await page.route("**/api/admin/**",async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path==="/api/admin/me")return route.fulfill({json:{email:"owner@example.test",role:"owner",permissions:{products:true,content:true}}});
  if(path==="/api/admin/pages")return route.fulfill({json:{pages}});
  if(path==="/api/admin/page-drafts/home"&&route.request().method()==="PUT"){saved=route.request().postDataJSON().content;return route.fulfill({json:{}});}
  return route.fulfill({json:{}});
 });
 await page.goto("/admin");
 await selectAdminTab(page,"محتوى المنصة","صفحات المنصة");
 const top=page.locator(".cms-edit-cards > details");
 const systems=top.filter({has:page.locator("summary").getByText("الأنظمة",{exact:true})});
 const packages=top.filter({has:page.locator("summary").getByText("الباقات",{exact:true})});
 // Exactly one top-level entry for each group, not four separate system folds.
 await expect(systems).toHaveCount(1);
 await expect(packages).toHaveCount(1);
 for(const title of ["عنوان معرض الأنظمة المخصصة","عنوان الأنظمة المميزة في الرئيسية","الأنظمة بجوار الباقات — ٦ مداخل قابلة للتحكم","الأنظمة المميزة في الرئيسية"]){
  await expect(page.locator(".cms-edit-cards > details > summary").getByText(title,{exact:true})).toHaveCount(0);
 }
 await systems.locator(":scope > summary").click();
 await expect(systems).toHaveAttribute("open","");
 const galleryHeading=systems.locator('section[aria-label="عنوان معرض الأنظمة المخصصة"] label').filter({hasText:"عنوان المعرض"}).locator("textarea");
 await expect(galleryHeading).toHaveValue(systemContent.galleryHeading);
 await expect(systems.getByLabel("عنوان قسم الأنظمة الجاهزة للمعاينة")).toHaveValue(systemContent.featuredSystemsHeading);
 const beside=systems.getByRole("region",{name:"الأنظمة بجوار الباقات — ٦ مداخل قابلة للتحكم"});
 await expect(beside.getByRole("switch")).toHaveCount(6);
 await expect(systems.getByRole("region",{name:"الأنظمة المميزة في الرئيسية",exact:true}).locator("details")).toHaveCount(4);
 await galleryHeading.fill("عنوان جديد");
 await beside.getByRole("switch").first().uncheck();
 await packages.locator(":scope > summary").click();
 await expect(packages.locator("label").filter({hasText:"عنوان الباقات"}).locator("textarea")).toHaveValue(systemContent.packagesTitle);
 await page.getByRole("button",{name:"حفظ المسودة",exact:true}).click();
 await expect.poll(()=>saved).toEqual({...systemContent,galleryHeading:"عنوان جديد",packageSystemVisibility:[false,true,true,true,true,true],packageSystemSlugs:systemContent.packageSystemSlugs});
 await page.getByLabel("لغة المحتوى").selectOption("en");
 await expect(galleryHeading).toHaveValue("Gallery");
 await systems.locator(":scope > summary").click();
 await expect(galleryHeading).toBeVisible();
 await expect(systems.getByRole("region",{name:"الأنظمة بجوار الباقات — ٦ مداخل قابلة للتحكم"})).toHaveCount(0);
});
