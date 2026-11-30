import {test,expect} from "@playwright/test";

for(const locale of ["ar","en"] as const){
 test("published market slot is replaced in place ("+locale+")",async({page})=>{
  const en=locale==="en",base=en?"/en":"";
  const market={slug:"market",name:en?"Market":"ماركت",description:"Multi-vendor market",published:true,sectorId:"business",subcategoryId:"retail"};
  const lawyer={slug:"avocato",name:en?"Lawyer":"محامي",description:"Lawyer demo",published:true,sectorId:"professional",subcategoryId:"legal"};
  const clinic={slug:"eyadaty",name:en?"Clinic with a long custom title for testing":"عيادتي بعنوان طويل مخصص للاختبار",description:"Clinic demo. ".repeat(80),published:true,ownershipPrices:{copy:{price:38900,list_price:48900,discount_percent:20}},sectorId:"health",subcategoryId:"clinics"};
  await page.route("**/api/site-content/catalog?**",r=>r.fulfill({json:{page:{content:{items:[clinic,market,lawyer]}}}}));
  await page.route("**/api/site-content/home?**",r=>r.fulfill({json:{page:{content:{featuredSystemSlugs:["eyadaty"],packageSystemSlugs:["market","avocato"]}}}}));
  const pkg=(id:string,name:string)=>({id,name,tagline:name,description:name,price:5000,currency:"EGP",features:[],is_featured:false,is_custom_quote:false});
  await page.route("**/api/catalog",r=>r.fulfill({json:{packages:[pkg("11111111-1111-4111-8111-111111111111","Landing"),pkg("22222222-2222-4222-8222-222222222222","Multi")],options:[]}}));
  await page.goto(base||"/ar");
  const cards=page.locator("#packages .package-grid article.package-card");
  await expect(cards).toHaveCount(4);
  const store=cards.nth(2);
  await expect(store.getByRole("heading",{name:en?"Online stores":"المتاجر الإلكترونية"})).toBeVisible();
  await expect(cards.nth(3).getByRole("heading",{name:lawyer.name})).toBeVisible();
  await expect(page.locator("#featured-systems").getByRole("heading",{name:clinic.name})).toBeVisible();
  // A much longer CMS description and the adjacent rich commerce card must not change
  // the height of a regular offer. Run in both desktop and mobile projects.
  const lawyerCard=page.locator('[data-home-system-card="avocato"]');
  const clinicCard=page.locator('[data-home-system-card="eyadaty"]');
  await page.evaluate(()=>document.fonts.ready);
  await expect.poll(async()=>Math.abs((await lawyerCard.boundingBox())!.height-(await clinicCard.boundingBox())!.height)).toBeLessThanOrEqual(1);
  await expect(lawyerCard.locator(".home-system-card-credit")).toBeAttached();
  await expect(clinicCard.locator(".home-system-card-description")).toHaveAttribute("title",clinic.description);
  await expect(clinicCard.locator(".addon-discount-badge")).toBeVisible();
  await expect(page.locator("[data-home-store-entrance]")).toHaveCount(1);
  await expect(store.locator(".home-store-metrics")).toContainText("168");
  await expect(store.locator(".home-store-metrics")).toContainText("21");
  await expect(store.locator(".home-store-fields span")).toHaveCount(5);
  await expect(store.locator("img")).toHaveCount(3);
  await expect(store.getByRole("link",{name:en?"Explore all stores →":"استكشف جميع المتاجر ←"})).toHaveAttribute("href",base+"/stores");
  await expect(store.getByRole("link",{name:en?"Try an interactive store →":"جرّب متجرًا تفاعليًا ←"})).toHaveAttribute("href",base+"/stores/fashion-atelier");
  await expect(cards.getByRole("heading",{name:market.name,exact:true})).toHaveCount(0);
  await store.scrollIntoViewIfNeeded();
  await expect.poll(()=>store.locator("img").evaluateAll(imgs=>imgs.every(i=>(i as HTMLImageElement).complete&&(i as HTMLImageElement).naturalWidth>0))).toBe(true);
  await store.getByRole("link",{name:en?"Explore all stores →":"استكشف جميع المتاجر ←"}).click();
  await expect(page).toHaveURL(new RegExp(base+"/stores$"));
  await expect(page.getByRole("heading",{name:en?"Your store. Your identity.":"متجرك. بطابعك."})).toBeVisible();
  const covers=page.locator(".cl-card [data-store-cover]");
  await expect(covers).toHaveCount(12);
  expect(new Set(await covers.evaluateAll(els=>els.map(el=>el.getAttribute("data-store-cover")))).size).toBe(12);
  await page.getByRole("button",{name:en?"Fashion":"ملابس وأزياء",exact:true}).click();
  await expect(covers).toHaveCount(8);
  expect(new Set(await covers.evaluateAll(els=>els.map(el=>el.getAttribute("data-store-cover")))).size).toBe(8);
  const canvas=page.locator(".cl-card [data-theme-preview='fashion-canvas']");
  const key=await canvas.locator("[data-store-cover]").getAttribute("data-store-cover");
  await page.locator(".cl-card a[href='"+base+"/stores/fashion-canvas']").first().click();
  await expect(page.locator(".cd-hero-art [data-store-cover]")).toHaveAttribute("data-store-cover",key!);
 });
}

