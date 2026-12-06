import { after } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireBridgeToken } from "@/lib/portal-bridge-auth";
import { failure, flushNotifications, result } from "@/lib/portal-service";
import { PortalProblem } from "@/lib/portal-contract";
import { createLoadsAdminClient } from "@/lib/supabase/loads-admin";
import { publicOrigin } from "@/lib/public-origin";
import { sendPortalEmail } from "@/lib/portal-mail";
import { ContactProblem, parseCustomerInput, provisionCustomer } from "@/lib/portal-customer-contacts";
import { isHiddenPortalCustomer } from "@/lib/portal-shipment-view";

export const dynamic = "force-dynamic";
// Agent Desk server only; never accepted as carrier authentication. No documents,
// bank/tax data, or browser credentials cross this connection. It can create a
// customer login (the same action staff have at /agent-desk), so the token must
// stay server-side on both ends.
export async function GET(request: Request) {
  try {
    requireBridgeToken(request, process.env.TMS_INGEST_TOKEN);
    const db = createAdminClient();
    const [bids, bookings, reviews, notifications] = await Promise.all([
      db.from("fn_bids").select("id,amount,status,updated_at,fn_loads(external_id,origin_city,origin_state,dest_city,dest_state),fn_profiles(company)")
        .in("status", ["submitted", "countered"]).order("updated_at", { ascending: false }).limit(50),
      db.from("fn_bookings").select("id,amount,status,created_at,fn_loads(external_id,origin_city,origin_state,dest_city,dest_state),fn_profiles(company)")
        .eq("status", "awaiting_dispatch").order("created_at", { ascending: false }).limit(50),
      db.from("fn_profiles").select("user_id", { count: "exact", head: true }).eq("status", "submitted"),
      db.from("fn_notifications").select("id", { count: "exact", head: true }).is("sent_at", null),
    ]);
    result(reviews); result(notifications);
    return Response.json({ bids: result(bids), bookings: result(bookings),
      pendingReviews: reviews.count || 0, pendingEmails: notifications.count || 0,
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return failure(error); }
}

export async function POST(request: Request) {
  try {
    requireBridgeToken(request, process.env.TMS_INGEST_TOKEN);
    const raw = await request.text();
    if (raw.length > 8000) throw new PortalProblem("Request too large.", 413);
    let body;
    try { body = JSON.parse(raw); } catch { throw new PortalProblem("Invalid JSON."); }
    const noStore = { headers: { "Cache-Control": "private, no-store" } };
    if (body?.action === "customer_logins") {
      // Who already has a customer login, for the dashboard's "send a login" screen.
      const db = createAdminClient();
      const rows = result(await db.from("fn_profiles")
        .select("email,company,customer_account_id,status,details,updated_at")
        .eq("role", "customer").order("company").limit(1000)) as
        { email: string; company: string; customer_account_id: string | null; status: string; details: Record<string, unknown> | null; updated_at: string }[] | null;
      return Response.json({ logins: (rows ?? []).map((r) => ({
        email: r.email, company: r.company, accountId: r.customer_account_id || "", status: r.status,
        name: String(r.details?.contact || ""), updatedAt: r.updated_at,
      })) }, noStore);
    }
    if (body?.action === "invite_customer") {
      // Same path as the agent desk's "add customer": the dashboard's signed-in
      // staff member chose the TAI customer; this creates the login and emails it.
      // The dashboard names the customer by its TAI organization ID. The
      // directory row is looked up here, so the login is tied to exactly one
      // customer and the company name comes from our records, not the request.
      const org = String(body.taiOrganizationId ?? "").trim();
      if (!/^[1-9]\d{0,17}$/.test(org)) throw new PortalProblem("That customer has no TAI organization ID yet, so their loads cannot be matched.");
      const { data: matches, error: lookupError } = await createLoadsAdminClient()
        .from("customers").select("id,name").eq("tai_organization_id", org).limit(2);
      if (lookupError) throw new Error(lookupError.message);
      if (!matches?.length) throw new PortalProblem("That customer is not in the customer directory yet.", 404);
      if (matches.length > 1) throw new PortalProblem("More than one customer has that TAI organization ID. Fix the duplicate first.", 409);
      let input;
      try { input = parseCustomerInput({ company: matches[0].name, accountId: String(matches[0].id), contacts: body.contacts }); } catch (e) {
        if (e instanceof ContactProblem) throw new PortalProblem(e.message);
        throw e;
      }
      if (input.contacts.length > 5) throw new PortalProblem("Send up to 5 logins at a time.");
      if (isHiddenPortalCustomer(input.company)) throw new PortalProblem("That customer is hidden and cannot be given a portal login.");
      const contacts = await provisionCustomer(createAdminClient(), input, {
        origin: publicOrigin({ headers: request.headers, nextUrl: new URL(request.url) }),
        send: sendPortalEmail,
      });
      after(flushNotifications);
      return Response.json({ ok: contacts.every((c) => c.status !== "failed" && c.invited), company: input.company, contacts }, noStore);
    }
    if (body?.action !== "retry_notifications") throw new PortalProblem("Unknown bridge action.");
    after(flushNotifications);
    return Response.json({ queued: true }, noStore);
  } catch (error) { return failure(error); }
}
