import { PortalProblem } from "@/lib/portal-contract";
import { attachLiveTracking } from "@/lib/portal-live-tracking";
import { failure, portalIdentity, profileFor } from "@/lib/portal-service";
import {
  attachLoadDocuments,
  assignedCarrierNames,
  listCustomerNames,
  queryShipments,
  resolveCustomerOrganization,
  type ReferenceType,
  type ShipmentScope,
} from "@/lib/portal-shipments";

export const dynamic = "force-dynamic";

const REF_TYPES: ReferenceType[] = ["any", "po", "load"];

export async function GET(request: Request) {
  try {
    const { user, staff } = await portalIdentity();
    const params = new URL(request.url).searchParams;
    const profile = await profileFor(user.id);
    if (!staff && !profile) throw new PortalProblem("Set up your portal profile first.", 403);
    if (!staff && profile?.status === "suspended")
      throw new PortalProblem("Your account is paused. Contact dispatch.", 403);

    // Staff may preview either role; everyone else is pinned to their own profile role.
    const requested = params.get("role");
    const role =
      staff && (requested === "carrier" || requested === "customer") ? requested : profile?.role;

    let scope: ShipmentScope | null = null;
    let notice = "";
    if (staff) {
      scope =
        role === "carrier"
          ? { kind: "all" }
          : { kind: "all", customer: params.get("customer")?.slice(0, 120) || undefined };
    } else if (profile?.status !== "approved") {
      notice = "Your shipments appear here once dispatch approves your account.";
    } else if (role === "carrier" && profile) {
      const carriers = await assignedCarrierNames(user, profile);
      if (carriers.length) scope = { kind: "carrier", carriers };
      else notice = "Contact dispatch to link your login to your assigned loads.";
    } else if (role === "customer") {
      const organizationId = await resolveCustomerOrganization(String(profile.customer_account_id || ""));
      if (organizationId) scope = { kind: "customer", organizationId };
      else notice = "Your account is not linked to a TAI customer yet. Contact your coordinator.";
    }

    const refType = REF_TYPES.includes(params.get("refType") as ReferenceType)
      ? (params.get("refType") as ReferenceType)
      : "any";
    const [shipments, customers] = await Promise.all([
      scope
        ? queryShipments(scope, {
            from: params.get("from") || undefined,
            to: params.get("to") || undefined,
            refType,
            ref: params.get("ref") || undefined,
          })
            // Customers see POD status from TAI only; carrier portal uploads stay internal.
            .then((rows) => (role === "customer" ? rows : attachLoadDocuments(rows)))
            .then((rows) => attachLiveTracking(rows, user.id))
        : Promise.resolve([]),
      staff && role !== "carrier" ? listCustomerNames() : Promise.resolve(undefined),
    ]);

    return Response.json(
      { shipments, customers, notice, showCustomer: role !== "carrier" },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (e) {
    if (!(e instanceof PortalProblem)) console.error("portal shipments failed:", e);
    return failure(e);
  }
}
