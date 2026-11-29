import {expect,type Page} from "@playwright/test";

const label="أقسام لوحة الإدارة";
const drawer=(page:Page)=>page.getByRole("dialog",{name:label,exact:true});

export async function openAdminNavigation(page:Page) {
 await expect(page.locator(".admin-main")).toBeVisible();
 const trigger=page.getByRole("button",{name:"فتح أقسام لوحة الإدارة",exact:true});
 if(await trigger.isVisible()){
  const panel=drawer(page);
  if(!await panel.isVisible())await trigger.click();
  await expect(panel).toBeVisible();
  return panel.getByRole("navigation",{name:label,exact:true});
 }
 return page.locator(".admin-sidebar").getByRole("navigation",{name:label,exact:true});
}

export async function closeAdminNavigation(page:Page) {
 const panel=drawer(page);
 if(await panel.isVisible()){
  await panel.getByRole("button",{name:"إغلاق أقسام لوحة الإدارة",exact:true}).click();
  await expect(panel).toBeHidden();
 }
}

export async function selectAdminTab(page:Page,section:string,child?:string|RegExp) {
 const nav=await openAdminNavigation(page);
 // A group and its first child can share a name. Select only a top-level button here.
 const group=nav.locator(":scope > div > button").and(nav.getByRole("button",{name:section,exact:true}));
 if(child){
  if(await group.getAttribute("aria-expanded")!=="true")await group.click();
  const id=await group.getAttribute("aria-controls");
  await nav.locator("[id="+JSON.stringify(id)+"]").getByRole("button",{name:child,exact:typeof child==="string"}).click();
 }else await group.click();
}
