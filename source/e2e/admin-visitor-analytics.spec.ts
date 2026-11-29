import {expect,test} from "@playwright/test";
import { openAdminNavigation,closeAdminNavigation } from "./admin-navigation";

test("owner journey displays assistant milestones before generic result formatting",async({page})=>{
 const created="2026-11-28T18:00:00Z";
 const visitId="94d92380-faf4-4ced-98ba-688f4831c7f9";
 const visitorId="949bd974-9a98-48c5-a8ee-d3b70f2b7f78";
 const labels=["assistant_open","assistant_message_sent","assistant_gpt_replied","assistant_saved_replied","assistant_fallback","domain_check_http_ok","order_network_error","unrecognized_result"];
 const events=labels.map(label=>({path:"/ar",kind:"result",label,created_at:created}));
 const journey={
  visit_id:visitId,visitor_id:visitorId,started:created,last_seen:created,active_seconds:32,interactions:1,pages:1,
  device:"mobile",source:"Direct",online:false,visit_type:"returning",
  page_times:[{path:"/ar",entered:created,seconds:32,opens:1}],
  last_action:events[4],
 };
 let detailRequested=false;
 await page.route("**/api/admin/**",async route=>{
  const url=new URL(route.request().url());
  if(url.pathname==="/api/admin/me")return route.fulfill({json:{authenticated:true,email:"owner@example.test",role:"owner",permissions:{}}});
  if(url.pathname==="/api/admin/visitor-analytics"){
   const detail=url.searchParams.get("journeyDetail")===visitId;
   detailRequested ||= detail;
   return route.fulfill({json:{online:2,daily:8,monthly:23,total:49,week:[],pages:[],sources:[],devices:[],
    journeyPagination:{page:1,matched:1,pageSize:20,snapshot:created},
    journeys:[{...journey,events:detail?events:null}]}});
  }
  return route.fulfill({json:{}});
 });
 await page.route("**/api/visitor/monthly-count",route=>route.fulfill({json:{daily:8,monthly:23}}));
 await page.goto("/admin");
 const nav=await openAdminNavigation(page);
 const overviewGroup=nav.locator(":scope > div > button").and(nav.getByRole("button",{name:"نظرة عامة",exact:true}));
 await expect(overviewGroup).toHaveText(/نظرة عامة/);
 await expect(overviewGroup).toHaveAttribute("aria-expanded","true");
 const overviewLinks=nav.locator("[id="+JSON.stringify(await overviewGroup.getAttribute("aria-controls"))+"]");
 const analytics=overviewLinks.getByRole("button",{name:"تحليل الزوار",exact:true});
 await expect(nav.getByRole("button",{name:"تحليل الزوار",exact:true})).toHaveCount(1);
 await analytics.click();
 await openAdminNavigation(page);
 await expect(analytics).toHaveAttribute("aria-current","page");
 await expect(overviewGroup).toHaveAttribute("aria-expanded","true");
 await closeAdminNavigation(page);
 await expect(page.locator(".admin-stat").filter({hasText:"زوار اليوم"}).locator("strong")).toHaveText("8");
 await page.getByRole("button",{name:/زائر 949bd974/}).click();
 const section=page.getByRole("heading",{name:"رحلة الزائر 949bd974"}).locator("..");
 await expect(section.getByText("آخر خطوة مرصودة:",{exact:true}).locator("..")).toContainText("عرض المساعد ردًّا إرشاديًا بدل GPT");
 expect(detailRequested).toBe(true);
 for(const label of ["فتح المساعد","أرسل رسالة للمساعد","تلقى ردًّا من GPT","تلقى ردًّا محفوظًا","عرض المساعد ردًّا إرشاديًا بدل GPT","فحص توفر الدومين · الخادم ردّ بنجاح","تكوين الطلب · خطأ اتصال","نتيجة إجراء"]){
  await expect(section.getByText(label,{exact:true})).toHaveCount(1);
 }
});

test("admin exposes the mobile drawer without changing desktop navigation",async({page})=>{
 await page.route("**/api/admin/**",route=>route.fulfill({json:new URL(route.request().url()).pathname==="/api/admin/me"?{email:"owner@example.test",role:"owner",permissions:{}}:{}}));
 await page.goto("/admin");
 await expect(page.locator(".admin-main h1")).toHaveText("نظرة عامة");
 const mobile=(page.viewportSize()?.width??1280)<=640;
 const toggle=page.getByRole("button",{name:"فتح أقسام لوحة الإدارة",exact:true});
 if(!mobile){
  await expect(toggle).toBeHidden();
  await expect(page.locator(".admin-sidebar")).toBeVisible();
  return;
 }
 await expect(toggle).toBeVisible();
 await expect(page.locator(".admin-sidebar")).toBeHidden();
 const nav=await openAdminNavigation(page);
 const panel=page.getByRole("dialog",{name:"أقسام لوحة الإدارة",exact:true});
 await expect(panel.getByRole("button",{name:"إغلاق أقسام لوحة الإدارة",exact:true})).toBeFocused();
 await nav.getByRole("button",{name:"العملاء",exact:true}).click();
 await expect(page.locator(".admin-main h1")).toHaveText("نظرة عامة");
 await nav.getByRole("button",{name:"طلبات العملاء",exact:true}).click();
 await expect(panel).toBeHidden();
 await expect(toggle).toBeFocused();
 await expect(page.locator(".admin-main h1")).toHaveText("طلبات العملاء");
 await openAdminNavigation(page);
 await page.keyboard.press("Escape");
 await expect(panel).toBeHidden();
 await openAdminNavigation(page);
 await page.mouse.click(10,30);
 await expect(panel).toBeHidden();
});
