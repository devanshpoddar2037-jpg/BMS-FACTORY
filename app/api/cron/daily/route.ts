import { runDailyJobs } from "@/lib/jobs";

/**
 * Daily job, called by Vercel Cron (see vercel.json) shortly after midnight IST.
 * Vercel sends "Authorization: Bearer $CRON_SECRET".
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret && process.env.NODE_ENV === "production") {
    return new Response("CRON_SECRET not configured", { status: 500 });
  }
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const result = await runDailyJobs();
  return Response.json(result);
}
