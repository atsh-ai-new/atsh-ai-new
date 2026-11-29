import {z} from "zod";

const profiles={
 sales:{id:"sales",email:"sales@atsh-ai.com",name:"ATSH AI | المبيعات"},
 support:{id:"support",email:"support@atsh-ai.com",name:"ATSH AI | الدعم"},
};
const verifiedPayment=`(
 WITH current_quotes AS (
   SELECT l.quote_id FROM commercial_order_quote_links l
   JOIN customer_journey_order_links j ON j.order_id=l.order_id AND j.project_id=l.project_id
   WHERE l.project_id=p.id AND l.is_current
   UNION
   SELECT l.quote_id FROM commercial_custom_quote_links l WHERE l.project_id=p.id AND l.is_current
 ), schedule AS (
   SELECT i.quote_id,i.amount_piasters,i.status,i.verified_paid_piasters,
    COALESCE((SELECT SUM(pay.amount_piasters) FROM commercial_invoice_payments pay
      WHERE pay.invoice_id=i.id AND pay.provider IN ('manual_verified','gateway_verified')
      AND pay.paid_at<=now()),0) AS reconciled
   FROM commercial_invoices i JOIN current_quotes l ON l.quote_id=i.quote_id
 )
 SELECT EXISTS (
   SELECT 1 FROM current_quotes l JOIN commercial_quotes q ON q.id=l.quote_id
   JOIN schedule s ON s.quote_id=q.id
   WHERE q.status='accepted' AND (SELECT count(*) FROM current_quotes)=1
   AND EXISTS(SELECT 1 FROM customer_contracts c WHERE c.quote_id=q.id AND c.status='signed')
   GROUP BY q.id,q.total_piasters
   HAVING q.total_piasters>0 AND SUM(s.amount_piasters)=q.total_piasters
   AND BOOL_AND(s.status='paid' AND s.amount_piasters=s.verified_paid_piasters AND s.amount_piasters=s.reconciled)
 )
)`;
const recipientSchema=z.string().email().max(254);
export const projectEmailSubject="رسالة بخصوص طلبك | ATSH AI";
export const projectEmailProfile=row=>row.fully_settled?profiles.support:profiles.sales;
export function savedProjectEmail(row){
 const result=recipientSchema.safeParse(String(row.customer_email??"").trim());
 if(!result.success)return null;
 // Never send to a stale address when a project actually belongs to a different verified account address.
 if(row.customer_account_id&&(!row.linked_email||row.linked_email.toLowerCase()!==result.data.toLowerCase()))return null;
 return result.data;
}
export async function authorizedCommunicationProject(pool,id,admin){
 if(!z.string().uuid().safeParse(id).success)return null;
 const {rows}=await pool.query(`SELECT p.id,p.customer_name,p.customer_email,p.customer_account_id,
  c.id AS linked_account_id,c.email AS linked_email,pref.whatsapp_consented_at IS NOT NULL AS has_whatsapp_consent,
  ${verifiedPayment} AS fully_settled
  FROM customer_journey_projects p
  LEFT JOIN customer_accounts c ON c.id=p.customer_account_id AND c.is_active AND c.email_verified_at IS NOT NULL
  LEFT JOIN customer_contact_preferences pref ON pref.customer_account_id=c.id
  WHERE p.id=$1 AND p.status<>'archived' AND ($2::boolean OR
    EXISTS(SELECT 1 FROM customer_journey_tasks t WHERE t.project_id=p.id AND t.assigned_to=$3::uuid) OR
    EXISTS(SELECT 1 FROM customer_journey_order_links l JOIN orders o ON o.id=l.order_id WHERE l.project_id=p.id AND o.assigned_to=$3::uuid))`,
 [id,["owner","admin"].includes(admin.role),admin.userId??null]);
 return rows[0]??null;
}
