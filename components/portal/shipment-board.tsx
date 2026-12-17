"use client";
import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  Check,
  FileText,
  Loader2,
  MapPin,
  Plus,
  Radio,
  Receipt,
  Search,
  X,
} from "lucide-react";
import { centralToday, type PortalLoadDoc } from "@/lib/portal-contract";
import type {
  LoadDocumentKind,
  PortalShipment,
  ReferenceType,
  ShipmentStage,
} from "@/lib/portal-shipments";
import { uploadDocument } from "@/lib/portal-upload-client";
import { Empty, Panel } from "./workspace-ui";
import { CustomerShipmentDialog, type ShipmentAction } from "./customer-shipment-actions";

function LiveTrackingLink({ shipment, compact }: { shipment: PortalShipment; compact?: boolean }) {
  if (!shipment.liveTrackingUrl) return null;
  return (
    <a
      href={shipment.liveTrackingUrl}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={"Live tracking for load " + shipment.loadNumber + " on MacroPoint (opens in a new tab)"}
      className={`inline-flex items-center gap-1.5 rounded-md bg-[#12345a] px-2.5 text-xs font-medium text-white hover:bg-[#1768b2] ${
        compact ? "min-h-8 py-1" : "min-h-9 px-3 py-1.5"
      }`}
    >
      <Radio className="size-3.5" aria-hidden="true" />
      Live tracking
    </a>
  );
}

