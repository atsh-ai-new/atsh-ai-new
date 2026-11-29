import {test,expect} from "@playwright/test";
import {createRequire} from "node:module";
import {randomUUID} from "node:crypto";
import {readFile} from "node:fs/promises";
import {selectAdminTab} from "./admin-navigation";

test("one real conversation drafts eligible channels and sends only confirmed channels",async({page,playwright,baseURL},info)=>{
 test.setTimeout(65000);
 const ownerEmail=process.env.ATSH_TEST_OWNER_EMAIL,ownerPassword=process.env.ATSH_TEST_OWNER_PASSWORD,db=process.env.DATABASE_URL,log=process.env.ATSH_TEST_BREVO_OUTPUT;
 if(!baseURL||new URL(baseURL).hostname!=="127.0.0.1"||!db||new URL(db).hostname!=="127.0.0.1"||!ownerEmail||!ownerPassword||!log)throw Error("Use only disposable app, local database and fake test provider.");
 const require=createRequire(process.cwd()+"/backend/package.json");
 const pool=new (require("pg").Pool)({connectionString:db});
 const nonce=randomUUID(),recipient="unified-"+nonce+"@example.test",password="UnifiedFixture2026!";
 const tab=info.project.name.startsWith("mobile")?"المشاريع":"طلبات العملاء",paid=tab==="المشاريع";
 const profile=paid?"support":"sales",profileName="ATSH AI | "+(paid?"الدعم":"المبيعات"),from=profile+"@atsh-ai.com";
 const name="عميل قنوات "+nonce.slice(0,8),origin={Origin:baseURL};
 const provider=async()=>((await readFile(log,"utf8")).trim().split("\n").filter(Boolean).map(x=>JSON.parse(x)))
  .filter(mail=>mail.to.some((x:{email:string})=>x.email===recipient));
 const owner=await page.request.post("/api/admin/login",{headers:origin,data:{email:ownerEmail,password:ownerPassword}});
 expect(owner.status()).toBe(200);
 try{
  const hash=await require("bcryptjs").hash(password,8);
  const {rows:account}=await pool.query("INSERT INTO customer_accounts(name,email,password_hash,email_verified_at) VALUES($1,$2,$3,now()) RETURNING id",[name,recipient,hash]);
  const accountId=account[0].id;
  const {rows:projects}=await pool.query(`INSERT INTO customer_journey_projects(customer_name,customer_email,customer_account_id,created_by,customer_approved_at,admin_approved_at)
   VALUES($1,$2,$3,$4,CASE WHEN $5 THEN now() END,CASE WHEN $5 THEN now() END) RETURNING id`,[name,recipient,accountId,ownerEmail,paid]);
  const id=projects[0].id;
  const {rows:drafts}=await pool.query("INSERT INTO customer_project_drafts(customer_id,title,linked_journey_id) VALUES($1,$2,$3) RETURNING id",[accountId,name,id]);
  await pool.query("INSERT INTO customer_contact_preferences(customer_account_id,whatsapp_number) VALUES($1,'+201001234567')",[accountId]);
  const {rows:quotes}=await pool.query("INSERT INTO commercial_quotes(customer_email,status,items,total_piasters) VALUES($1,'accepted','[]',10000),($1,'accepted','[]',10000) RETURNING id",[recipient]);
  const quote=quotes[0].id,unrelated=quotes[1].id;
  await pool.query("INSERT INTO customer_contracts(quote_id,body_snapshot,status) VALUES($1,'Fixture','signed'),($2,'Fixture','signed')",[quote,unrelated]);
  await pool.query("INSERT INTO commercial_custom_quote_links(quote_id,draft_id,project_id,customer_account_id) VALUES($1,$2,$3,$4)",[quote,drafts[0].id,id,accountId]);
  const {rows:invoices}=await pool.query("INSERT INTO commercial_invoices(quote_id,amount_piasters,status,verified_paid_piasters) VALUES($1,4000,'part_paid',1000),($1,6000,'unpaid',0),($2,10000,'paid',10000) RETURNING id",[quote,unrelated]);
  const [first,second,other]=invoices.map(x=>x.id);
  async function ledger(invoice:string,amount:number,channel="manual_verified"){
   await pool.query("INSERT INTO commercial_invoice_payments(invoice_id,amount_piasters,paid_at,provider,provider_reference,recorded_by) VALUES($1,$2,now(),$3,$4,$5)",[invoice,amount,channel,randomUUID(),ownerEmail]);
  }
  await ledger(first,1000);await ledger(other,10000);
  const base="/api/admin/journey/projects/"+id, menuPath=base+"/message-channels",sendPath=base+"/message-dispatch";
  const menu=async()=>await(await page.request.get(menuPath)).json();
  const by=(data:any,id:string)=>data.channels.find((c:any)=>c.id===id);
  const selection=(data:any,ids:string[],body:string,requestId=randomUUID())=>({
   id:requestId,body,issuedAt:data.issuedAt,channels:ids.map(id=>({id,confirmation:by(data,id).confirmation??"a".repeat(64)}))
  });
  const dispatch=(data:unknown)=>page.request.post(sendPath,{headers:origin,data});
  const before=await menu();
  expect(by(before,"email").sender.id).toBe("sales"); // Partial and this email's unrelated paid quote aren't enough.
  expect(by(before,"inApp").available).toBe(true);
  expect(by(before,"whatsapp").available).toBe(false);
  expect(by(before,"messenger").available).toBe(false);
  expect(JSON.stringify(before)).not.toContain("201001234567");
  expect((await dispatch(selection(before,["whatsapp"],"ممنوع"))).status()).toBe(400);
  const anonymous=await playwright.request.newContext({baseURL,extraHTTPHeaders:origin});
  expect((await anonymous.get(menuPath)).status()).toBe(401);
  expect((await anonymous.post(sendPath,{data:selection(before,["inApp"],"اختبار")})).status()).toBe(401);
  const invite=await page.request.post("/api/admin/team",{headers:origin,data:{displayName:"Sales fixture",email:"team-"+nonce+"@example.test",password,role:"sales"}});
  const team=(await invite.json()).member;
  expect((await anonymous.post("/api/admin/login",{data:{email:team.email,password}})).status()).toBe(200);
  expect((await anonymous.get(menuPath)).status()).toBe(404);
  await pool.query("INSERT INTO customer_journey_tasks(project_id,title,assigned_to,created_by,updated_by) VALUES($1,'Fixture',$2,$3,$3)",[id,team.id,ownerEmail]);
  expect((await anonymous.get(menuPath)).status()).toBe(200);
  expect((await anonymous.post(sendPath,{data:selection(before,["inApp"],"اعتماد مستخدم آخر")})).status()).toBe(409);
  await anonymous.dispose();
  if(paid){
   await pool.query("UPDATE commercial_invoices SET status='paid',verified_paid_piasters=amount_piasters WHERE id IN ($1,$2)",[first,second]);
   expect(by(await menu(),"email").sender.id).toBe("sales"); // Corrupted flags without payment evidence still do not unlock Support.
   await ledger(first,3000);await ledger(second,6000,"gateway_verified");
   expect(by(await menu(),"email").sender.id).toBe("support");
   expect((await dispatch(selection(before,["email"],"قناة قديمة"))).status()).toBe(409);
  }
  await page.goto("/admin",{waitUntil:"domcontentloaded"});
  await selectAdminTab(page,"العملاء",tab);
  await page.getByRole("button",{name:new RegExp(name)}).click();
  const composer=page.getByRole("form",{name:"إرسال رسالة العميل"});
  await expect(composer.getByRole("checkbox",{name:"داخل المنصة",exact:true})).toBeChecked();
  await expect(composer.getByRole("checkbox",{name:"البريد الإلكتروني",exact:true})).toBeChecked();
  await expect(composer.getByRole("checkbox",{name:"واتساب (غير متاح)"})).toBeDisabled();
  await expect(composer.getByRole("checkbox",{name:"ماسنجر (غير متاح)"})).toBeDisabled();
  const firstBody="رسالة أساسية "+nonce;
  await composer.getByRole("textbox").fill(firstBody);
  if(!paid)await composer.getByRole("checkbox",{name:"البريد الإلكتروني",exact:true}).uncheck();
  await composer.getByRole("button",{name:"راجع الإرسال",exact:true}).press("Enter");
  const review=composer.getByRole("group",{name:"تأكيد قنوات الإرسال"});
  await expect(review).toContainText("محادثة المشروع في حساب العميل");
  if(paid){await expect(review).toContainText(recipient);await expect(review).toContainText(from);}
  else await expect(review).not.toContainText(recipient);
  expect(await provider()).toHaveLength(0);
  expect((await pool.query("SELECT 1 FROM customer_journey_messages WHERE project_id=$1",[id])).rowCount).toBe(0);
  const [sent]=await Promise.all([page.waitForResponse(r=>r.url().endsWith(sendPath)&&r.request().method()==="POST"),composer.getByRole("button",{name:"أكد الإرسال",exact:true}).press("Enter")]);
  expect(sent.status()).toBe(202);
  expect((await sent.json()).results).toEqual(paid?{inApp:"recorded",email:"accepted"}:{inApp:"recorded"});
  await expect(composer.getByRole("status")).toContainText("اتسجلت في محادثة العميل");
  const customer=await playwright.request.newContext({baseURL,extraHTTPHeaders:origin});
  expect((await customer.post("/api/customer/auth/login",{data:{email:recipient,password}})).status()).toBe(200);
  const actual=await customer.get("/api/customer/auth/projects/"+id);
  expect(await actual.text()).toContain(firstBody);
  await customer.dispose();
  if(paid){
   const [record]=await provider();
   expect(record.sender).toEqual({email:from,name:profileName});expect(record.replyTo).toEqual(record.sender);
  }else expect(await provider()).toHaveLength(0);
  const refreshed=await menu();
  const secondBody="رفض تجريبي من مزود البريد";
  const request=selection(refreshed,["inApp","email"],secondBody);
  const raced=await Promise.all([dispatch(request),dispatch(request)]);
  expect(raced.map(x=>x.status()).sort()).toEqual([200,202]);
  expect((await(await dispatch(request)).json()).results).toEqual({inApp:"recorded",email:"unconfirmed"});
  const rejected=(await provider()).filter(m=>m.textContent===secondBody);
  expect(rejected).toHaveLength(1);
  expect(rejected[0].sender).toEqual({email:from,name:profileName});
  expect((await pool.query("SELECT 1 FROM customer_journey_messages WHERE project_id=$1 AND body=$2",[id,secondBody])).rowCount).toBe(1);
  const audit=await pool.query("SELECT after_data FROM audit_logs WHERE entity_id=$1 AND action='journey.message_dispatch.result'",[id]);
  expect(audit.rowCount).toBe(2);
  expect(JSON.stringify(audit.rows)).not.toContain(firstBody);
  expect(JSON.stringify(audit.rows)).not.toContain(secondBody);
  expect(JSON.stringify(audit.rows)).not.toContain(recipient);
  expect((await page.request.post(sendPath,{data:request})).status()).toBe(403);
  if(!paid){
   await pool.query("UPDATE customer_journey_projects SET customer_email=NULL WHERE id=$1",[id]);
   await selectAdminTab(page,"المراسلات");
   await page.getByRole("button",{name:"محادثات العملاء",exact:true}).click();
   await page.getByRole("button",{name:new RegExp(name)}).click();
   await expect(composer.getByRole("checkbox",{name:"داخل المنصة",exact:true})).toBeChecked();
   await expect(composer.getByRole("checkbox",{name:"البريد الإلكتروني (غير متاح)",exact:true})).toBeDisabled();
  }
 }finally{await pool.end();}
});
