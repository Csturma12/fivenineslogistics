import { after } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { portalView } from "@/lib/portal-view";
import { allPortalRowsAtVersion, carrierEligibilityKey, comparePickupDate, PORTAL_PAGE_SIZE } from "@/lib/portal-pages";
import {
  carrierLoad,
  centralToday,
  money,
  profileDetails,
  setupMissing,
  packetReviews,
  safeHighwayUrl,
  text,
  uuid,
  calendarDate,
  PortalProblem,
  type PortalLoadDoc,
} from "@/lib/portal-contract";
import {
  failure,
  flushNotifications,
  portalIdentity,
  profileFor,
  requireProfile,
  result,
  sameOrigin,
} from "@/lib/portal-service";
import { syncOpenLoads, taiCarrierRates } from "@/lib/portal-load-sync";
import { pickupWindow } from "@/lib/portal-load-window";
import { isTaiTrailerType } from "@/lib/tai-equipment";
import { publicOrigin } from "@/lib/public-origin";
import { sendPortalEmail } from "@/lib/portal-mail";
import { ContactProblem, parseCustomerInput, provisionCustomer, sendCustomerInvite } from "@/lib/portal-customer-contacts";

export const dynamic = "force-dynamic";
const LOAD_FIELDS =
  "id,status,origin_city,origin_state,dest_city,dest_state,pickup_date,delivery_date,equipment,weight_lbs,dimensions,auto_book,carrier_offer_usd";
const DOCUMENT_FIELDS = "id,user_id,kind,name,created_at,included_kinds,reviewed_at";
const LOAD_DOCUMENT_FIELDS = "id,user_id,load_number,kind,name,created_at";
const DOCUMENT_CHECK_FIELDS = "id,kind,included_kinds,reviewed_at";
const loadVersionToken = (scope: string, version: string, eligibility?: string) =>
  JSON.stringify([scope, version, eligibility]);
