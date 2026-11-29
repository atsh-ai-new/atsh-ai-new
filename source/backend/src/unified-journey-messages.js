import {createHmac,timingSafeEqual} from "node:crypto";
import {z} from "zod";
import {authorizedCommunicationProject,projectEmailProfile,projectEmailSubject,savedProjectEmail} from "./journey-project-email.js";

const channelIds=["inApp","email"];
const stamps=z.object({id:z.enum(channelIds),confirmation:z.string().regex(/^[a-f0-9]{64}$/)}).strict();
const requestSchema=z.object({
 id:z.string().uuid(), issuedAt:z.number().int().positive(),
 body:z.string().trim().min(2).max(2000).regex(/^[^\u0000]*$/u),
 channels:z.array(stamps).min(1).max(2).refine(items=>new Set(items.map(x=>x.id)).size===items.length),
}).strict();
const receipt=async(db,id,projectId,actorId)=>(await db.query(
 "SELECT results FROM unified_journey_message_dispatch WHERE id=$1 AND project_id=$2 AND actor_id=$3",[id,projectId,actorId])).rows[0]?.results;
const asActor=admin=>String(admin.userId??"owner");
const windowMs=10*60*1000;
function confirmation(secret,{actor,project,channel,destination,profile,issuedAt}){
 return createHmac("sha256",secret).update(JSON.stringify(["atsh:project-channel:v1",actor,project,channel,destination,profile,issuedAt])).digest("hex");
}
const sameStamp=(a,b)=>typeof a==="string"&&typeof b==="string"&&a.length===64&&b.length===64&&timingSafeEqual(Buffer.from(a,"hex"),Buffer.from(b,"hex"));
function preflight(row,admin,enabled,issuedAt,secret){
 const profile=projectEmailProfile(row);
 const email=savedProjectEmail(row),actor=asActor(admin);
 const availableEmail=Boolean(email&&enabled(profile.id));
 const stamp=(channel,destination)=>confirmation(secret,{actor,project:row.id,channel,destination,profile:channel==="email"?profile.id:null,issuedAt});
 return {
  issuedAt,
  channels:[
   {id:"inApp",label:"داخل المنصة",available:!!row.linked_account_id,
    destination:row.linked_account_id?"محادثة المشروع في حساب العميل":null,
    confirmation:row.linked_account_id?stamp("inApp",row.linked_account_id):null,
    reason:row.linked_account_id?null:"مفيش حساب عميل مؤكد مربوط بالطلب."},
   {id:"email",label:"البريد الإلكتروني",available:availableEmail,destination:email,
    confirmation:availableEmail?stamp("email",email):null,
    sender:profile,subject:projectEmailSubject,reason:!email?"مفيش عنوان بريد صالح ومطابق للطلب.":!availableEmail?"عنوان الإرسال المطلوب لسه مش مفعّل.":null},
   {id:"whatsapp",label:"واتساب",available:false,
    reason:row.has_whatsapp_consent?"الموافقة محفوظة، لكن موصل واتساب للأعمال مش متفعّل.":"مفيش موافقة واتساب أو موصل أعمال متفعّل."},
   {id:"messenger",label:"ماسنجر",available:false,reason:"مفيش حساب ماسنجر موثّق ومربوط رسميًا بالعميل."},
  ],
 };
}

