import {test,expect} from "@playwright/test";
import {randomUUID} from "node:crypto";
import {readFile} from "node:fs/promises";
import {createRequire} from "node:module";
import {selectAdminTab} from "./admin-navigation";

test("registration contact is optional and private, with explicit consent and withdrawal",async({page,context,playwright,baseURL},info)=>{
 test.setTimeout(100000);
 const ownerEmail=process.env.ATSH_TEST_OWNER_EMAIL,ownerPassword=process.env.ATSH_TEST_OWNER_PASSWORD,db=process.env.DATABASE_URL,log=process.env.ATSH_TEST_REGISTRATION_EMAIL_LOG;
 if(!baseURL||new URL(baseURL).hostname!=="127.0.0.1"||!db||new URL(db).hostname!=="127.0.0.1"||!ownerEmail||!ownerPassword||!log)throw Error("Use local disposable application, database and registration email recorder only.");
 const pool=new (createRequire(process.cwd()+"/backend/package.json")("pg").Pool)({connectionString:db});
 const suffix=randomUUID(),plain="plain-"+suffix+"@example.test",noConsent="noconsent-"+suffix+"@example.test",withConsent="contact-"+suffix+"@example.test";
 const password="OnlyTestRegistration2026!";
 const phone="01001234567",normalized="+201001234567";
 const patchURL="/api/customer/auth/contact-preferences";
 const origin={Origin:baseURL};
 const locale=info.project.name.startsWith("mobile")?"ar":"en";
 const t=<T,>(ar:T,en:T)=>locale==="en"?en:ar;
 const externalRequests:string[]=[];
 await context.route(/https:\/\/(wa\.me|m\.me)\//,async route=>{externalRequests.push(route.request().url());await route.abort();});
 try{
  const optional=await page.request.post("/api/customer/auth/register",{headers:origin,data:{name:"No phone",email:plain,password}});
  expect(optional.status()).toBe(202);
  expect((await page.request.get(patchURL)).status()).toBe(401);
  await page.goto(t("/account/register","/en/account/register"),{waitUntil:"domcontentloaded"});
  const hint=page.getByText(t("إضافة وسيلة تواصل اختيارية بتساعدنا نردّ عليك أسرع ونتابع طلبك على القناة اللي تفضّلها.","Adding an optional contact method helps us reply faster and follow up on your request on your preferred channel."),{exact:true});
  await expect(hint).toBeVisible();
  const phoneField=page.getByRole("textbox",{name:t("رقم واتساب (اختياري)","WhatsApp number (optional)"),exact:true});
  const check=page.getByRole("checkbox",{name:t(/أوافق إن ATSH AI/,/I agree to let ATSH AI/)});
  const messenger=page.getByRole("link",{name:t("افتح صفحة الشركة على ماسنجر","Open the company’s Messenger")});
  await expect(messenger).toHaveAttribute("href","https://m.me/61587637301618");
  await expect(check).not.toBeChecked();
  await expect(check).toBeDisabled();
  await expect(phoneField).toBeEnabled();
  await phoneField.fill(phone);
  await expect(check).toBeEnabled();
  const submit=async(email:string)=>{
   await page.getByRole("textbox",{name:t("الاسم","Name"),exact:true}).fill("Fixture Customer");
   await page.getByRole("textbox",{name:t("البريد الإلكتروني","Email address"),exact:true}).fill(email);
   const passwordInput=page.getByLabel(t("كلمة المرور","Password"),{exact:true});
   await passwordInput.fill(password);
   const [response]=await Promise.all([page.waitForResponse(r=>r.url().includes("/api/customer/auth/register")&&r.request().method()==="POST",{timeout:12000}),passwordInput.press("Enter")]);
   expect(response.status()).toBe(202);
   return response.request().postDataJSON();
  };
  expect(await submit(noConsent)).not.toHaveProperty("contactPreference");
  await phoneField.fill("٠١٠٠١٢٣٤٥٦٧");
  await check.check();
  expect((await submit(withConsent)).contactPreference.whatsappConsent).toBe(true);
  const {rows:customers}=await pool.query(`SELECT c.id,c.email,p.whatsapp_number,p.whatsapp_consented_at
    FROM customer_accounts c LEFT JOIN customer_contact_preferences p ON p.customer_account_id=c.id
    WHERE c.email=ANY($1::text[])`,[[plain,noConsent,withConsent]]);
  expect(customers).toHaveLength(3);
  expect(customers.filter((c:{email:string})=>c.email!==withConsent).every((c:{whatsapp_number:string|null})=>c.whatsapp_number===null)).toBe(true);
  const customer=customers.find((c:{email:string})=>c.email===withConsent);
  expect(customer.whatsapp_number).toBe(normalized);
  expect(customer.whatsapp_consented_at).toBeTruthy();
  const duplicate=await page.request.post("/api/customer/auth/register",{headers:origin,data:{name:"Duplicate",email:withConsent,password,contactPreference:{whatsappNumber:"01011234567",whatsappConsent:true}}});
  expect(duplicate.status()).toBe(202);
  const same=await pool.query("SELECT whatsapp_number,whatsapp_consented_at FROM customer_contact_preferences WHERE customer_account_id=$1",[customer.id]);
  expect(same.rows).toEqual([{whatsapp_number:normalized,whatsapp_consented_at:customer.whatsapp_consented_at}]);
  const name="عميل واتساب "+suffix.slice(0,8);
  const {rows:project}=await pool.query(`INSERT INTO customer_journey_projects(customer_name,customer_email,customer_account_id,created_by)
   VALUES($1,$2,$3,$4),($1||' غير مرتبط',$2,NULL,$4) RETURNING id,customer_account_id`,[name,withConsent,customer.id,ownerEmail]);
  const id=project.find((p:{customer_account_id:string|null})=>p.customer_account_id).id,unlinked=project.find((p:{customer_account_id:string|null})=>!p.customer_account_id).id;
  const endpoint="/api/admin/journey/projects/"+id+"/contact-preferences";
  const admin=await playwright.request.newContext({baseURL,extraHTTPHeaders:origin});
  expect((await admin.get(endpoint)).status()).toBe(401);
  expect((await page.request.post("/api/admin/login",{headers:origin,data:{email:ownerEmail,password:ownerPassword}})).status()).toBe(200);
  expect((await(await page.request.get(endpoint)).json()).contact).toBeNull(); // Not visible until email verification.
  const messages=(await readFile(log,"utf8")).trim().split("\n").map(x=>JSON.parse(x));
  expect(messages.filter(mail=>[plain,noConsent,withConsent].includes(mail.to[0].email))).toHaveLength(3);
  const token=new URL(messages.find(mail=>mail.to[0].email===withConsent).textContent.match(/https?:\/\/\S+/)[0]).searchParams.get("token");
  expect((await page.request.post("/api/customer/auth/verify",{headers:origin,data:{token}})).status()).toBe(200);
  expect((await(await page.request.get(patchURL)).json()).contact).toEqual({whatsappNumber:normalized,whatsappConsent:true});
  expect((await(await page.request.get(endpoint)).json()).contact.whatsappNumber).toBe(normalized);
  expect((await(await page.request.get("/api/admin/journey/projects/"+unlinked+"/contact-preferences")).json()).contact).toBeNull();
  expect(await (await page.request.get("/api/admin/journey/projects")).text()).not.toContain(normalized);
  expect(await (await page.request.get("/api/admin/journey/projects/"+id)).text()).not.toContain(normalized);
  expect((await page.request.patch(patchURL,{data:{whatsappConsent:false}})).status()).toBe(403); // Mutation needs same origin.
  expect((await page.request.patch(patchURL,{headers:origin,data:{customerAccountId:customer.id,whatsappConsent:false}})).status()).toBe(400);
  const memberEmail="role-"+suffix+"@example.test";
  const invite=await page.request.post("/api/admin/team",{headers:origin,data:{role:"sales",displayName:"Assigned fixture",email:memberEmail,password}});
  const member=(await invite.json()).member;
  expect((await admin.post("/api/admin/login",{data:{email:memberEmail,password}})).status()).toBe(200);
  expect((await admin.get(endpoint)).status()).toBe(404);
  await pool.query("INSERT INTO customer_journey_tasks(project_id,title,assigned_to,created_by,updated_by) VALUES($1,'Fixture',$2,$3,$3)",[id,member.id,ownerEmail]);
  expect((await(await admin.get(endpoint)).json()).contact.whatsappNumber).toBe(normalized);
  await admin.dispose();
  await page.goto("/admin",{waitUntil:"domcontentloaded"});
  await selectAdminTab(page,"العملاء","طلبات العملاء");
  await page.getByRole("button",{name:new RegExp(name+"(?! غير مرتبط)")}).click();
  await page.getByRole("button",{name:"التفاصيل",exact:true}).click();
  const panel=page.getByRole("region",{name:"وسيلة التواصل الاختيارية للعميل"});
  await panel.getByRole("button",{name:"اعرض وسيلة التواصل"}).click();
  await expect(panel.getByText(normalized,{exact:true})).toBeVisible();
  await expect(panel.getByText("الرقم محفوظ، لكن إرسال واتساب من اللوحة مش متفعّل.")).toBeVisible();
  expect(await panel.getByRole("link").count()).toBe(0);
  const settings=await context.newPage();
  await settings.goto(t("/account/dashboard","/en/account/dashboard"),{waitUntil:"domcontentloaded"});
  const openSettings=settings.getByRole("button",{name:t("تفضيلات التواصل","Contact preferences"),exact:true});
  const dashboardPhone=settings.getByRole("textbox",{name:t("رقم واتساب (اختياري)","WhatsApp number (optional)") });
  await expect(async()=>{
   // Locale bootstrap on a fresh tab can replace the initial dashboard document.
   if(await openSettings.getAttribute("aria-expanded")==="false")await openSettings.click();
   expect(await dashboardPhone.inputValue({timeout:1000})).toBe(normalized);
  }).toPass({timeout:12000});
  await settings.getByRole("checkbox",{name:t(/أوافق إن ATSH AI/,/I agree to let ATSH AI/)}).uncheck();
  await dashboardPhone.press("Enter");
  await expect(settings.getByRole("status").filter({hasText:t("اتشال رقم واتساب واتلغت الموافقة.","WhatsApp number and consent removed.")})).toBeVisible();
  expect((await pool.query("SELECT 1 FROM customer_contact_preferences WHERE customer_account_id=$1",[customer.id])).rowCount).toBe(0);
  expect((await(await page.request.get(endpoint)).json()).contact).toBeNull();
  await page.goto("/admin",{waitUntil:"domcontentloaded"});
  await selectAdminTab(page,"العملاء","طلبات العملاء");
  await page.getByRole("button",{name:new RegExp(name+"(?! غير مرتبط)")}).click();
  await page.getByRole("button",{name:"التفاصيل",exact:true}).click();
  await panel.getByRole("button",{name:"اعرض وسيلة التواصل"}).click();
  await expect(panel.getByText("مفيش موافقة محفوظة على واتساب للطلب ده.")).toBeVisible();
  expect(externalRequests).toHaveLength(0);
 }finally{await pool.end();}
});
