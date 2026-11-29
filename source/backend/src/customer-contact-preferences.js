import {z} from "zod";

export const contactPreference=z.object({
 whatsappNumber:z.string().max(40).optional(),
 whatsappConsent:z.boolean().optional().default(false),
}).strict();

export function optedInWhatsApp(preference){
 if(!preference?.whatsappConsent||!preference.whatsappNumber?.trim())return {number:null};
 let number=preference.whatsappNumber.trim().replace(/[٠-٩۰-۹]/g,d=>String(d.charCodeAt(0)-(d<="٩"?0x660:0x6f0)))
  .replace(/[ ().-]/g,"");
 if(/^01[0125][0-9]{8}$/.test(number))number="+20"+number.slice(1);
 else if(number.startsWith("00"))number="+"+number.slice(2);
 if(!/^\+[1-9][0-9]{7,14}$/.test(number)||(/^\+20/.test(number)&&!/^\+201[0125][0-9]{8}$/.test(number)))return {invalid:true};
 return {number};
}

const result=number=>({whatsappNumber:number,whatsappConsent:!!number});
export function registerCustomerContactPreference(router,{pool,requireCustomer,safe}){
 const path="/contact-preferences";
 const query=`SELECT p.whatsapp_number FROM customer_accounts c
  LEFT JOIN customer_contact_preferences p ON p.customer_account_id=c.id
  WHERE c.id=$1 AND c.is_active AND c.email_verified_at IS NOT NULL`;
 const noStore=res=>res.set("Cache-Control","private, no-store");
 router.get(path,requireCustomer,safe(async(req,res)=>{
  noStore(res);
  const {rows}=await pool.query(query,[req.customer.id]);
  if(!rows.length)return res.sendStatus(403);
  res.json({contact:result(rows[0].whatsapp_number)});
 }));
 router.patch(path,requireCustomer,safe(async(req,res)=>{
  noStore(res);
  const value=contactPreference.safeParse(req.body);
  if(!value.success)return res.status(400).json({code:"INVALID_CONTACT"});
  const data=optedInWhatsApp(value.data);
  if(data.invalid||(value.data.whatsappConsent&&!data.number))return res.status(400).json({code:"INVALID_WHATSAPP"});
  const customerId=req.customer.id;
  if(!(await pool.query(query,[customerId])).rowCount)return res.sendStatus(403);
  if(!data.number)await pool.query("DELETE FROM customer_contact_preferences WHERE customer_account_id=$1",[customerId]);
  else await pool.query(`INSERT INTO customer_contact_preferences(customer_account_id,whatsapp_number)
   VALUES($1,$2) ON CONFLICT(customer_account_id) DO UPDATE SET whatsapp_number=excluded.whatsapp_number,
   whatsapp_consented_at=now()`,[customerId,data.number]);
  res.json({contact:result(data.number)});
 }));
}

export function registerAdminProjectContact(app,{pool,requireAdmin,requireCustomers,route}){
 app.get("/api/admin/journey/projects/:id/contact-preferences",requireAdmin,requireCustomers,route(async(req,res)=>{
  res.set("Cache-Control","private, no-store");
  if(!z.string().uuid().safeParse(req.params.id).success)return res.sendStatus(404);
  const {rows}=await pool.query(`SELECT pref.whatsapp_number FROM customer_journey_projects p
   LEFT JOIN customer_accounts c ON c.id=p.customer_account_id AND c.is_active AND c.email_verified_at IS NOT NULL
   LEFT JOIN customer_contact_preferences pref ON pref.customer_account_id=c.id
   WHERE p.id=$1 AND p.status<>'archived' AND ($2::boolean OR
    EXISTS (SELECT 1 FROM customer_journey_tasks t WHERE t.project_id=p.id AND t.assigned_to=$3::uuid) OR
    EXISTS (SELECT 1 FROM customer_journey_order_links l JOIN orders o ON o.id=l.order_id WHERE l.project_id=p.id AND o.assigned_to=$3::uuid))`,
  [req.params.id,["owner","admin"].includes(req.admin.role),req.admin.userId??null]);
  if(!rows.length)return res.sendStatus(404);
  res.json({contact:rows[0].whatsapp_number?result(rows[0].whatsapp_number):null});
 }));
}
