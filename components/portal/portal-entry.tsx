import Link from "next/link";
import { redirect } from "next/navigation";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { PortalFreightVisit, PortalLanePlan } from "./portal-lane-plan";
import { EmptyTrucks } from "./empty-trucks";
import { FreightStateBalance } from "./freight-state-balance";
import { PickupLaneBoard } from "./lane-board";
import { FiveNinesMark } from "@/components/five-nines-mark";
import { FiveNinesFlatbedMark } from "@/components/five-nines-flatbed-mark";
import { portalIdentity, profileFor } from "@/lib/portal-service";
import { PortalProblem, type PortalRole } from "@/lib/portal-contract";
import { canUsePortalSamples } from "@/lib/portal-sample-access";
import { PortalSignIn } from "./portal-access";
import { PortalWorkspace } from "./workspace";
import { ResetPasswordForm } from "./reset-password-form";
import { PORTAL_USERNAME_DOMAIN } from "@/lib/portal-username";

export async function PortalEntry({ role }: { role: PortalRole }) {
  let identity: Awaited<ReturnType<typeof portalIdentity>> | null = null;
  try {
    identity = await portalIdentity();
  } catch (error) {
    if (!(error instanceof PortalProblem) || error.status !== 401) throw error;
  }
  // Match the API's verified-session policy before mounting its workspace.
  // An unconfirmed or anonymous cookie must show sign-in instead of looping
  // between the workspace's 401 redirect and this same page.
  const user = identity?.user;
  // Persisted onboarding role wins over a URL or a legacy account-view hint.
  const profile = user ? await profileFor(user.id) : null;
  const accountRole = profile?.role || user?.app_metadata?.role;
  // Verified staff may open either portal, so skip the single-role redirect
  // for them while carrier onboarding paperwork is being finalized.
  const staff = identity?.staff ?? false;
  if (user && !staff && accountRole === "customer" && role === "carrier") redirect("/portal/customer");
  if (user && !staff && accountRole === "carrier" && role === "customer") redirect("/portal");

  if (user && !staff && role === "customer" && accountRole === "customer" &&
      user.app_metadata?.role === "customer" && user.app_metadata?.company &&
      // Only logins staff made (TAI-linked contacts, or the legacy name logins with a
      // password we handed out). Self-signups already chose their own password.
      (profile?.customer_account_id || user.email?.endsWith(`@${PORTAL_USERNAME_DOMAIN}`)) &&
      user.user_metadata?.portal_password_reviewed !== true) {
    return (
      <>
        <SiteHeader />
        <main className="border-t border-border bg-grid-technical">
          <section className="mx-auto max-w-xl px-4 py-12 sm:py-16">
            <ResetPasswordForm firstSignIn />
          </section>
        </main>
        <SiteFooter />
      </>
    );
  }

  return (
    <>
      <SiteHeader />
      <main>
        {canUsePortalSamples(identity) ? (
          <div className="border-b border-border bg-card">
            <div className="mx-auto max-w-7xl px-4 py-3 sm:px-6 lg:px-8">
              <Link className="text-sm font-medium text-primary underline underline-offset-4" href="/portal/test">
                Test carrier and customer portals with sample data →
              </Link>
            </div>
          </div>
        ) : null}
        {user ? (
          <PortalWorkspace initialRole={role} />
        ) : (
          <>
            <section className="border-t border-border bg-grid-technical">
              <div className="mx-auto max-w-6xl px-4 py-7 sm:px-6 sm:py-10">
                <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <p className="font-mono text-xs uppercase tracking-wider text-primary">
                      Ship Five Nines · Portal Access
                    </p>
                    <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
                      {role === "carrier" ? "Carrier portal" : "Shipper & customer portal"}
                    </h1>
                    <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground sm:text-base">
                      {role === "carrier"
                        ? "Complete your setup, find available lanes and send your bid to dispatch. Load-board access opens after approval."
                        : "Request capacity, access company documents and follow shipments linked to your verified account."}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <a
                      href="#portal-plan-title"
                      className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-2 font-mono text-[11px] uppercase tracking-wider text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary"
                    >
                      View live freight network ↓
                    </a>
                    <div
                      role="navigation"
                      aria-label="Switch portal role"
                      className="inline-flex rounded-lg border border-border bg-card p-1 shadow-xs"
                    >
                      <Link
                        href="/portal/customer"
                        aria-current={role === "customer" ? "page" : undefined}
                        className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 font-mono text-xs uppercase tracking-wider transition-colors ${
                          role === "customer"
                            ? "bg-navy text-navy-foreground"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <FiveNinesMark className="h-4 w-4 shrink-0" />
                        Shipper Portal
                      </Link>
                      <Link
                        href="/portal"
                        aria-current={role === "carrier" ? "page" : undefined}
                        className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 font-mono text-xs uppercase tracking-wider transition-colors ${
                          role === "carrier"
                            ? "bg-navy text-navy-foreground"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <FiveNinesFlatbedMark className="h-4 w-4 shrink-0" />
                        Carrier Portal
                      </Link>
                    </div>
                  </div>
                </div>
                <PortalSignIn role={role} />
              </div>
            </section>
            <section
              aria-label="Five Nines freight activity"
              className="border-t border-border bg-background py-10 sm:py-14"
            >
              <div className="mx-auto max-w-[100rem] px-4 sm:px-6">
                <PortalFreightVisit key={role}>
                  <PortalLanePlan allowCustomDates={role === "customer"} role={role} />
                  <div className="mx-auto max-w-6xl">
                    <EmptyTrucks />
                    <FreightStateBalance />
                    <PickupLaneBoard />
                  </div>
                </PortalFreightVisit>
              </div>
            </section>
          </>
        )}
      </main>
      <SiteFooter />
    </>
  );
}
