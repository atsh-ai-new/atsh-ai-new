import { NextResponse } from "next/server";
import { publicVisitorCounts } from "@/lib/public-seo-data";

export async function GET() {
  const {daily,monthly}=await publicVisitorCounts();
  if(daily===undefined||monthly===undefined)return NextResponse.json({error:"Visitor counts unavailable"},{status:503,headers:{"Cache-Control":"no-store"}});
  return NextResponse.json({daily,monthly},{headers:{"Cache-Control":"public, max-age=60","X-Robots-Tag":"noindex"}});
}