test("six homepage system slots stay visible alongside four packages and honor admin flags",async({page})=>{
 const item=(slug:string,name:string)=>({slug,name,description:name,published:true,sectorId:"business",subcategoryId:"retail",features:["Feature A","Feature B"],modules:["Dashboard","Orders"]});
 const items=[item("market","Market"),item("supermarket","Supermarket"),item("taalm","Learning"),item("madrsty","School"),item("mkawel","Contracting"),item("emtsal","Compliance"),item("wnsh","Roadside")];
 const slugs=items.slice(0,6).map(x=>x.slug);
 await page.route("**/api/site-content/catalog?**",r=>r.fulfill({json:{page:{content:{items}}}}));
 await page.route("**/api/site-content/home?**",r=>r.fulfill({json:{page:{content:{featuredSystemSlugs:["wnsh"],packageSystemSlugs:slugs,packageSystemVisibility:[true,true,false,true,true,true]}}}}));
 const pkg=(id:string)=>({id,name:id,tagline:"Package",description:"Package",price:5000,currency:"EGP",features:[],is_featured:false,is_custom_quote:false});
 await page.route("**/api/catalog",r=>r.fulfill({json:{packages:["11111111-1111-4111-8111-111111111111","22222222-2222-4222-8222-222222222222","33333333-3333-4333-8333-333333333333","44444444-4444-4444-8444-444444444444"].map(pkg),options:[]}}));
 await page.goto("/ar");
 const grid=page.locator("#packages .package-grid");
 await expect(grid.locator("[data-home-store-entrance]")).toHaveCount(1);
 await expect(grid.locator("[data-home-package-system]")).toHaveCount(4);
 await expect(grid.locator("[data-home-package-system='taalm']")).toHaveCount(0);
 await expect(grid.locator("[data-home-package-system='emtsal']")).toHaveCount(1);
 const added=grid.locator("[data-home-package-system='emtsal']");
 const standard=page.locator("#featured-systems [data-home-system-card='wnsh']");
 await expect(added).toHaveClass(/home-system-card/);
 await expect(standard).toHaveClass(/home-system-card/);
 for(const card of [added,standard]){
  await expect(card.locator(".home-system-card-cover")).toHaveCount(1);
  await expect(card.locator(".home-system-card-description")).toHaveCount(1);
  await expect(card.locator(".home-system-card-price")).toHaveCount(1);
  await expect(card.getByText("Feature A",{exact:true})).toHaveCount(0);
  await expect(card.locator(".package-cta")).toHaveCount(2);
 }
});