async function readLoadVersion(db: ReturnType<typeof createAdminClient>, scope: string) {
  const state = result(
    await db.from("fn_load_sync_state").select("version").eq("id", scope).maybeSingle(),
  ) as { version: string | number } | null;
  return state ? String(state.version) : "0";
}
export async function GET(request: Request) {
  try {
    const { user, staff } = await portalIdentity();
    const params = new URL(request.url).searchParams;
    const desk = params.get("desk") === "1";
    const requestedLoadVersion = params.get("loadsVersion");
    if (desk && !staff)
      throw new PortalProblem("Agent desk access required.", 403);
    const db = createAdminClient();
    const profile = await profileFor(user.id);
    // Only verified staff may choose a view; other users keep their saved role.
    const { role: viewRole } = portalView({
      staff, profileRole: profile?.role, requestedRole: params.get("role"),
    });
    const companyDocuments =
      result(
        await db.from("fn_company_documents").select("id,title").order("title"),
      ) || [];
    const base = {
      email: user.email,
      staff,
      profile,
      linkedCarrier: profile?.role === "carrier" && profile.highway_status === "verified" &&
        Number.isSafeInteger(user.app_metadata?.portal_carrier_id) && user.app_metadata.portal_carrier_id > 0,
      hint: user.app_metadata?.role || "",
      company: user.app_metadata?.company || "",
      companyDocuments,
      highwayUrl: safeHighwayUrl(process.env.HIGHWAY_SETUP_URL),
      documents: [],
      loadDocuments: [] as PortalLoadDoc[],
      loads: [],
      bids: [],
      requests: [],
      bookings: [],
    };
    if (desk) {
      const [
        profiles,
        documents,
        loadDocuments,
        bids,
        bookings,
        requests,
        notifications,
        loads,
        customerContacts,
      ] = await Promise.all([
        db
          .from("fn_profiles")
          .select("*")
          .order("updated_at", { ascending: false })
          .limit(200),
        db
          .from("fn_documents")
          .select(DOCUMENT_FIELDS)
          .order("created_at", { ascending: false })
          .limit(1000),
        db
          .from("fn_load_documents")
          .select(`${LOAD_DOCUMENT_FIELDS},fn_profiles(company)`)
          .order("created_at", { ascending: false })
          .limit(50),
        db
          .from("fn_bids")
          .select("*")
          .order("updated_at", { ascending: false })
          .limit(200),
        db
          .from("fn_bookings")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(200),
        db
          .from("fn_requests")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(200),
        db
          .from("fn_notifications")
          .select("id,subject,last_error")
          .is("sent_at", null)
          .order("created_at")
          .limit(100),
        db
          .from("fn_loads")
          .select(`${LOAD_FIELDS},external_id`)
          .order("updated_at", { ascending: false })
          .limit(200),
        db
          .from("fn_profiles")
          .select("user_id,email,role,company,details,status,customer_account_id,version,updated_at")
          .eq("role", "customer")
          .order("company")
          .limit(5000),
      ]);
      const profileList = (result(profiles) || []) as Array<{ user_id: string; company?: string }>;
      const companyByUser = new Map(profileList.map((p) => [p.user_id, p.company || ""]));
      const rawLoadDocs = (result(loadDocuments) || []) as Array<{
        id: string;
        user_id: string;
        load_number: string;
        kind: "pod" | "invoice";
        name: string;
        created_at: string;
        fn_profiles?: { company?: string | null } | Array<{ company?: string | null }> | null;
      }>;
      const formattedLoadDocuments: PortalLoadDoc[] = rawLoadDocs.map((doc) => {
        const joined = Array.isArray(doc.fn_profiles) ? doc.fn_profiles[0] : doc.fn_profiles;
        const company = joined?.company?.trim() || companyByUser.get(doc.user_id)?.trim() || "";
        return {
          id: doc.id,
          user_id: doc.user_id,
          load_number: doc.load_number,
          kind: doc.kind,
          name: doc.name,
          created_at: doc.created_at,
          ...(company ? { company } : {}),
        };
      });
      return Response.json(
        {
          ...base,
          profiles: profileList,
          documents: result(documents),
          loadDocuments: formattedLoadDocuments,
          bids: result(bids),
          bookings: result(bookings),
          requests: result(requests),
          notifications: result(notifications),
          loads: result(loads),
          customerContacts: result(customerContacts),
        },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    }
    if (!profile)
      return Response.json(base, {
        headers: { "Cache-Control": "private, no-store" },
      });
    if (profile.status === "suspended")
      throw new PortalProblem("Your account is paused. Contact dispatch.", 403);
    const documents =
      result(
        await db
          .from("fn_documents")
          .select(DOCUMENT_FIELDS)
          .eq("user_id", user.id)
          .order("created_at", { ascending: false }),
      ) || [];
    const requests =
      result(
        await db
          .from("fn_requests")
          .select("id,kind,status,details,load_id")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false })
          .limit(200),
      ) || [];
    if (viewRole === "carrier") {
      const loadWindow = pickupWindow(params.get("pickupFrom"));
      const bids =
        result(
          await db
            .from("fn_bids")
            .select("*")
            .eq("user_id", user.id)
            .order("updated_at", { ascending: false })
            .limit(200),
        ) || [];
      const bookings =
        result(
          await db
            .from("fn_bookings")
            .select("*")
            .eq("user_id", user.id)
            .order("created_at", { ascending: false })
            .limit(200),
        ) || [];
      const loadDocuments: PortalLoadDoc[] =
        profile.role === "carrier" && profile.status === "approved"
          ? ((result(
              await db
                .from("fn_load_documents")
                .select(LOAD_DOCUMENT_FIELDS)
                .eq("user_id", user.id)
                .order("created_at", { ascending: false })
                .limit(100),
            ) || []) as PortalLoadDoc[])
          : [];
      const historyIds = [
        ...new Set([...bids, ...bookings].map((row) => row.load_id)),
      ];
      let loads: ReturnType<typeof carrierLoad>[] = [];
      let historyLoads: ReturnType<typeof carrierLoad>[] = [];
      let loadVersion: string | undefined;
      let loadsUnchanged = false;
      if (
        staff ||
        (profile.status === "approved" &&
          profile.highway_status === "verified" &&
          setupMissing(profile, documents, centralToday()).length === 0)
      ) {
        await syncOpenLoads({ window: loadWindow });
        const now = Date.now();
        const today = centralToday();
        const eligibility = `${carrierEligibilityKey(now, today)}:${loadWindow.from}:${loadWindow.through}`;
        const version = await readLoadVersion(db, "carrier:*");
        loadVersion = loadVersionToken("carrier", version, eligibility);
        if (requestedLoadVersion === loadVersion) {
          loadsUnchanged = true;
        } else {
          const snapshot = await allPortalRowsAtVersion<Record<string, unknown> & { id: string; pickup_date: string | null }>(
            (afterId) => {
              const query = db
                .from("fn_loads")
                .select(`${LOAD_FIELDS},external_id`, { count: "exact" })
                .eq("status", "available")
                .is("reserved_by", null)
                .gte("updated_at", new Date(now - 86400000).toISOString())
                .gte("pickup_date", loadWindow.from)
                .lte("pickup_date", loadWindow.through)
                .order("id", { ascending: true })
                .limit(PORTAL_PAGE_SIZE);
              return afterId ? query.gt("id", afterId) : query;
            },
            version,
            () => readLoadVersion(db, "carrier:*"),
          );
          loadVersion = loadVersionToken("carrier", snapshot.version, eligibility);
          snapshot.rows.sort((a, b) => comparePickupDate(a, b, "asc"));
          const rates = await taiCarrierRates(
            snapshot.rows.map((row) => String(row.external_id || "")),
          ).catch((error) => {
            console.error("TAI rate lookup failed", error instanceof Error ? error.message : error);
            return new Map<string, number>();
          });
          loads = snapshot.rows.map((row) => ({
            ...carrierLoad(row, process.env.PORTAL_AUTO_BOOK_ENABLED === "true"),
            rate_usd: rates.get(String(row.external_id || "")) ?? null,
          }));
        }
      }
      const historyRows = historyIds.length
        ? result(
            await db.from("fn_loads").select(LOAD_FIELDS).in("id", historyIds),
          ) || []
        : [];
      historyLoads = historyRows.map((row) =>
        carrierLoad({ ...row, auto_book: false, carrier_offer_usd: null }),
      );
      return Response.json(
        {
          ...base, documents, loadDocuments, requests, bids, bookings, loads, historyLoads, loadWindow,
          ...(loadVersion ? { loadVersion, loadsUnchanged } : {}),
        },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    }
    let loads: ReturnType<typeof carrierLoad>[] = [];
    let loadVersion: string | undefined;
    let loadsUnchanged = false;
    if ((staff || profile.status === "approved") && profile.customer_account_id) {
      const scope = `customer:${profile.customer_account_id}`;
      const version = await readLoadVersion(db, scope);
      loadVersion = loadVersionToken(scope, version);
      if (requestedLoadVersion === loadVersion) {
        loadsUnchanged = true;
      } else {
        const snapshot = await allPortalRowsAtVersion<Record<string, unknown> & { id: string; pickup_date: string | null }>(
          (afterId) => {
            const query = db
              .from("fn_loads")
              .select(`${LOAD_FIELDS},external_id,tracking_location,tracking_at`, { count: "exact" })
              .eq("customer_account_id", profile.customer_account_id)
              .order("id", { ascending: true })
              .limit(PORTAL_PAGE_SIZE);
            return afterId ? query.gt("id", afterId) : query;
          },
          version,
          () => readLoadVersion(db, scope),
        );
        snapshot.rows.sort((a, b) => comparePickupDate(a, b, "desc"));
        loadVersion = loadVersionToken(scope, snapshot.version);
        loads = snapshot.rows.map((row) => ({
          ...carrierLoad({ ...row, auto_book: false, carrier_offer_usd: null }),
          external_id: (row.external_id as string) || undefined,
          tracking_location: row.tracking_location as string | null,
          tracking_at: row.tracking_at as string | null,
        }));
      }
    }
    return Response.json(
      {
        ...base, documents, requests, loads,
        ...(loadVersion ? { loadVersion, loadsUnchanged } : {}),
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (e) {
    return failure(e);
  }
}
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const { user, staff } = await portalIdentity();
    const db = createAdminClient();
    const raw = await request.text();
    if (raw.length > 15000) throw new PortalProblem("Request too large.", 413);
    let body;
    try {
      body = JSON.parse(raw);
    } catch {
      throw new PortalProblem("Invalid request.");
    }
    if (!body || typeof body !== "object" || Array.isArray(body))
      throw new PortalProblem("Invalid request.");
    const action = body.action;
    if (action === "auto_book" && process.env.PORTAL_AUTO_BOOK_ENABLED !== "true")
      throw new PortalProblem("Auto-book is not enabled. Please submit a bid for dispatch review.", 409);
    if (action === "initialize") {
      if (!["carrier", "customer"].includes(body.role))
        throw new PortalProblem("Choose a portal.");
      // app_metadata is server-controlled; a login issued as a customer cannot self-select carrier.
      const assignedRole = user.app_metadata?.role;
      if (["carrier", "customer"].includes(assignedRole) && assignedRole !== body.role)
        throw new PortalProblem(`This login is set up for the ${assignedRole} portal.`, 403);
      result(
        await db
          .from("fn_profiles")
          .upsert(
            {
              user_id: user.id,
              email: user.email,
              role: body.role,
              company: text(body.company || ""),
            },
            { onConflict: "user_id", ignoreDuplicates: true },
          ),
      );
    } else if (action === "refresh_loads") {
      if (!staff) {
        const p = await requireProfile(user.id, "carrier");
        const docs = result(
          await db.from("fn_documents").select(DOCUMENT_CHECK_FIELDS).eq("user_id", user.id),
        ) || [];
        if (p.status !== "approved" || p.highway_status !== "verified" ||
            setupMissing(p, docs, centralToday()).length)
          throw new PortalProblem("Complete approved carrier setup to view the load board.", 403);
      }
      await syncOpenLoads({ window: pickupWindow(body.pickupFrom), force: true });
    } else if (action === "save_profile") {
      const profile = await requireProfile(user.id);
      const company = text(body.company);
      const details = profileDetails(body.details);
      if (body.submit === true) {
        const docs =
          result(
            await db
              .from("fn_documents")
              .select(DOCUMENT_CHECK_FIELDS)
              .eq("user_id", user.id),
          ) || [];
        const missing = setupMissing(
          { ...profile, company, details },
          docs,
          centralToday(),
          "submission",
        );
        if (missing.length)
          throw new PortalProblem(`Please complete: ${missing.join(", ")}.`);
      }
      result(
        await db.rpc("fn_save_profile", {
          p_user: user.id,
          p_company: company,
          p_details: details,
          p_submit: body.submit === true,
        }),
      );
    } else if (
      [
        "submit",
        "auto_book",
        "accept_counter",
        "accept",
        "deny",
        "counter",
      ].includes(action)
    ) {
      const isStaffAction = ["accept", "deny", "counter"].includes(action);
      if (isStaffAction && !staff)
        throw new PortalProblem("Agent desk access required.", 403);
      if (!isStaffAction) {
        const p = await requireProfile(user.id, "carrier");
        const docs =
          result(
            await db
              .from("fn_documents")
              .select(DOCUMENT_CHECK_FIELDS)
              .eq("user_id", user.id),
          ) || [];
        if (
          p.status !== "approved" ||
          p.highway_status !== "verified" ||
          setupMissing(p, docs, centralToday()).length
        )
          throw new PortalProblem(
            "Complete approved carrier setup before bidding or booking.",
            403,
          );
      }
      result(
        await db.rpc("fn_bid_action", {
          p_actor: user.id,
          p_staff: staff,
          p_action: action,
          p_load: uuid(body.loadId),
          p_amount: ["submit", "auto_book", "counter"].includes(action)
            ? money(body.amount)
            : null,
          p_note: text(body.note || "", 1000),
          p_bid: body.bidId ? uuid(body.bidId) : null,
          p_version: Number.isInteger(body.version) ? body.version : null,
        }),
      );
    } else if (action === "customer_request") {
      await requireProfile(user.id, "customer");
      if (!["load", "pod", "invoice"].includes(body.kind))
        throw new PortalProblem("Choose a request type.");
      const details: Record<string, string> = {};
      if (body.kind === "load") {
        for (const key of [
          "origin",
          "destination",
          "equipment",
          "weight",
          "dimensions",
          "notes",
        ])
          details[key] = text(body.details?.[key] || "", 1000);
        details.pickup_date = calendarDate(body.details?.pickup_date, true);
        details.delivery_date = calendarDate(body.details?.delivery_date);
        if (!details.origin || !details.destination || !details.equipment)
          throw new PortalProblem("Enter origin, destination and equipment.");
        if (!isTaiTrailerType(details.equipment))
          throw new PortalProblem("Choose equipment from the TAI trailer type list.");
        if (
          details.delivery_date &&
          details.delivery_date < details.pickup_date
        )
          throw new PortalProblem("Delivery cannot be before pickup.");
      }
      result(
        await db.rpc("fn_customer_request", {
          p_user: user.id,
          p_kind: body.kind,
          p_load: body.kind === "load" ? null : uuid(body.loadId),
          p_details: details,
        }),
      );
    } else if (action === "review_profile") {
      if (!staff) throw new PortalProblem("Agent desk access required.", 403);
      const p = await profileFor(uuid(body.userId));
      const status = text(body.status);
      if (!p) throw new PortalProblem("Profile not found.", 404);
      if (!["approved", "changes_requested", "suspended"].includes(status))
        throw new PortalProblem("Choose a review outcome.");
      const highway = ["awaiting_invitation", "invited", "verified"].includes(
        body.highway,
      )
        ? body.highway
        : p.highway_status;
      const account = text(body.accountId || "", 120);
      if (!Number.isSafeInteger(body.version) || body.version < 1)
        throw new PortalProblem("Profile changed. Refresh before reviewing.", 409);
      const docs = result(
        await db.from("fn_documents").select(DOCUMENT_CHECK_FIELDS).eq("user_id", p.user_id),
      ) || [];
      const reviews = packetReviews(body.documentReviews ?? [], docs);
      if (p.role !== "carrier" && reviews.length)
        throw new PortalProblem("Only carrier packets can be reviewed.");
      const reviewedDocs = docs.map((doc) => {
        const review = reviews.find((r) => r.id === doc.id);
        if (!review || (!review.confirmed && doc.kind !== "combined")) return doc;
        return review.confirmed
          ? {
              ...doc, kind: "combined", included_kinds: review.included_kinds,
              reviewed_at: new Date().toISOString(),
            }
          : { ...doc, included_kinds: [], reviewed_at: null };
      });
      if (status === "approved") {
        const missing = setupMissing(p, reviewedDocs, centralToday());
        if (p.role === "carrier" && highway !== "verified")
          missing.push("Highway verification");
        if (p.role === "customer" && !account)
          missing.push("Verified TAI customer account ID");
        if (missing.length)
          throw new PortalProblem(`Approval needs: ${missing.join(", ")}.`);
      }
      // One transaction records the checklist and the approval. Uploads/profile
      // edits bump this same version, so a stale review cannot grant access.
      result(await db.rpc("fn_review_profile", {
        p_actor: user.id,
        p_staff: staff,
        p_user: p.user_id,
        p_version: body.version,
        p_status: status,
        p_highway: highway,
        p_account: p.role === "customer" ? account : "",
        p_note: text(body.note || "", 1000),
        p_document_reviews: reviews,
      }));
    } else if (action === "complete_request") {
      if (!staff) throw new PortalProblem("Agent desk access required.", 403);
      result(
        await db
          .from("fn_requests")
          .update({ status: "completed" })
          .eq("id", uuid(body.id)),
      );
    } else if (action === "add_customer") {
      // TAI-style: a customer is saved with its contacts, and each contact gets a login.
      if (!staff) throw new PortalProblem("Agent desk access required.", 403);
      let input;
      try {
        input = parseCustomerInput(body);
      } catch (e) {
        if (e instanceof ContactProblem) throw new PortalProblem(e.message);
        throw e;
      }
      const contacts = await provisionCustomer(db, input, {
        origin: publicOrigin({ headers: request.headers, nextUrl: new URL(request.url) }),
        send: sendPortalEmail,
      });
      const failed = contacts.filter((c) => c.status === "failed" || !c.invited);
      after(flushNotifications);
      return Response.json({
        ok: failed.length === 0,
        contacts,
        message: failed.length
          ? `Saved ${contacts.length - failed.length} of ${contacts.length}. Check the contacts marked below.`
          : `Saved ${input.company} with ${contacts.length} contact${contacts.length === 1 ? "" : "s"}. Each one was emailed a link to choose a password.`,
      });
    } else if (action === "resend_customer_invite") {
      // Email only: never changes the contact's status, so a suspended login stays suspended.
      if (!staff) throw new PortalProblem("Agent desk access required.", 403);
      const email = text(body.email, 254).toLowerCase();
      const p = result(
        await db.from("fn_profiles").select("role,status,company,details").eq("email", email).maybeSingle(),
      ) as { role: string; status: string; company: string; details: Record<string, unknown> } | null;
      if (!p || p.role !== "customer") throw new PortalProblem("No customer login for that email.", 404);
      if (p.status === "suspended") throw new PortalProblem("That login is suspended. Re-approve it before sending a login email.");
      const sent = await sendCustomerInvite(
        db,
        { email, name: String(p.details?.contact || email), company: p.company },
        { origin: publicOrigin({ headers: request.headers, nextUrl: new URL(request.url) }), send: sendPortalEmail },
      );
      if (!sent.invited) throw new PortalProblem(sent.message || "The login email could not be sent.", 502);
      after(flushNotifications);
      return Response.json({ ok: true, message: `Login email sent to ${email}.` });
    } else if (action === "retry_notifications") {
      if (!staff) throw new PortalProblem("Agent desk access required.", 403);
    } else throw new PortalProblem("Unknown action.");
    after(flushNotifications);
    return Response.json({
      ok: true,
      message: "Saved. Notifications are queued for delivery.",
    });
  } catch (e) {
    return failure(e);
  }
}