export function registerUnifiedJourneyMessages(app,{pool,requireAdmin,requireCustomers,route,enabled,sendEmail,appendAdminProjectMessage}){
 const base="/api/admin/journey/projects/:id";
 const secret=process.env.JWT_SECRET;
 const project=async(req,res)=>{
  res.set("Cache-Control","private, no-store");
  const row=await authorizedCommunicationProject(pool,req.params.id,req.admin);
  if(!row){res.status(404).json({error:"المشروع مش متاح أو مش ضمن إسنادك."});return null;}
  return row;
 };
 app.get(base+"/message-channels",requireAdmin,requireCustomers,route(async(req,res)=>{
  const row=await project(req,res);
  if(row)res.json(preflight(row,req.admin,enabled,Date.now(),secret));
 }));
 app.post(base+"/message-dispatch",requireAdmin,requireCustomers,route(async(req,res)=>{
  const row=await project(req,res);
  if(!row)return;
  const value=requestSchema.safeParse(req.body);
  if(!value.success)return res.status(400).json({error:"راجع الرسالة والقنوات المطلوبة."});
  const {id,body,channels,issuedAt}=value.data,actor=asActor(req.admin);
  const existing=await receipt(pool,id,row.id,actor);
  if(existing)return res.status(200).json({results:existing,replay:true});
  const elapsed=Date.now()-issuedAt;
  const current=preflight(row,req.admin,enabled,issuedAt,secret);
  if(elapsed<0||elapsed>windowMs||channels.some(item=>{
   const channel=current.channels.find(x=>x.id===item.id);
   return !channel?.available||!sameStamp(channel.confirmation,item.confirmation);
  }))return res.status(409).json({error:"القنوات أو بيانات التواصل اتغيّرت. راجعها وأكد الإرسال تاني."});

  const results=Object.fromEntries(channels.map(item=>[item.id,"pending"]));
  const client=await pool.connect();
  let auditId;
  try{
   await client.query("BEGIN");
   for(const name of ["unified-chat-actor:"+actor,"unified-chat-project:"+row.id]){
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))",[name]);
   }
   const duplicate=await receipt(client,id,row.id,actor);
   if(duplicate){await client.query("ROLLBACK");return res.json({results:duplicate,replay:true});}
   const {rows:[quota]}=await client.query(`SELECT
    count(*) FILTER(WHERE actor_id=$1 AND created_at>now()-interval '1 hour')::integer AS actor_total,
    count(*) FILTER(WHERE actor_id=$1 AND results->>'email' <> 'limited' AND created_at>now()-interval '1 hour')::integer AS actor_email,
    count(*) FILTER(WHERE project_id=$2 AND results->>'email' <> 'limited' AND created_at>now()-interval '15 minutes')::integer AS project_email
    FROM unified_journey_message_dispatch
    WHERE created_at>now()-interval '1 hour' AND (actor_id=$1 OR project_id=$2)`,[actor,row.id]);
   if(quota.actor_total>=80){await client.query("ROLLBACK");return res.status(429).json({error:"وصلت لحد إرسال الرسائل. استنى شوية."});}
   if(results.email&&(quota.actor_email>=20||quota.project_email>=5))results.email="limited";
   const claimed=await client.query(`INSERT INTO unified_journey_message_dispatch(id,project_id,actor_id,results)
    VALUES($1,$2,$3,$4::jsonb) ON CONFLICT(id) DO NOTHING RETURNING id`,[id,row.id,actor,JSON.stringify(results)]);
   if(!claimed.rowCount){await client.query("ROLLBACK");return res.status(409).json({error:"الطلب ده مستخدم بالفعل."});}
   const initialAudit={dispatchId:id,channels:results,...(results.email?{emailProfile:projectEmailProfile(row).id}:{})};
   const audit=await client.query(`INSERT INTO audit_logs(actor,action,entity_type,entity_id,after_data)
    VALUES($1,'journey.message_dispatch.requested','customer_journey_project',$2,$3::jsonb) RETURNING id`,[req.admin.email,row.id,JSON.stringify(initialAudit)]);
   auditId=audit.rows[0].id;
   await client.query("COMMIT");
  }catch(error){await client.query("ROLLBACK");throw error;}finally{client.release();}

  async function channelStatus(db,name,status){
   await db.query("UPDATE unified_journey_message_dispatch SET results=jsonb_set(results,ARRAY[$2::text],to_jsonb($3::text)) WHERE id=$1",[id,name,status]);
   results[name]=status;
  }
  if(results.inApp==="pending"){
   try{
    const tx=await pool.connect();
    try{
     await tx.query("BEGIN");
     const latest=await authorizedCommunicationProject(tx,row.id,req.admin);
     if(!latest?.linked_account_id||latest.linked_account_id!==row.linked_account_id){
      await channelStatus(tx,"inApp","changed");
     }else{
      const saved=await appendAdminProjectMessage(tx,row.id,body,row.linked_account_id);
      await channelStatus(tx,"inApp",saved.error?"changed":"recorded");
     }
     await tx.query("COMMIT");
    }catch(error){await tx.query("ROLLBACK");throw error;}finally{tx.release();}
   }catch{
    try{await channelStatus(pool,"inApp","unconfirmed");}catch{results.inApp="unconfirmed";}
   }
  }
  if(results.email==="pending"){
   const expected=channels.find(item=>item.id==="email");
   let outcome="unconfirmed";
   try{
    const latest=await authorizedCommunicationProject(pool,row.id,req.admin);
    const confirmed=latest&&preflight(latest,req.admin,enabled,issuedAt,secret).channels.find(c=>c.id==="email");
    if(!confirmed?.available||!sameStamp(confirmed.confirmation,expected.confirmation))outcome="changed";
    else if(await sendEmail({to:confirmed.destination,toName:latest.customer_name,subject:projectEmailSubject,textContent:body},confirmed.sender))outcome="accepted";
   }catch{/* Provider failure or timeout is not proof of delivery, and is never retried automatically. */}
   try{await channelStatus(pool,"email",outcome);}catch{results.email=outcome;}
  }
  try{
   await pool.query(`UPDATE audit_logs SET action='journey.message_dispatch.result',after_data=after_data||$2::jsonb WHERE id=$1`,[
    auditId,JSON.stringify({channels:results}),
   ]);
  }catch{console.error(JSON.stringify({event:"journey_message_dispatch_audit_update_failed",dispatchId:id}));}
  res.status(202).json({results});
 }));
}