function LoadDocButton({
  kind,
  loadNumber,
  count,
  disabled,
  onDone,
}: {
  kind: LoadDocumentKind;
  loadNumber: string;
  count: number;
  disabled?: boolean;
  onDone: (message: string, ok: boolean) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const name = kind === "pod" ? "POD" : "invoice";
  const added = count > 0;

  const upload = async (file: File) => {
    setBusy(true);
    try {
      const form = new FormData();
      form.set("file", file);
      form.set("kind", kind);
      form.set("load", loadNumber);
      await uploadDocument(form);
      onDone(`${name} added to load ${loadNumber}.`, true);
    } catch (e) {
      onDone(e instanceof Error ? e.message : `${name} upload failed.`, false);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  return (
    <>
      <input
        ref={input}
        type="file"
        accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void upload(file);
        }}
      />
      <button
        type="button"
        disabled={disabled || busy}
        onClick={() => input.current?.click()}
        title={
          added
            ? `${count} ${name} file${count === 1 ? "" : "s"} on file. Click to add another.`
            : `Add ${name} for load ${loadNumber}`
        }
        aria-label={`Upload ${name} for load ${loadNumber}${added ? ` (${count} on file)` : ""}`}
        className={`inline-flex min-h-8 items-center justify-center gap-1 rounded-md px-2.5 py-1 font-mono text-[10.5px] font-semibold uppercase tracking-wide ring-1 ring-inset transition disabled:cursor-not-allowed disabled:opacity-50 ${
          added
            ? "bg-emerald-50 text-emerald-800 ring-emerald-200 hover:bg-emerald-100"
            : "bg-[#12345a] text-white ring-[#12345a] hover:bg-[#174e83]"
        }`}
      >
        {busy ? (
          <Loader2 className="size-3 animate-spin" aria-hidden="true" />
        ) : added ? (
          <Check className="size-3" aria-hidden="true" />
        ) : (
          <Plus className="size-3" aria-hidden="true" />
        )}
        {busy ? "Uploading…" : added ? `Upload ${name} (${count})` : `Upload ${name}`}
      </button>
    </>
  );
}

type Response = {
  shipments: PortalShipment[];
  customers?: string[];
  notice?: string;
  showCustomer: boolean;
};

type Preset = "active90" | "next30" | "last30" | "year" | "all" | "custom";
type SortKey =
  | "stage"
  | "loadNumber"
  | "customer"
  | "carrier"
  | "pickup"
  | "origin"
  | "equipment"
  | "weight"
  | "po";

const PRESETS: { value: Preset; label: string }[] = [
  { value: "active90", label: "Active & last 90 days" },
  { value: "next30", label: "Upcoming 30 days" },
  { value: "last30", label: "Last 30 days" },
  { value: "year", label: "Last 12 months" },
  { value: "all", label: "All time" },
  { value: "custom", label: "Custom range" },
];

const STAGE_PILLS: Record<ShipmentStage, string> = {
  delivered: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  in_transit: "bg-blue-50 text-blue-800 ring-blue-200",
  covered: "bg-teal-50 text-teal-800 ring-teal-200",
  uncovered: "bg-amber-50 text-amber-900 ring-amber-200",
  cancelled: "bg-rose-50 text-rose-800 ring-rose-200",
};

const STAGE_DOTS: Record<ShipmentStage, string> = {
  delivered: "bg-emerald-500",
  in_transit: "bg-blue-500",
  covered: "bg-teal-500",
  uncovered: "bg-amber-500",
  cancelled: "bg-rose-500",
};

const field =
  "h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-900 focus:border-[#1768b2] focus:outline-2 focus:outline-[#1768b2]/30";
const label = "mb-1 block font-mono text-[10px] uppercase tracking-[.16em] text-slate-500";

function isoOffset(days: number) {
  const date = new Date(centralToday() + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function presetRange(preset: Preset): { from: string; to: string } {
  switch (preset) {
    case "active90":
      return { from: isoOffset(-90), to: isoOffset(30) };
    case "next30":
      return { from: isoOffset(0), to: isoOffset(30) };
    case "last30":
      return { from: isoOffset(-30), to: isoOffset(0) };
    case "year":
      return { from: isoOffset(-365), to: isoOffset(30) };
    default:
      return { from: "", to: "" };
  }
}

const sameYearDate = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const fullYearDate = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

function formatShortDate(iso: string | null, currentYear: string) {
  if (!iso) return "—";
  const d = new Date(`${iso}T12:00:00Z`);
  if (!Number.isFinite(d.getTime())) return "—";
  return iso.slice(0, 4) === currentYear ? sameYearDate.format(d) : fullYearDate.format(d);
}

async function fetcher(url: string): Promise<Response> {
  const res = await fetch(url, { cache: "no-store" });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || "Unable to load shipments.");
  return body;
}

export function ShipmentBoard({
  role,
  staff,
  preview,
  loadDocuments,
}: {
  role: "customer" | "carrier";
  staff: boolean;
  preview?: boolean;
  loadDocuments?: PortalLoadDoc[];
}) {
  const currentYear = centralToday().slice(0, 4);
  const [preset, setPreset] = useState<Preset>("active90");
  const [from, setFrom] = useState(() => presetRange("active90").from);
  const [to, setTo] = useState(() => presetRange("active90").to);
  const [customer, setCustomer] = useState("");
  const [refType, setRefType] = useState<ReferenceType>("po");
  const [ref, setRef] = useState("");
  const [applied, setApplied] = useState({ from, to, customer, refType, ref });
  const [stage, setStage] = useState<string | null>(null);
  const [selection, setSelection] = useState<{ id: string; action: ShipmentAction } | null>(null);
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" }>({
    key: "pickup",
    dir: "desc",
  });

  const params = new URLSearchParams({ role, refType: applied.refType });
  if (applied.from) params.set("from", applied.from);
  if (applied.to) params.set("to", applied.to);
  if (applied.ref) params.set("ref", applied.ref);
  if (applied.customer) params.set("customer", applied.customer);
  const [notice, setNotice] = useState<{ text: string; ok: boolean } | null>(null);
  const carrierView = role === "carrier";
  const { data, error, isLoading, mutate } = useSWR(
    preview ? null : `/api/portal/shipments?${params}`,
    fetcher,
    { revalidateOnFocus: false, keepPreviousData: true },
  );

  const shipments = data?.shipments ?? [];
  const showCustomer = staff && !carrierView && (data?.showCustomer ?? true);
  const showCarrier = staff || !carrierView;

  const carrierDocsByLoad = useMemo(() => {
    const map = new Map<string, PortalLoadDoc[]>();
    for (const doc of loadDocuments ?? []) {
      const list = map.get(doc.load_number) ?? [];
      list.push(doc);
      map.set(doc.load_number, list);
    }
    return map;
  }, [loadDocuments]);

  const { counts, stageByStatus } = useMemo(() => {
    const c = new Map<string, number>();
    const byStatus = new Map<string, ShipmentStage>();
    for (const s of shipments) {
      const key = s.status;
      c.set(key, (c.get(key) ?? 0) + 1);
      if (!byStatus.has(key)) byStatus.set(key, s.stage);
    }
    return { counts: c, stageByStatus: byStatus };
  }, [shipments]);

  const statuses = new Set(counts.keys());
  if (stage) statuses.add(stage);
  const statusOptions = Array.from(statuses)
    .sort()
    .map((value) => {
      const st = stageByStatus.get(value) ?? "covered";
      return {
        value,
        label: value,
        pill: STAGE_PILLS[st],
        dot: STAGE_DOTS[st],
      };
    });
  const selectedShipment = selection && shipments.find((s) => s.id === selection.id);

  const rows = useMemo(() => {
    const filtered = stage ? shipments.filter((s) => s.status === stage) : shipments;
    const dir = sort.dir === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      const av = sort.key === "stage" ? a.status : a[sort.key];
      const bv = sort.key === "stage" ? b.status : b[sort.key];
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      if (typeof av === "number" && typeof bv === "number") return (av - bv) * dir;
      return String(av).localeCompare(String(bv), undefined, { numeric: true }) * dir;
    });
  }, [shipments, stage, sort]);

  const hasPendingFilterChanges =
    from !== applied.from ||
    to !== applied.to ||
    ref !== applied.ref ||
    refType !== applied.refType;

  const apply = (next: Partial<typeof applied> = {}) =>
    setApplied({ from, to, customer, refType, ref, ...next });

  const choosePreset = (value: Preset) => {
    setPreset(value);
    if (value === "custom") return;
    const range = presetRange(value);
    setFrom(range.from);
    setTo(range.to);
    apply(range);
  };

  const clear = () => {
    const range = presetRange("active90");
    setPreset("active90");
    setFrom(range.from);
    setTo(range.to);
    setCustomer("");
    setRefType("po");
    setRef("");
    setStage(null);
    setApplied({ ...range, customer: "", refType: "po", ref: "" });
  };

  const toggleSort = (key: SortKey) =>
    setSort((s) =>
      s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" },
    );

  const docsDone = (text: string, ok: boolean) => {
    setNotice({ text, ok });
    if (ok) void mutate();
  };

  const columns: { key: SortKey; label: string; align?: "right" }[] = [
    { key: "stage", label: "Status" },
    { key: "loadNumber", label: "Load #" },
    ...(showCustomer ? [{ key: "customer" as const, label: "Customer" }] : []),
    { key: "origin", label: "Lane" },
    { key: "pickup", label: "Dates" },
    ...(showCarrier ? [{ key: "carrier" as const, label: "Carrier" }] : []),
    { key: "equipment", label: "Equipment" },
    { key: "weight", label: "Weight", align: "right" },
    { key: "po", label: "PO #" },
  ];

  const trackHref = (s: PortalShipment) =>
    `/portal/${carrierView ? "carrier" : "customer"}/track/${s.id}`;

  return (
    <Panel
      eyebrow={role === "carrier" ? "Your hauled freight" : "Live shipment visibility"}
      title={role === "carrier" ? "My loads" : "Shipments"}
    >
      <div className="flex flex-col gap-5">
        <div role="group" aria-label="Filter by status" className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={stage === null}
            onClick={() => setStage(null)}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium ring-1 ring-inset transition ${
              stage === null
                ? "bg-[#12345a] text-white ring-[#12345a]"
                : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"
            }`}
          >
            <span className="font-mono tabular-nums">{shipments.length}</span> All
          </button>
          {statusOptions.map((s) => (
            <button
              key={s.value}
              type="button"
              aria-pressed={stage === s.value}
              onClick={() => setStage(stage === s.value ? null : s.value)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium ring-1 ring-inset transition ${
                stage === s.value
                  ? "bg-[#12345a] text-white ring-[#12345a]"
                  : `${s.pill} hover:brightness-95`
              }`}
            >
              <span
                className={`size-1.5 rounded-full ${stage === s.value ? "bg-white" : s.dot}`}
                aria-hidden="true"
              />
              <span className="font-mono tabular-nums">{counts.get(s.value) || 0}</span> {s.label}
            </button>
          ))}
        </div>

        <form
          className="flex flex-wrap items-end gap-x-4 gap-y-3 rounded-xl border border-slate-200 bg-slate-50/80 p-4"
          onSubmit={(e) => {
            e.preventDefault();
            apply();
          }}
        >
          <div>
            <label htmlFor="sb-preset" className={label}>
              Pickup dates
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <select
                id="sb-preset"
                className={field}
                value={preset}
                onChange={(e) => choosePreset(e.target.value as Preset)}
              >
                {PRESETS.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
              <span className="text-xs text-slate-500">from</span>
              <input
                aria-label="Pickup from"
                type="date"
                className={field}
                value={from}
                onChange={(e) => {
                  setFrom(e.target.value);
                  setPreset("custom");
                }}
              />
              <span className="text-xs text-slate-500">to</span>
              <input
                aria-label="Pickup to"
                type="date"
                className={field}
                value={to}
                onChange={(e) => {
                  setTo(e.target.value);
                  setPreset("custom");
                }}
              />
            </div>
          </div>

          {staff && data?.customers ? (
            <div>
              <label htmlFor="sb-customer" className={label}>
                Customer
              </label>
              <select
                id="sb-customer"
                className={`${field} max-w-60`}
                value={customer}
                onChange={(e) => {
                  setCustomer(e.target.value);
                  apply({ customer: e.target.value });
                }}
              >
                <option value="">All customers</option>
                {data.customers.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div>
            <label htmlFor="sb-ref" className={label}>
              Reference
            </label>
            <div className="flex items-center gap-2">
              <select
                aria-label="Reference type"
                className={field}
                value={refType}
                onChange={(e) => setRefType(e.target.value as ReferenceType)}
              >
                <option value="po">PO #</option>
                <option value="load">Load #</option>
                <option value="any">Any reference</option>
              </select>
              <input
                id="sb-ref"
                className={`${field} w-40`}
                value={ref}
                maxLength={40}
                onChange={(e) => setRef(e.target.value)}
                placeholder="Enter number"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="submit"
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-sm font-medium text-white transition ${
                hasPendingFilterChanges
                  ? "bg-[#1768b2] shadow-xs hover:bg-[#12538f]"
                  : "bg-[#12345a] hover:bg-[#174e83]"
              }`}
            >
              <Search className="size-3.5" aria-hidden="true" />
              {hasPendingFilterChanges ? "Apply filters" : "Search"}
            </button>
            <button
              type="button"
              onClick={clear}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm text-slate-600 hover:bg-slate-200/60 hover:text-slate-900"
            >
              <X className="size-3.5" aria-hidden="true" />
              Clear
            </button>
          </div>
        </form>

        {carrierView && notice ? (
          <p
            role={notice.ok ? "status" : "alert"}
            className={`flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-sm ${
              notice.ok
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-rose-200 bg-rose-50 text-rose-800"
            }`}
          >
            {notice.text}
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="Dismiss message"
              className="opacity-70 hover:opacity-100"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          </p>
        ) : null}

        {preview ? (
          <Empty>Test mode: live shipments load here for signed-in accounts.</Empty>
        ) : error ? (
          <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            {error.message}
          </p>
        ) : data?.notice ? (
          <Empty>{data.notice}</Empty>
        ) : (
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            {/* Mobile card layout */}
            <div className="divide-y divide-slate-200 md:hidden">
              {rows.length ? (
                rows.map((s) => {
                  const stagePill = STAGE_PILLS[s.stage];
                  const stageDot = STAGE_DOTS[s.stage];
                  const uploadedDocs = carrierDocsByLoad.get(s.loadNumber) ?? [];
                  return (
                    <article key={s.id} className="space-y-3 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Link
                            href={trackHref(s)}
                            className="font-mono text-sm font-semibold text-[#1768b2] underline-offset-4 hover:underline"
                          >
                            #{s.loadNumber}
                          </Link>
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1 ring-inset ${stagePill}`}
                          >
                            <span className={`size-1.5 rounded-full ${stageDot}`} aria-hidden="true" />
                            {s.status}
                          </span>
                        </div>
                        {!carrierView ? (
                          s.podOnFile ? (
                            <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide text-emerald-700 ring-1 ring-inset ring-emerald-200">
                              <Check className="size-3" aria-hidden="true" />
                              POD on file
                            </span>
                          ) : s.stage === "delivered" ? (
                            <span className="inline-block rounded bg-amber-50 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide text-amber-800 ring-1 ring-inset ring-amber-300">
                              POD pending
                            </span>
                          ) : null
                        ) : null}
                      </div>

                      <div>
                        <p className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-[#12345a]">
                          <span>{s.origin}</span>
                          <ArrowRight className="size-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                          <span>{s.destination}</span>
                        </p>
                        {showCustomer && s.customer ? (
                          <p className="mt-0.5 text-xs font-medium text-slate-600">{s.customer}</p>
                        ) : null}
                      </div>

                      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg bg-slate-50 p-3 text-xs">
                        <div>
                          <dt className="font-mono text-[10px] uppercase tracking-wider text-slate-500">Pickup</dt>
                          <dd className="mt-0.5 font-medium text-slate-800 tabular-nums">
                            {formatShortDate(s.pickup, currentYear)}
                          </dd>
                        </div>
                        <div>
                          <dt className="font-mono text-[10px] uppercase tracking-wider text-slate-500">Delivery</dt>
                          <dd className="mt-0.5 font-medium text-slate-800 tabular-nums">
                            {formatShortDate(s.delivery, currentYear)}
                          </dd>
                        </div>
                        {showCarrier ? (
                          <div>
                            <dt className="font-mono text-[10px] uppercase tracking-wider text-slate-500">Carrier</dt>
                            <dd className="mt-0.5 truncate font-medium text-slate-800">
                              {s.carrier || <span className="italic text-slate-400">Not assigned</span>}
                            </dd>
                          </div>
                        ) : null}
                        <div>
                          <dt className="font-mono text-[10px] uppercase tracking-wider text-slate-500">Equipment</dt>
                          <dd className="mt-0.5 font-medium text-slate-800">
                            {s.equipment || "—"}
                            {s.weight ? ` · ${s.weight.toLocaleString()} lb` : ""}
                          </dd>
                        </div>
                        {s.po ? (
                          <div className="col-span-2">
                            <dt className="font-mono text-[10px] uppercase tracking-wider text-slate-500">PO #</dt>
                            <dd className="mt-0.5 font-mono font-medium text-slate-800">{s.po}</dd>
                          </div>
                        ) : null}
                      </dl>

                      {!staff ? (
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          <Link
                            href={trackHref(s)}
                            aria-label={"Track load " + s.loadNumber}
                            className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-[#12345a] hover:bg-blue-50"
                          >
                            <MapPin className="size-3.5 text-[#1768b2]" aria-hidden="true" />
                            Track load
                          </Link>
                          <LiveTrackingLink shipment={s} />
                          {carrierView ? (
                            (["pod", "invoice"] as const).map((kind) => (
                              <LoadDocButton
                                key={kind}
                                kind={kind}
                                loadNumber={s.loadNumber}
                                count={s.uploads[kind]}
                                disabled={s.loadNumber === "—"}
                                onDone={docsDone}
                              />
                            ))
                          ) : (
                            <>
                              <button
                                type="button"
                                aria-label={"Documents for load " + s.loadNumber}
                                onClick={() => setSelection({ id: s.id, action: "Documents" })}
                                className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-[#12345a] hover:bg-blue-50"
                              >
                                <FileText className="size-3.5 text-[#1768b2]" aria-hidden="true" />
                                Documents
                              </button>
                              <button
                                type="button"
                                aria-label={"View invoice for load " + s.loadNumber}
                                onClick={() => setSelection({ id: s.id, action: "View invoice" })}
                                className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-[#12345a] hover:bg-blue-50"
                              >
                                <Receipt className="size-3.5 text-[#1768b2]" aria-hidden="true" />
                                View invoice
                              </button>
                            </>
                          )}
                        </div>
                      ) : null}

                      {carrierView && uploadedDocs.length > 0 ? (
                        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2 text-[11px] text-slate-600">
                          <span className="font-mono uppercase tracking-wider text-slate-400">On file:</span>
                          {uploadedDocs.map((doc) => (
                            <a
                              key={doc.id}
                              href={`/api/portal/documents?loadDoc=${doc.id}`}
                              target="_blank"
                              rel="noreferrer"
                              className="rounded bg-slate-100 px-2 py-0.5 font-medium text-[#1768b2] hover:underline"
                            >
                              {doc.kind.toUpperCase()} · {doc.name}
                            </a>
                          ))}
                        </div>
                      ) : null}
                    </article>
                  );
                })
              ) : (
                <p className="p-8 text-center text-sm text-slate-500">
                  {isLoading ? "Loading shipments…" : "No shipments match these filters."}
                </p>
              )}
            </div>

            {/* Desktop table layout */}
            <div className="hidden max-h-[70vh] overflow-auto md:block">
              <table className="w-full min-w-[820px] border-collapse text-left text-[13px]">
                <thead className="sticky top-0 z-10 bg-slate-100 text-slate-600">
                  <tr>
                    {columns.map((c) => {
                      const active = sort.key === c.key;
                      const Icon = !active ? ArrowUpDown : sort.dir === "asc" ? ArrowUp : ArrowDown;
                      return (
                        <th
                          key={c.key}
                          scope="col"
                          aria-sort={
                            active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"
                          }
                          className={`whitespace-nowrap px-3 py-2.5 font-medium ${c.align === "right" ? "text-right" : ""}`}
                        >
                          <button
                            type="button"
                            onClick={() => toggleSort(c.key)}
                            className={`inline-flex items-center gap-1 hover:text-slate-900 ${active ? "text-[#12345a]" : ""}`}
                          >
                            {c.label}
                            <Icon className={`size-3 ${active ? "" : "opacity-40"}`} aria-hidden="true" />
                          </button>
                        </th>
                      );
                    })}
                    {carrierView ? null : (
                      <th scope="col" className="whitespace-nowrap px-3 py-2.5 font-medium">
                        POD
                      </th>
                    )}
                    {!staff && (
                      <th scope="col" className="whitespace-nowrap px-3 py-2.5 font-medium">
                        Actions
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {rows.map((s) => {
                    const stagePill = STAGE_PILLS[s.stage];
                    const stageDot = STAGE_DOTS[s.stage];
                    const uploadedDocs = carrierDocsByLoad.get(s.loadNumber) ?? [];
                    return (
                      <tr key={s.id} className="hover:bg-blue-50/40">
                        <td className="whitespace-nowrap px-3 py-2.5">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1 ring-inset ${stagePill}`}
                          >
                            <span className={`size-1.5 rounded-full ${stageDot}`} aria-hidden="true" />
                            {s.status}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 font-mono">
                          <Link
                            href={trackHref(s)}
                            className="font-semibold text-[#1768b2] underline-offset-4 hover:underline"
                          >
                            {s.loadNumber}
                          </Link>
                        </td>
                        {showCustomer ? (
                          <td
                            className="max-w-44 truncate px-3 py-2.5 font-medium text-slate-900"
                            title={s.customer || ""}
                          >
                            {s.customer || "—"}
                          </td>
                        ) : null}
                        <td className="px-3 py-2.5">
                          <span className="block whitespace-nowrap font-medium text-[#12345a]">
                            {s.origin}
                          </span>
                          <span className="block whitespace-nowrap text-xs text-slate-500">
                            → {s.destination}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-xs tabular-nums">
                          <span className="block text-slate-900">
                            <span className="font-mono text-[10px] uppercase text-slate-400">PU </span>
                            {formatShortDate(s.pickup, currentYear)}
                          </span>
                          <span className="block text-slate-500">
                            <span className="font-mono text-[10px] uppercase text-slate-400">DEL </span>
                            {formatShortDate(s.delivery, currentYear)}
                          </span>
                        </td>
                        {showCarrier ? (
                          <td className="max-w-44 truncate px-3 py-2.5" title={s.carrier || ""}>
                            {s.carrier || <span className="italic text-slate-400">Not assigned</span>}
                          </td>
                        ) : null}
                        <td className="whitespace-nowrap px-3 py-2.5 text-slate-700">
                          {s.equipment || "—"}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-slate-700">
                          {s.weight ? `${s.weight.toLocaleString()} lb` : "—"}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs text-slate-700">
                          {s.po || "—"}
                        </td>
                        {carrierView ? null : (
                          <td className="whitespace-nowrap px-3 py-2.5">
                            {s.podOnFile ? (
                              <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 font-mono text-[10.5px] font-semibold uppercase tracking-wide text-emerald-700 ring-1 ring-inset ring-emerald-200">
                                <Check className="size-3" aria-hidden="true" />
                                POD on file
                              </span>
                            ) : s.stage === "delivered" ? (
                              <span className="inline-block rounded bg-amber-50 px-2 py-0.5 font-mono text-[10.5px] font-semibold uppercase tracking-wide text-amber-800 ring-1 ring-inset ring-amber-300">
                                POD pending
                              </span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                        )}
                        {carrierView && !staff && (
                          <td className="px-3 py-2.5">
                            <div className="flex flex-col gap-1.5">
                              <div className="flex items-center gap-1.5 whitespace-nowrap">
                                <Link
                                  href={trackHref(s)}
                                  aria-label={"Track load " + s.loadNumber}
                                  className="inline-flex min-h-8 items-center rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-[#1768b2] hover:bg-blue-50"
                                >
                                  Track load
                                </Link>
                                <LiveTrackingLink shipment={s} compact />
                                {(["pod", "invoice"] as const).map((kind) => (
                                  <LoadDocButton
                                    key={kind}
                                    kind={kind}
                                    loadNumber={s.loadNumber}
                                    count={s.uploads[kind]}
                                    disabled={s.loadNumber === "—"}
                                    onDone={docsDone}
                                  />
                                ))}
                              </div>
                              {uploadedDocs.length > 0 ? (
                                <div className="flex flex-wrap gap-1.5 text-[11px]">
                                  {uploadedDocs.map((doc) => (
                                    <a
                                      key={doc.id}
                                      href={`/api/portal/documents?loadDoc=${doc.id}`}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="rounded bg-slate-100 px-1.5 py-0.5 font-medium text-[#1768b2] hover:underline"
                                      title={doc.name}
                                    >
                                      View {doc.kind.toUpperCase()}
                                    </a>
                                  ))}
                                </div>
                              ) : null}
                            </div>
                          </td>
                        )}
                        {!carrierView && !staff && (
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-1.5 whitespace-nowrap">
                              <Link
                                href={trackHref(s)}
                                aria-label={"Track load " + s.loadNumber}
                                className="inline-flex min-h-8 items-center rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-[#1768b2] hover:bg-blue-50"
                              >
                                Track load
                              </Link>
                              <LiveTrackingLink shipment={s} compact />
                              {(["Documents", "View invoice"] as const).map((action) => (
                                <button
                                  type="button"
                                  key={action}
                                  aria-label={action + " for load " + s.loadNumber}
                                  onClick={() => setSelection({ id: s.id, action })}
                                  className="inline-flex min-h-8 items-center rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-[#12345a] hover:bg-slate-50"
                                >
                                  {action}
                                </button>
                              ))}
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {!rows.length ? (
                <p className="p-8 text-center text-sm text-slate-500">
                  {isLoading ? "Loading shipments…" : "No shipments match these filters."}
                </p>
              ) : null}
            </div>

            <p className="border-t border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-500" aria-live="polite">
              {isLoading && !rows.length
                ? "Loading shipments…"
                : `${isLoading ? "Updating… " : ""}Showing ${rows.length} of ${shipments.length}${
                    shipments.length >= 1000 ? " (first 1,000 — narrow the date range)" : ""
                  }`}
            </p>
          </div>
        )}
      </div>
      {selection && selectedShipment && (
        <CustomerShipmentDialog
          key={selection.id + selection.action}
          shipment={selectedShipment}
          action={selection.action}
          close={() => setSelection(null)}
        />
      )}
    </Panel>
  );
}
