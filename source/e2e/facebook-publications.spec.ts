import {test,expect} from "@playwright/test";
import {randomUUID} from "node:crypto";
import {createRequire} from "node:module";
import {readFile} from "node:fs/promises";
import {selectAdminTab} from "./admin-navigation";
const landing="11111111-1111-4111-8111-111111111111";

test("real admin offers preview and explicitly confirmed organic Page post",async({page,playwright,baseURL},info)=>{
 test.setTimeout(55000);
 const email=process.env.ATSH_TEST_OWNER_EMAIL,password=process.env.ATSH_TEST_OWNER_PASSWORD,db=process.env.DATABASE_URL,log=process.env.ATSH_TEST_META_POSTS;
 if(!baseURL||new URL(baseURL).hostname!=="127.0.0.1"||!db||new URL(db).hostname!=="127.0.0.1"||!email||!password||!log)throw Error("Use only disposable local fixtures.");
 const pool=new (createRequire(process.cwd()+"/backend/package.json")("pg").Pool)({connectionString:db});
 const unique=randomUUID().slice(0,8),mobile=info.project.name.startsWith("mobile");
 const origin={Origin:baseURL},root="/api/admin/facebook-publication";
 const owner=await page.request.post("/api/admin/login",{headers:origin,data:{email,password}});expect(owner.status()).toBe(200);
 const posts=async()=>((await readFile(log,"utf8")).trim().split("\n").filter(Boolean).map(line=>JSON.parse(line)));
 const setCopy=async(amount:number)=>pool.query("UPDATE product_ownership_prices SET list_price=$2,discount_percent=20 WHERE scope='package' AND owner_key=$1 AND mode='copy'",[landing,amount]);
 const send=(url:string,p:any)=>page.request.post(url,{headers:origin,data:{confirmed:true,expires:p.expires,signature:p.signature}});
 try{
  const basePosted=(await posts()).length;
  await pool.query("UPDATE packages SET is_published=true,deleted_at=NULL WHERE id=$1",[landing]);
  await page.request.get("/api/catalog");
  await setCopy(25000);
  const {rows:rows}=await pool.query("INSERT INTO packages(name,price,currency,is_custom_quote,is_published) VALUES($1,0,'EGP',true,true),($2,9000,'EGP',false,false),($3,9000,'EGP',false,true) RETURNING id,name",["عرض مخصص "+unique,"باقة مخفية "+unique,"رفض تجريبي "+unique]);
  const [quote,hidden,rejected]=rows;
  const quotePreview=await (await page.request.get(root+"/package/"+quote.id)).json();
  expect(quotePreview.draft.priceText).toBe("اطلب عرض سعر حسب متطلباتك");
  expect(quotePreview.draft.caption).not.toContain("٠ ج.م");
  expect((await page.request.get(root+"/package/"+hidden.id)).status()).toBe(404);
  const packageRef=await (await page.request.get(root+"/package/"+landing)).json();
  expect(packageRef.draft.checkoutUrl).toBe("https://atsh-ai.com/packages/landing/pricing");
  expect(packageRef.draft.priceText).toContain("٢٠٬٠٠٠");
  expect(packageRef.draft.imageUrl).toBe("https://atsh-ai.com/images/atsh-hero.jpg");
  const unauthorized=await playwright.request.newContext({baseURL,extraHTTPHeaders:origin});
  expect((await unauthorized.get(root+"/package/"+landing)).status()).toBe(401);
  const teamEmail="fb-"+unique+"@example.test";
  expect((await page.request.post("/api/admin/team",{headers:origin,data:{role:"admin",displayName:"Test admin",email:teamEmail,password}})).status()).toBe(201);
  expect((await unauthorized.post("/api/admin/login",{data:{email:teamEmail,password}})).status()).toBe(200);
  expect((await unauthorized.get(root+"/package/"+landing)).status()).toBe(403);
  expect((await unauthorized.post(root+"/package/"+landing,{data:{confirmed:true,expires:packageRef.expires,signature:packageRef.signature}})).status()).toBe(403);
  await unauthorized.dispose();
  const sec={id:"professional",name:"مهني",isPublished:true,subcategories:[{id:"legal",name:"قانوني",isPublished:true},{id:"closed",name:"مخفي",isPublished:false}]};
  const systemName="أفوكاتو "+unique;
  const system={slug:"avocato",name:systemName,sectorId:sec.id,subcategoryId:"legal",published:true,archived:false,description:"عرض محلي"};
  const hiddenSystem={...system,slug:"private-test",name:"نظام مخفي",subcategoryId:"closed"};
  await pool.query("UPDATE site_pages SET is_published=true,content=content || $1::jsonb WHERE slug='catalog' AND locale='ar'",[JSON.stringify({items:[system,hiddenSystem],sectors:[sec]})]);
  const sys=await (await page.request.get(root+"/system/avocato")).json();
  expect(sys.draft.previewUrl).toBe("https://atsh-ai.com/ar/catalog/avocato");
  expect(sys.draft.imageUrl).toBe("https://atsh-ai.com/catalog-covers/avocato-high-court.webp");
  expect(sys.draft.caption).toContain("CC BY 3.0");
  expect((await page.request.get(root+"/system/private-test")).status()).toBe(404);
  expect((await page.request.get(root+"/system/commerce-engine")).status()).toBe(404);
  await setCopy(30000);
  expect((await send(root+"/package/"+landing,packageRef)).status()).toBe(409);
  await pool.query("UPDATE site_pages SET content=jsonb_set(content,'{items,0,imageUrl}',to_jsonb($1::text)) WHERE slug='catalog' AND locale='ar'",["https://unknown.invalid/never"]);
  expect((await send(root+"/system/avocato",sys)).status()).toBe(409);
  await pool.query("UPDATE site_pages SET content=jsonb_set(content,'{items,0,imageUrl}','\"\"'::jsonb) WHERE slug='catalog' AND locale='ar'");
  expect(await posts()).toHaveLength(basePosted);

  await page.goto("/admin",{waitUntil:"domcontentloaded"});
  await selectAdminTab(page,"محتوى المنصة","المنتجات");
  await page.getByRole("tab",{name:mobile?"أنظمة مخصصة":"الباقات",exact:true}).click();
  const systemButton=page.locator(".catalog-system-row").filter({hasText:systemName}).getByRole("button",{name:"انشر على فيسبوك"});
  // Select the mapped package by its actual persisted editor rather than relying on card order.
  const packageName=(await pool.query("SELECT name FROM packages WHERE id=$1",[landing])).rows[0].name;
  const pkgButton=page.locator("#unified-package-pricing > .admin-package-editor").filter({has:page.locator("input[value="+JSON.stringify(packageName)+"]")}).getByRole("button",{name:"انشر على فيسبوك"});
  await (mobile?systemButton:pkgButton).press("Enter");
  const dialog=page.getByRole("dialog",{name:/معاينة منشور فيسبوك/});
  await expect(dialog).toBeVisible();
  const publicUrl=mobile?"https://atsh-ai.com/catalog/avocato/pricing":"https://atsh-ai.com/packages/landing/pricing";
  await expect(dialog.getByRole("link",{name:"الرابط الرسمي للشراء والتخصيص"})).toHaveAttribute("href",publicUrl);
  await expect(dialog.getByRole("img")).toHaveAttribute("src",mobile?sys.draft.imageUrl:packageRef.draft.imageUrl);
  await expect(dialog).toContainText(mobile?systemName:"٢٤٬٠٠٠");
  const confirm=dialog.getByRole("button",{name:"أكد النشر على فيسبوك"});
  await expect(confirm).toBeDisabled();
  await dialog.getByRole("checkbox",{name:/أؤكد نشر المعاينة/}).check();
  await confirm.press("Enter");
  await expect(dialog.getByRole("link",{name:"افتح المنشور"})).toHaveAttribute("href",/^https:\/\/www.facebook.com\/61587637301618\/posts\/[0-9]+$/);
  expect((await posts()).slice(basePosted)).toHaveLength(1);
  const selectedUrl=root+(mobile?"/system/avocato":"/package/"+landing);
  const previous=await (await page.request.get(selectedUrl)).json();
  expect(previous.state).toBe("published");
  expect((await send(selectedUrl,previous)).status()).toBe(200);
  expect((await posts()).slice(basePosted)).toHaveLength(1);

  const rejectedUrl=root+"/package/"+rejected.id;
  const rejectDraft=await (await page.request.get(rejectedUrl)).json();
  const pair=await Promise.all([send(rejectedUrl,rejectDraft),send(rejectedUrl,rejectDraft)]);
  expect(pair.map(r=>r.status()).sort()).toEqual([200,202]);
  expect((await (await page.request.get(rejectedUrl)).json()).state).toBe("unconfirmed");
  expect((await posts()).slice(basePosted)).toHaveLength(2);
  if(!mobile){
   for(const mode of ["matching","wrong-photo-page","wrong-story-page","unpublished","photo-read-timeout","post-timeout","unsafe-id","wrong-post-id"]){
    const {rows:[row]}=await pool.query("INSERT INTO packages(name,price,currency,is_custom_quote,is_published) VALUES($1,0,'EGP',true,true) RETURNING id",["اختبار إيصال "+mode+" "+unique]);
    const url=root+"/package/"+row.id;
    const preview=await(await page.request.get(url)).json();
    const before=(await posts()).length;
    const sent=await send(url,preview);
    const matched=mode==="matching",state=matched?"published":"unconfirmed";
    expect(sent.status(),mode).toBe(matched?201:202);
    const body=await sent.json();
    expect(body.state,mode).toBe(state);
    expect(body.photoId).toBeUndefined();
    if(matched)expect(body.postUrl).toMatch(/^https:\/\/www\.facebook\.com\/61587637301618\/posts\/[0-9]+$/);
    else expect(body.postUrl).toBeNull();
    const {rows:[receipt]}=await pool.query("SELECT state,photo_id,post_id FROM facebook_publications WHERE kind='package' AND item_key=$1",[row.id]);
    expect(receipt.state,mode).toBe(state);
    if(["post-timeout","unsafe-id"].includes(mode))expect(receipt.photo_id,mode).toBeNull();
    else expect(receipt.photo_id,mode).toMatch(/^[0-9]+$/);
    if(!matched)expect(receipt.post_id,mode).toBeNull();
    expect((await send(url,preview)).status()).toBe(200);
    expect((await posts()).length,mode).toBe(before+1);
   }
  }
 }finally{await pool.end();}
});
