import {expect,test} from "@playwright/test";

test("Studio Characters shows the six native wardrobes in the same category layout",async({page})=>{
 const characters=[
  ["snow","Snow","راجل"],["man","كريم","راجل"],["rain","Rain","ست"],
  ["female","Business Female 01","ست"],["boy","Rocketbox Boy","ولد"],["spring","Spring","بنت"],
 ].map(([id,name,role])=>({id,name,role,viewsNote:"صورة من المجسم",views:[{file:id+"-045.png",label:"زاوية ٤٥°",angle:45}],outfits:[{label:"الطقم الأساسي",status:"جاهز"}],files:[{file:id+".blend",label:"ملف Blender"}],note:"حركة مراجعة",source:"https://example.test",license:"اختبار",autoRenderApproved:false,caireneVoiceId:"egyptian-female"}));
 await page.route("**/api/admin/**",async route=>{
  const {pathname}=new URL(route.request().url());
  if(pathname==="/api/admin/me")return route.fulfill({json:{authenticated:true,email:"owner@example.test",role:"owner",permissions:{}}});
  if(pathname.endsWith("/studio-stockroom/manifest"))return route.fulfill({json:{characters,canRename:false}});
  if(pathname.includes("/studio-stockroom/asset/"))return route.fulfill({contentType:"image/png",body:Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jFxoAAAAASUVORK5CYII=","base64")});
  if(pathname.endsWith("/assets"))return route.fulfill({json:{assets:[{id:"old",name:"قديم",kind:"hero",category:"human",renderReady:true,archived:false}]}});
  return route.fulfill({json:{}});
 });
 await page.goto("/admin");
 await page.getByRole("navigation",{name:"أقسام لوحة الإدارة"}).getByRole("button",{name:"الاستوديو",exact:true}).click();
 await page.getByRole("navigation",{name:"أقسام الاستوديو"}).getByRole("button",{name:"المكتبة",exact:true}).click();
 const categories=page.getByRole("navigation",{name:"فئات المكتبة"});
 await expect(categories.getByRole("button",{name:"شخصيات",exact:true})).toHaveAttribute("aria-pressed","true");
 await expect(categories.getByRole("button",{name:"شخصيات Blender الأصلية",exact:true})).toHaveCount(0);
 const cards=page.getByLabel("بطاقات الشخصيات");
 await expect(cards.getByRole("button")).toHaveCount(6);
 await expect(cards.getByRole("img")).toHaveCount(6);
 await cards.getByRole("button",{name:/Spring/}).click();
 const copy=page.getByRole("article",{name:"دولاب Spring"});
 await copy.getByRole("button",{name:"الملابس",exact:true}).click();
 await expect(copy.getByText("الطقم الأساسي",{exact:true})).toBeVisible();
 await copy.getByRole("button",{name:"الصوت",exact:true}).click();
 await expect(copy.getByText(/الصوت القاهري/)).toBeVisible();
 await expect(page.getByText("قديم",{exact:true})).toHaveCount(0);
});
