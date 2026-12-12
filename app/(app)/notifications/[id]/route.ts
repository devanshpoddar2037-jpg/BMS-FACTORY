import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { notifications } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";

/** Open a notification: mark it read and go to its link. */
export async function GET(req: Request, ctx: RouteContext<"/notifications/[id]">) {
  const me = await getCurrentUser();
  if (!me) return NextResponse.redirect(new URL("/login", req.url));
  const { id } = await ctx.params;
  const db = await getDb();
  const [n] = await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(and(eq(notifications.id, Number(id)), eq(notifications.userId, me.id)))
    .returning();
  // Only follow internal links.
  const target = n?.link && n.link.startsWith("/") && !n.link.startsWith("//") ? n.link : "/notifications";
  return NextResponse.redirect(new URL(target, req.url));
}
