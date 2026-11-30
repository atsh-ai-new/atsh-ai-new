import {test,expect} from "@playwright/test";

for(const locale of ["ar","en"] as const){
 test("store gallery replaces Market in the existing homepage slots ("+locale+")",async({page})=>{
  const en=locale==="en",base=en?"/en":"";
  const market={slug:"supermarket",name:en?"Supermarket":"سوبر ماركت",description:"Legacy market",published:true,sectorId:"business",subcategoryId:"retail"};
  const clinic={slug:"eyadaty",name:en?"Clinic":"عيادتي",description:"Clinic demo",published:true,sectorId:"health",subcategoryId:"clinics"};
  await page.route("**/api/site-content/catalog?**",r=>r.fulfill({json:{page:{content:{items:[clinic,market]}}}}));
  await page.route("**/api/site-content/home?**",r=>r.fulfill({json:{page:{content:{featuredSystemSlugs:["eyadaty","supermarket"],packageSystemSlugs:["eyadaty","supermarket"]}}}}));
  await page.route("**/api/catalog",r=>r.fulfill({json:{packages:[],options:[]}}));
  await page.goto(base||"/ar");
  for(const section of ["#packages","#featured-systems"]){
   const grid=page.locator(section+" .package-grid");
   const cards=grid.locator("article.package-card");
   await expect(cards).toHaveCount(2);
   await expect(cards.nth(0).getByRole("heading",{name:clinic.name})).toBeVisible();
   const store=cards.nth(1);
   await expect(store.getByRole("heading",{name:en?"Online stores":"المتاجر الإلكترونية"})).toBeVisible();
   await expect(store.locator(".home-store-metrics")).toContainText("168");
   await expect(store.locator(".home-store-metrics")).toContainText("21");
   await expect(store.locator(".home-store-fields span")).toHaveCount(5);
   await expect(store.locator('img')).toHaveCount(3);
   await expect(store.getByRole("link",{name:en?"Explore all stores →":"استكشف جميع المتاجر ←"})).toHaveAttribute("href",base+"/stores");
   await expect(store.getByRole("link",{name:en?"Try an interactive store →":"جرّب متجرًا تفاعليًا ←"})).toHaveAttribute("href",base+"/stores/fashion-atelier");
   await expect(grid.getByRole("heading",{name:market.name})).toHaveCount(0);
  }
  const store=page.locator("#featured-systems [data-home-store-entrance]");
  await store.scrollIntoViewIfNeeded();
  await expect.poll(()=>store.locator("img").evaluateAll(imgs=>imgs.every(i=>(i as HTMLImageElement).complete&&(i as HTMLImageElement).naturalWidth>0))).toBe(true);
  expect(await store.evaluate(el=>el.scrollWidth<=el.clientWidth+2)).toBe(true);
  await store.getByRole("link",{name:en?"Explore all stores →":"استكشف جميع المتاجر ←"}).click();
  await expect(page).toHaveURL(new RegExp(base+"/stores$"));
  await expect(page.getByRole("heading",{name:en?"Your store. Your identity.":"متجرك. بطابعك."})).toBeVisible();
 });
}
