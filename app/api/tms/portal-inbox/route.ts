import { after } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireBridgeToken } from "@/lib/portal-bridge-auth";
import { failure, flushNotifications, result } from "@/lib/portal-service";
import { PortalProblem } from "@/lib/portal-contract";

export const dynamic = "force-dynamic";
// Agent Desk server only; never accepted as carrier authentication. No documents,
// storage paths, signed URLs, bank/tax data, or browser credentials cross this connection.
export async function GET(request: Request) {
  try {
    requireBridgeToken(request, process.env.TMS_INGEST_TOKEN);
    const db = createAdminClient();
    const [
      bids,
      bookings,
      reviews,
      notifications,
      requests,
      loadDocuments,
      pendingRequests,
      pendingAccessRequests,
    ] = await Promise.all([
      db.from("fn_bids").select("id,amount,status,updated_at,fn_loads(external_id,origin_city,origin_state,dest_city,dest_state),fn_profiles(company)")
        .in("status", ["submitted", "countered"]).order("updated_at", { ascending: false }).limit(50),
      db.from("fn_bookings").select("id,amount,status,created_at,fn_loads(external_id,origin_city,origin_state,dest_city,dest_state),fn_profiles(company)")
        .eq("status", "awaiting_dispatch").order("created_at", { ascending: false }).limit(50),
      db.from("fn_profiles").select("user_id", { count: "exact", head: true }).eq("status", "submitted"),
      db.from("fn_notifications").select("id", { count: "exact", head: true }).is("sent_at", null),
      db.from("fn_requests").select("id,kind,status,details,created_at,fn_loads(external_id,origin_city,origin_state,dest_city,dest_state),fn_profiles(company,customer_account_id)")
        .in("status", ["new", "reviewing"]).order("created_at", { ascending: false }).limit(50),
      db.from("fn_load_documents").select("id,load_number,kind,name,created_at,fn_profiles(company)")
        .order("created_at", { ascending: false }).limit(50),
      db.from("fn_requests").select("id", { count: "exact", head: true }).in("status", ["new", "reviewing"]),
      db.from("portal_access_requests").select("id", { count: "exact", head: true }).eq("status", "pending"),
    ]);
    result(reviews);
    result(notifications);
    result(pendingRequests);
    result(pendingAccessRequests);
    return Response.json({
      bids: result(bids),
      bookings: result(bookings),
      requests: result(requests),
      loadDocuments: result(loadDocuments),
      pendingReviews: reviews.count || 0,
      pendingEmails: notifications.count || 0,
      pendingRequests: pendingRequests.count || 0,
      pendingAccessRequests: pendingAccessRequests.count || 0,
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return failure(error); }
}

export async function POST(request: Request) {
  try {
    requireBridgeToken(request, process.env.TMS_INGEST_TOKEN);
    const raw = await request.text();
    if (raw.length > 1000) throw new PortalProblem("Request too large.", 413);
    let body;
    try { body = JSON.parse(raw); } catch { throw new PortalProblem("Invalid JSON."); }
    if (body?.action !== "retry_notifications") throw new PortalProblem("Unknown bridge action.");
    after(flushNotifications);
    return Response.json({ queued: true }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return failure(error); }
}
