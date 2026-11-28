import {z} from "zod";

export const visitorJourneyQuery=`WITH sessions AS (
    SELECT visit_id,visitor_id,min(created_at) AS started,max(created_at) AS last_seen,sum(active_seconds)::int AS active_seconds,
      count(*) FILTER(WHERE kind IN ('click','submit'))::int AS interactions,count(*) FILTER(WHERE kind='page')::int AS pages
    FROM visitor_journey_events WHERE created_at>=now()-interval '30 days' AND created_at<=$9::timestamptz GROUP BY visit_id,visitor_id
 ), enriched AS (
   SELECT r.*,s.device,s.source,r.last_seen>now()-interval '90 seconds' AS online,
   s.first_seen, CASE WHEN s.first_visit_id=r.visit_id AND s.first_seen>=now()-interval '30 days' THEN 'first'
      WHEN s.first_visit_id=r.visit_id THEN 'unknown'
      WHEN s.first_visit_id IS NOT NULL OR s.first_seen<r.started-interval '1 minute' THEN 'returning'
      ELSE 'unknown' END AS visit_type
   FROM sessions r JOIN visitor_analytics_sessions s ON s.id=r.visitor_id
 ), recent AS (
   SELECT r.*,count(*) OVER()::int AS matched FROM enriched r
   WHERE ($1='all' OR ($1='online' AND online) OR ($1='offline' AND NOT online))
     AND ($2='all' OR device=$2) AND ($3='all' OR visit_type=$3)
     AND ($4='' OR to_char(r.started AT TIME ZONE 'Africa/Cairo','YYYY-MM-DD')=$4)
     AND ($5='' OR EXISTS(SELECT 1 FROM visitor_journey_events e
        WHERE e.visit_id=r.visit_id AND e.visitor_id=r.visitor_id AND e.created_at>=now()-interval '30 days' AND e.created_at<=$9::timestamptz AND strpos(e.path,$5)>0))
   ORDER BY r.last_seen DESC,r.visit_id DESC,r.visitor_id DESC
   OFFSET $6 LIMIT 50
 )
 SELECT r.*,
 CASE WHEN NOT $7::boolean OR r.visit_id=$8::uuid THEN (SELECT coalesce(json_agg(p ORDER BY p.entered),'[]'::json)
  FROM (SELECT e.path,min(e.created_at) AS entered,sum(e.active_seconds)::int AS seconds,
     count(*) FILTER(WHERE e.kind='page')::int AS opens
    FROM visitor_journey_events e WHERE e.visit_id=r.visit_id AND e.visitor_id=r.visitor_id AND e.created_at>=now()-interval '30 days' AND e.created_at<=$9::timestamptz
    GROUP BY e.path) p) END AS page_times,
 CASE WHEN NOT $7::boolean OR r.visit_id=$8::uuid THEN (SELECT row_to_json(last_action) FROM (SELECT e.path,e.kind,e.label,e.created_at FROM visitor_journey_events e
  WHERE e.visit_id=r.visit_id AND e.visitor_id=r.visitor_id AND e.created_at>=now()-interval '30 days' AND e.created_at<=$9::timestamptz
    AND e.kind IN ('click','submit','result','page')
  ORDER BY e.created_at DESC,e.event_id DESC LIMIT 1) last_action) END AS last_action,
 CASE WHEN NOT $7::boolean OR r.visit_id=$8::uuid THEN (SELECT coalesce(json_agg(to_jsonb(e)-'event_id' ORDER BY e.created_at,e.event_id),'[]'::json) FROM (SELECT path,kind,label,active_seconds,created_at,event_id FROM visitor_journey_events WHERE visit_id=r.visit_id AND visitor_id=r.visitor_id AND created_at>=now()-interval '30 days' AND created_at<=$9::timestamptz AND kind<>'activity' ORDER BY created_at DESC,event_id DESC LIMIT 200) e) END AS events
 FROM recent r ORDER BY r.last_seen DESC,r.visit_id DESC,r.visitor_id DESC`;

export async function readVisitorJourneys(pool,input){
 const filterSchema=z.object({
   journeyPage:z.coerce.number().int().min(1).max(1000).default(1),
   journeyStatus:z.enum(["all","online","offline"]).default("all"),
   journeyDevice:z.enum(["all","mobile","desktop"]).default("all"),
   journeyType:z.enum(["all","first","returning","unknown"]).default("all"),
   journeyDay:z.string().regex(/^(?:\d{4}-\d{2}-\d{2})?$/),
   journeyPath:z.string().trim().max(200),
   journeyLean:z.enum(["1"]),
   journeyDetail:z.string().uuid(),
   journeySnapshot:z.iso.datetime(),
 }).partial();
 const validated=filterSchema.safeParse(input);
 if(!validated.success)return null;
 const {journeyPage=1,journeyStatus="all",journeyDevice="all",journeyType="all",journeyDay="",journeyPath="",journeyLean,journeyDetail=null,journeySnapshot}=validated.data;
 const snapshot=journeySnapshot&&Date.parse(journeySnapshot)<=Date.now()?journeySnapshot:new Date().toISOString();
 const journeys=await pool.query(visitorJourneyQuery,
 [journeyStatus,journeyDevice,journeyType,journeyDay,journeyPath,(journeyPage-1)*50,journeyLean==="1",journeyDetail,snapshot]);
 const matched=journeys.rows[0]?.matched??0;
 return {journeys:journeys.rows.map(({matched:_matched,...row})=>row),journeyPagination:{page:journeyPage,matched,pageSize:50,snapshot}};
}
