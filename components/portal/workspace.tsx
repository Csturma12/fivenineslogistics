"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, KeyRound, LogOut, RefreshCw } from "lucide-react";
import { centralToday, type Workspace } from "@/lib/portal-contract";
import { readPortalBody, uploadDocument } from "@/lib/portal-upload-client";
import { portalView } from "@/lib/portal-view";
import { createClient } from "@/lib/supabase/client";
import { FiveNinesMark } from "@/components/five-nines-mark";
import { FiveNinesFlatbedMark } from "@/components/five-nines-flatbed-mark";
import { ProfileForm, LoadRequestForm, UploadForm } from "./workspace-forms";
import { CarrierBoard } from "./carrier-board";
import { WorkspaceDesk } from "./workspace-desk";
import { CustomerAccounts } from "./customer-accounts";
import { ShipmentBoard } from "./shipment-board";
import { ReadOnlyPortalView } from "./read-only-portal-view";
import { PortalFreightVisit, PortalLanePlan } from "./portal-lane-plan";
import {
  Badge,
  secondary,
  Empty,
  DocumentList,
  lane,
  LoadFacts,
  Panel,
} from "./workspace-ui";

function WorkspaceSignOutButton({
  redirectTo,
}: {
  redirectTo: "/portal/customer" | "/portal" | "/agent-desk";
}) {
  const [busy, setBusy] = useState(false);

  async function signOut() {
    setBusy(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
    } finally {
      window.location.assign(redirectTo);
    }
  }

  return (
    <button
      type="button"
      onClick={() => void signOut()}
      disabled={busy}
      className={secondary}
    >
      <LogOut className="size-3.5" aria-hidden="true" />
      {busy ? "Signing out…" : "Sign out"}
    </button>
  );
}

export function PortalWorkspace({
  desk = false,
  previewData,
  initialRole,
}: {
  desk?: boolean;
  previewData?: Workspace;
  initialRole?: "carrier" | "customer";
}) {
  const [data, setData] = useState<Workspace | null>(previewData || null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState("");
  const [pickupFrom, setPickupFrom] = useState(() => centralToday());
  const inFlight = useRef(false);
  const refreshVersion = useRef(0);
  const dataRef = useRef(data);
  dataRef.current = data;
  const p = data?.profile;
  const staff = !!data?.staff;
  const { role: viewRole, readOnly: alternateView } = portalView({
    staff,
    profileRole: p?.role,
    requestedRole: initialRole,
  });
  const readOnly = !desk && alternateView;
  const portalRedirect: "/agent-desk" | "/portal/customer" | "/portal" = desk
    ? "/agent-desk"
    : (viewRole || initialRole) === "customer"
      ? "/portal/customer"
      : "/portal";

  const refresh = useCallback(async (afterSave = false) => {
    if (previewData || (inFlight.current && !afterSave)) return;
    const version = ++refreshVersion.current;
    try {
      const params = new URLSearchParams();
      if (desk) params.set("desk", "1");
      else if (initialRole) params.set("role", initialRole);
      if (!afterSave && dataRef.current?.loadVersion)
        params.set("loadsVersion", dataRef.current.loadVersion);
      if (!desk && initialRole === "carrier") params.set("pickupFrom", pickupFrom);
      const query = params.size ? `?${params}` : "";
      const res = await fetch(`/api/portal/workspace${query}`, {
        cache: "no-store",
      });
      const body = await readPortalBody(res);
      // A pending poll can finish after a bid or reservation is saved. It must
      // not overwrite the newer workspace response or trigger an old redirect.
      if (version !== refreshVersion.current) return;
      if (!res.ok) {
        if (res.status === 401 || (desk && res.status === 403)) {
          setData(null);
          window.location.assign(
            desk ? "/agent-desk" : initialRole === "customer" ? "/portal/customer" : "/portal",
          );
        }
        throw new Error(String(body.error || "Unable to load your portal."));
      }
      const nextData = body as unknown as Workspace;
      if (nextData.loadsUnchanged && dataRef.current) {
        nextData.loads = dataRef.current.loads;
      }
      setData(nextData);
    } catch (e) {
      if (version === refreshVersion.current) throw e;
    }
  }, [desk, previewData, initialRole, pickupFrom]);

  useEffect(() => {
    let active = true;
    refresh().catch((e) => {
      if (active) setError(e.message);
    });
    const timer = previewData
      ? null
      : window.setInterval(() => {
          if (!inFlight.current)
            void refresh().catch((e) => {
              if (active) setError(e.message);
            });
        }, 60_000);
    return () => {
      active = false;
      if (timer !== null) window.clearInterval(timer);
    };
  }, [refresh]);

  const send = async (body: Record<string, unknown> | FormData) => {
    if (readOnly) {
      setNotice("Read-only staff view. Return to your account portal to use its approved actions.");
      return false;
    }
    if (previewData) {
      setNotice("Test mode: this workspace action does not save, upload, book or send email.");
      return false;
    }
    if (inFlight.current) return false;
    inFlight.current = true;
    ++refreshVersion.current;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const file = body instanceof FormData;
      if (file) {
        setNotice(await uploadDocument(body));
      } else {
        const res = await fetch("/api/portal/workspace", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const result = await readPortalBody(res);
        if (!res.ok)
          throw new Error(String(result.error || "Unable to save. Please retry."));
        setNotice(
          body.action === "refresh_loads"
            ? "Load board updated with the latest open freight."
            : "Saved. Dispatch has been notified where needed.",
        );
      }
      try {
        await refresh(true);
      } catch {
        setError(
          "Saved successfully, but the view could not refresh. Refresh before making another change.",
        );
      }
      return true;
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Connection failed. Refresh before retrying.",
      );
      return false;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  // Staff may inspect either portal, but a different saved role stays read-only.
  const approved = staff || p?.status === "approved";
  const tabs = desk
    ? [
        "Setup reviews",
        "Customers & logins",
        "Bids & bookings",
        "Customer requests",
        "Load documents",
        "Documents & email",
      ]
    : readOnly
      ? ["Read-only view"]
      : viewRole === "carrier"
        ? ["Load board", "My loads", "Setup & profile"]
        : [
            "Shipments",
            "Enter a load",
            "My documents",
            "Five Nines documents",
            "Company profile",
            "Freight network",
          ];
  const selected = tabs.includes(tab)
    ? tab
    : !desk && approved && !readOnly && data?.linkedCarrier && viewRole === "carrier"
      ? "My loads"
      : !desk && p && !approved
        ? viewRole === "carrier"
          ? "Setup & profile"
          : "Company profile"
        : tabs[0];

  const loadsById = useMemo(
    () => new Map((data?.loads ?? []).map((item) => [item.id, item])),
    [data?.loads],
  );

  const tabCount = (name: string): number => {
    if (!data) return 0;
    if (desk) {
      if (name === "Setup reviews") {
        return (data.profiles ?? []).filter(
          (item) => item.status === "submitted" || item.status === "changes_requested",
        ).length;
      }
      if (name === "Bids & bookings") {
        return (
          data.bids.filter((b) => b.status === "submitted").length +
          data.bookings.filter((b) => b.status === "awaiting_dispatch").length
        );
      }
      if (name === "Customer requests") {
        return data.requests.filter((r) => r.status !== "completed").length;
      }
      if (name === "Load documents") return (data.loadDocuments ?? []).length;
      if (name === "Documents & email") return (data.notifications ?? []).length;
      return 0;
    }
    if (name === "Load board") return data.loads.length;
    if (name === "My documents") return data.documents.length;
    if (name === "Five Nines documents") return data.companyDocuments.length;
    return 0;
  };

  const companyName = p?.company || data?.company || "";

  return (
    <section className="min-h-[70vh] border-t border-slate-200 bg-grid-technical text-[#12345a]">
      {previewData ? (
        <p className="bg-amber-100 px-6 py-3 text-center text-sm text-amber-900">
          TEST MODE · Sample data only. Workspace actions do not save, upload, book
          or send automatically. Email links open your email app.
        </p>
      ) : null}
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:py-10">
        <div className="mb-6 flex flex-wrap items-start justify-between gap-5">
          <div className="flex items-start gap-4">
            <span className="mt-1 inline-flex size-11 shrink-0 items-center justify-center rounded-lg bg-[#12345a] text-white shadow-xs">
              {!desk && (viewRole || initialRole) === "carrier" ? (
                <FiveNinesFlatbedMark className="size-6" />
              ) : (
                <FiveNinesMark className="size-6" />
              )}
            </span>
            <div>
              <p className="font-mono text-xs uppercase tracking-[.2em] text-[#1768b2]">
                Five Nines ·{" "}
                {desk
                  ? "Operations"
                  : (viewRole || initialRole) === "carrier"
                    ? "Carrier Portal"
                    : (viewRole || initialRole) === "customer"
                      ? "Shipper Portal"
                      : "Your connection"}
              </p>
              <div className="mt-1.5 flex flex-wrap items-center gap-3">
                <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                  {desk
                    ? "Portal review desk"
                    : companyName ||
                      (viewRole === "carrier"
                        ? "Carrier portal"
                        : viewRole === "customer"
                          ? "Shipper portal"
                          : "Welcome to your portal")}
                </h1>
                {!desk && p ? <Badge value={p.status} /> : null}
              </div>
              <p className="mt-1 text-sm text-slate-500">
                {data?.email || "Secure account access"}
              </p>
            </div>
          </div>
          {data ? (
            <div className="flex flex-wrap items-center gap-2.5">
              {data.staff ? (
                <Link
                  className={secondary}
                  href={desk ? "/portal/home" : "/agent-desk"}
                >
                  {desk ? "My portal" : "Review portal submissions"}
                </Link>
              ) : null}
              {!previewData && !desk ? (
                <Link className={secondary} href="/portal/reset-password">
                  <KeyRound className="size-3.5" aria-hidden="true" />
                  Change password
                </Link>
              ) : null}
              {!previewData ? (
                <WorkspaceSignOutButton redirectTo={portalRedirect} />
              ) : null}
            </div>
          ) : null}
        </div>

        {!desk && !readOnly && p?.review_note ? (
          <div
            role="status"
            className="mb-6 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3.5 text-sm text-amber-950"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden="true" />
            <div>
              <p className="font-semibold">Dispatch note</p>
              <p className="mt-0.5 leading-6">{p.review_note}</p>
            </div>
          </div>
        ) : null}

        {error ? (
          <div
            role="alert"
            className="mb-6 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
          >
            {error}{" "}
            <button
              type="button"
              className="ml-2 font-medium underline"
              onClick={() => {
                setError("");
                void refresh().catch((e) => setError(e.message));
              }}
            >
              Refresh
            </button>
          </div>
        ) : null}
        {notice ? (
          <p
            role="status"
            className="mb-6 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800"
          >
            {notice}
          </p>
        ) : null}
        {!data && !error ? (
          <p role="status" className="py-12 text-slate-500">
            Loading your workspace…
          </p>
        ) : null}
        {data && !p && !desk ? (
          <Panel title="Choose your portal">
            <p className="mb-5 text-sm text-slate-600">
              Start your {initialRole || "portal"} profile. This does not grant
              approved access or connect you to another company’s shipments.
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              {(initialRole ? [initialRole] : (["customer", "carrier"] as const)).map((role) => (
                <button
                  key={role}
                  type="button"
                  disabled={busy}
                  className="rounded-xl border border-slate-200 p-7 text-left transition hover:border-[#1768b2] hover:bg-blue-50/50 disabled:opacity-50"
                  onClick={() =>
                    void send({
                      action: "initialize",
                      role,
                      company: data.company,
                    })
                  }
                >
                  <span className="text-xl font-semibold">
                    {role === "carrier" ? "Carrier portal" : "Shipper portal"}{" "}
                    →
                  </span>
                  <span className="mt-3 block text-sm leading-6 text-slate-600">
                    {role === "carrier"
                      ? "Complete your packet, verify setup and bid on open freight."
                      : "Access documents, enter loads and follow your shipments."}
                  </span>
                </button>
              ))}
            </div>
          </Panel>
        ) : null}
        {data && (p || desk) ? (
          <>
            <div className="mb-7 flex items-center justify-between gap-3 border-b border-slate-200">
              <nav
                className="-mb-px flex flex-1 items-center gap-1 overflow-x-auto"
                aria-label="Portal sections"
              >
                {tabs.map((t) => {
                  const count = tabCount(t);
                  const active = selected === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      aria-current={active ? "page" : undefined}
                      className={`inline-flex shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-3.5 py-3.5 text-sm font-medium transition-colors ${
                        active
                          ? "border-[#1768b2] text-[#12345a]"
                          : "border-transparent text-slate-500 hover:border-slate-300 hover:text-[#12345a]"
                      }`}
                      onClick={() => setTab(t)}
                    >
                      {t}
                      {count > 0 ? (
                        <span
                          className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
                            active
                              ? "bg-[#eaf3fc] text-[#1768b2]"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {count}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </nav>
              <button
                type="button"
                disabled={busy}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-2 text-sm font-medium text-[#1768b2] transition hover:bg-blue-50 disabled:opacity-50"
                onClick={() => void refresh().catch((e) => setError(e.message))}
              >
                <RefreshCw className={`size-3.5 ${busy ? "animate-spin" : ""}`} aria-hidden="true" />
                <span className="hidden sm:inline">Refresh</span>
              </button>
            </div>
            {desk && selected === "Customers & logins" ? (
              <CustomerAccounts
                data={data}
                preview={!!previewData}
                onSaved={() =>
                  void refresh(true).catch(() =>
                    setError("Saved, but the customer list could not refresh. Refresh the page."),
                  )
                }
              />
            ) : desk ? (
              <WorkspaceDesk
                data={data}
                tab={selected}
                act={send}
                upload={send}
                busy={busy}
              />
            ) : readOnly ? (
              <ReadOnlyPortalView data={data} readOnlySamples={!!previewData} />
            ) : selected === "Setup & profile" ||
              selected === "Company profile" ? (
              <ProfileForm
                profile={p!}
                documents={data.documents}
                highwayUrl={data.highwayUrl}
                readOnlySamples={!!previewData}
                act={send}
                upload={send}
                busy={busy}
              />
            ) : viewRole === "carrier" && selected === "My loads" ? (
              <ShipmentBoard
                role="carrier"
                staff={staff}
                preview={!!previewData}
                loadDocuments={data.loadDocuments}
              />
            ) : viewRole === "carrier" ? (
              <CarrierBoard
                data={data}
                act={send}
                busy={busy}
                pickupFrom={pickupFrom}
                onPickupFromChange={setPickupFrom}
                onOpenSetup={() => setTab("Setup & profile")}
              />
            ) : selected === "Enter a load" ? (
              <LoadRequestForm act={send} busy={busy} />
            ) : selected === "My documents" ? (
              <Panel eyebrow="Your account" title="My documents">
                <p className="mb-5 text-sm leading-6 text-slate-600">
                  Upload shipping paperwork to your account — bills of lading,
                  purchase orders, packing lists. Private files · PDF, JPG or
                  PNG · up to 15 MB each. Documents stay saved to your account.
                </p>
                <UploadForm upload={send} busy={busy} customer />
                <div className="mt-6">
                  <DocumentList docs={data.documents} readOnlySamples={!!previewData} />
                </div>
              </Panel>
            ) : selected === "Five Nines documents" ? (
              <Panel eyebrow="Five Nines resource center" title="Five Nines documents">
                <p className="mb-5 text-sm text-slate-600">
                  Download our current brokerage compliance documents securely.
                  If a document is missing, contact your coordinator.
                </p>
                <DocumentList docs={data.companyDocuments} company readOnlySamples={!!previewData} />
              </Panel>
            ) : selected === "Freight network" ? (
              <PortalFreightVisit>
                <PortalLanePlan allowCustomDates role="customer" />
              </PortalFreightVisit>
            ) : (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-xs">
                  <div>
                    <h2 className="text-base font-semibold text-[#12345a]">
                      Need capacity on a new lane?
                    </h2>
                    <p className="mt-0.5 text-sm text-slate-600">
                      Tell us the lane, load and delivery window — our team will coordinate next steps with you.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg bg-[#12345a] px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-[#174e83]"
                    onClick={() => setTab("Enter a load")}
                  >
                    Enter a load
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </button>
                </div>

                <ShipmentBoard role="customer" staff={staff} preview={!!previewData} />

                {data.loads.length > 0 ? (
                  <Panel eyebrow="Synced updates" title="Active load updates">
                    <p className="mb-6 text-sm leading-6 text-slate-600">
                      Only shipments linked to your verified customer account are
                      shown. Tracking reflects the latest location reported by your
                      coordinator or live tracking feed.
                    </p>
                    <div className="space-y-4">
                      {data.loads.map((load) => (
                        <article
                          key={load.id}
                          className="rounded-lg border border-slate-200 p-5"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              {load.external_id ? (
                                <p className="font-mono text-[11px] uppercase tracking-[.2em] text-[#1768b2]">
                                  Ref {load.external_id}
                                </p>
                              ) : null}
                              <h3 className="font-semibold text-[#12345a]">{lane(load)}</h3>
                            </div>
                            <Badge value={load.status} />
                          </div>
                          <LoadFacts load={load} />
                          <p className="my-4 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
                            {load.tracking_location
                              ? `Last reported: ${load.tracking_location}${load.tracking_at ? ` · ${new Date(load.tracking_at).toLocaleString()}` : ""}`
                              : "No tracking update available yet. Contact your coordinator."}
                          </p>
                          <div className="flex flex-wrap gap-3">
                            {(["pod", "invoice"] as const).map((kind) => (
                              <button
                                key={kind}
                                type="button"
                                className={secondary}
                                disabled={
                                  busy ||
                                  data.requests.some(
                                    (r) =>
                                      r.kind === kind &&
                                      r.load_id === load.id &&
                                      r.status !== "completed",
                                  )
                                }
                                onClick={() =>
                                  void send({
                                    action: "customer_request",
                                    kind,
                                    loadId: load.id,
                                  })
                                }
                              >
                                Request {kind === "pod" ? "POD" : "invoice"}
                              </button>
                            ))}
                          </div>
                        </article>
                      ))}
                    </div>
                  </Panel>
                ) : null}

                <Panel eyebrow="Submitted activity" title="Your requests">
                  {data.requests.length ? (
                    <ul className="divide-y divide-slate-100">
                      {data.requests.map((r) => {
                        const matchedLoad = r.load_id ? loadsById.get(r.load_id) : undefined;
                        const detailBits =
                          r.kind === "load"
                            ? [
                                r.details.pickup_date ? `Pickup ${r.details.pickup_date}` : null,
                                r.details.equipment || null,
                                r.details.weight ? `${r.details.weight} lb` : null,
                                r.details.notes || null,
                              ].filter(Boolean)
                            : matchedLoad
                              ? [
                                  matchedLoad.external_id ? `Ref ${matchedLoad.external_id}` : null,
                                  lane(matchedLoad),
                                  matchedLoad.pickup_date ? `Pickup ${matchedLoad.pickup_date}` : null,
                                ].filter(Boolean)
                              : [];
                        return (
                          <li
                            key={r.id}
                            className="flex flex-wrap items-center justify-between gap-3 py-4"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-[#12345a]">
                                {r.kind === "load"
                                  ? `${r.details.origin || "Origin"} → ${r.details.destination || "Destination"}`
                                  : r.kind === "pod"
                                    ? "POD request"
                                    : r.kind === "invoice"
                                      ? "Invoice request"
                                      : `${r.kind.toUpperCase()} request`}
                              </p>
                              {detailBits.length > 0 ? (
                                <p className="mt-0.5 text-xs text-slate-500">
                                  {detailBits.join(" · ")}
                                </p>
                              ) : null}
                            </div>
                            <Badge value={r.status} />
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <Empty>No requests yet.</Empty>
                  )}
                </Panel>
              </div>
            )}
          </>
        ) : null}
        <p className="mt-8 text-xs leading-6 text-slate-500">
          Need help?{" "}
          <a className="font-medium text-[#1768b2] underline underline-offset-4" href="mailto:dispatch@fivenineslogistics.com">
            Contact your Five Nines coordinator
          </a>
          .
        </p>
      </div>
    </section>
  );
}
