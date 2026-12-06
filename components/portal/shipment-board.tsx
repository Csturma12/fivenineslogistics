"use client";
import { useMemo, useRef, useState } from "react";
import useSWR from "swr";
import { ArrowDown, ArrowUp, ArrowUpDown, Check, Loader2, Plus, Search, X } from "lucide-react";
import type { LoadDocumentKind, PortalShipment, ReferenceType } from "@/lib/portal-shipments";
import { uploadDocument } from "@/lib/portal-upload-client";
import { Empty, Panel } from "./workspace-ui";
import { sampleShipments } from "@/lib/portal-sample-shipments";
import { CustomerShipmentDialog, type ShipmentAction } from "./customer-shipment-actions";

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
        title={added ? `${count} ${name} file${count === 1 ? "" : "s"} on file. Click to add another.` : `Add ${name} for load ${loadNumber}`}
        aria-label={`Upload ${name} for load ${loadNumber}${added ? ` (${count} on file)` : ""}`}
        className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-[10.5px] font-semibold uppercase tracking-wide ring-1 ring-inset transition disabled:cursor-not-allowed disabled:opacity-50 ${
          added
            ? "bg-emerald-50 text-emerald-700 ring-emerald-200 hover:bg-emerald-100"
            : "bg-[#14365b] text-white ring-[#14365b] hover:bg-[#24568a]"
        }`}
      >
        {busy ? (
          <Loader2 className="size-3 animate-spin" aria-hidden="true" />
        ) : added ? (
          <Check className="size-3" aria-hidden="true" />
        ) : (
          <Plus className="size-3" aria-hidden="true" />
        )}
        {busy ? "Uploading…" : `Upload ${name}`}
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

type Preset = "next7" | "last7" | "last30" | "last90" | "year" | "all" | "custom";
type SortKey = "stage" | "loadNumber" | "customer" | "carrier" | "pickup" | "origin" | "destination" | "delivery" | "equipment" | "weight" | "po" | "amount";

const money = (value: number | null) =>
  value == null ? "—" : value.toLocaleString("en-US", { style: "currency", currency: "USD" });

const FILE_LABEL = { invoice: "Invoice", pod: "Signed POD", bol: "BOL" } as const;

function FileLinks({ shipment, kinds }: { shipment: PortalShipment; kinds: (keyof typeof FILE_LABEL)[] }) {
  const files = shipment.files.filter((f) => kinds.includes(f.kind));
  if (!files.length) return <span className="text-slate-400">—</span>;
  return (
    <span className="flex flex-wrap gap-1.5">
      {files.map((f) => (
        <a
          key={f.href}
          href={f.href}
          target="_blank"
          rel="noreferrer"
          title={f.name}
          aria-label={`${FILE_LABEL[f.kind]} for load ${shipment.loadNumber}`}
          className="whitespace-nowrap rounded border border-emerald-300 bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-800 hover:bg-emerald-100"
        >
          {FILE_LABEL[f.kind]}
        </a>
      ))}
    </span>
  );
}

const PRESETS: { value: Preset; label: string }[] = [
  { value: "next7", label: "Next 7 days" },
  { value: "last7", label: "Last 7 days" },
  { value: "last30", label: "Last 30 days" },
  { value: "last90", label: "Last 90 days" },
  { value: "year", label: "Last year" },
  { value: "all", label: "All time" },
  { value: "custom", label: "Custom range" },
];

const field =
  "h-9 rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-900 focus:outline-2 focus:outline-blue-500";
const label = "mb-1 block font-mono text-[10px] uppercase tracking-[.16em] text-slate-500";

function isoOffset(days: number) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function presetRange(preset: Preset): { from: string; to: string } {
  switch (preset) {
    case "next7":
      return { from: isoOffset(0), to: isoOffset(7) };
    case "last7":
      return { from: isoOffset(-7), to: isoOffset(0) };
    case "last30":
      return { from: isoOffset(-30), to: isoOffset(0) };
    case "last90":
      return { from: isoOffset(-90), to: isoOffset(0) };
    case "year":
      return { from: isoOffset(-365), to: isoOffset(0) };
    default:
      return { from: "", to: "" };
  }
}

const shortDate = (iso: string | null) =>
  iso
    ? new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })
    : "—";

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
  view = "loads",
}: {
  role: "customer" | "carrier";
  staff: boolean;
  preview?: boolean;
  /** "documents" lists only loads with an invoice or POD to download. */
  view?: "loads" | "documents";
}) {
  // Test mode never calls the live API; it shows fictional loads instead.
  const sample = preview ? sampleShipments(role) : null;
  const [preset, setPreset] = useState<Preset>("last90");
  const [from, setFrom] = useState(() => presetRange("last90").from);
  const [to, setTo] = useState(() => presetRange("last90").to);
  const [customer, setCustomer] = useState("");
  const [refType, setRefType] = useState<ReferenceType>(staff ? "po" : "any");
  const [ref, setRef] = useState("");
  const [applied, setApplied] = useState({ from, to, customer, refType, ref });
  const [stage, setStage] = useState<string | null>(null);
  const [selection, setSelection] = useState<{ id: string; action: ShipmentAction } | null>(null);
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" }>({ key: "pickup", dir: "desc" });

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

  const shipments = sample ?? data?.shipments ?? [];
  const showCustomer = data?.showCustomer ?? role === "customer";
  const counts = useMemo(() => {
    const c = new Map<string, number>();
    for (const s of shipments) {
      const key = s.status;
      c.set(key, (c.get(key) ?? 0) + 1);
    }
    return c;
  }, [shipments]);
  const statuses = new Set(counts.keys());
  if (stage) statuses.add(stage);
  const statusOptions = Array.from(statuses).sort().map(value => ({
    value, label: value, pill: "bg-slate-100 text-slate-800 ring-slate-300",
  }));
  const selectedShipment = selection && shipments.find(s => s.id === selection.id);

  const documentsView = view === "documents" && !carrierView;
  const rows = useMemo(() => {
    const staged = stage ? shipments.filter((s) => s.status === stage) : shipments;
    const filtered = documentsView ? staged.filter((s) => s.files.length > 0) : staged;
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
  }, [shipments, stage, sort, documentsView]);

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
    const range = presetRange("last90");
    setPreset("last90");
    setFrom(range.from);
    setTo(range.to);
    setCustomer("");
    setRefType(staff ? "po" : "any");
    setRef("");
    setStage(null);
    setApplied({ ...range, customer: "", refType: staff ? "po" : "any", ref: "" });
  };

  const toggleSort = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" }));

  const docsDone = (text: string, ok: boolean) => {
    setNotice({ text, ok });
    if (ok) void mutate();
  };

  const amountLabel = carrierView ? "Your pay" : "Cost";
  // Customers and carriers get the short list they asked for: lane, dates,
  // their own dollar figure, tracking and paperwork. Staff keep every column.
  const columns: { key: SortKey; label: string; align?: "right" }[] = staff
    ? [
        { key: "stage" as const, label: "Status" },
        { key: "loadNumber", label: "Load #" },
        ...(showCustomer ? [{ key: "customer" as const, label: "Customer" }] : []),
        { key: "carrier", label: "Carrier" },
        { key: "pickup", label: "Pickup" },
        { key: "origin", label: "Origin" },
        { key: "destination", label: "Destination" },
        { key: "delivery", label: "Delivery" },
        { key: "equipment", label: "Equipment" },
        { key: "weight", label: "Weight", align: "right" },
        { key: "po", label: "PO #" },
        { key: "amount", label: amountLabel, align: "right" },
      ]
    : documentsView
      ? [
          { key: "loadNumber", label: "Load #" },
          { key: "po", label: "PO #" },
          { key: "origin", label: "Lane" },
          { key: "delivery", label: "Delivered" },
        ]
      : [
          { key: "stage" as const, label: "Status" },
          { key: "loadNumber", label: "Load #" },
          ...(carrierView ? [] : [{ key: "po" as const, label: "PO #" }]),
          { key: "origin", label: "Lane" },
          { key: "pickup", label: "Pickup" },
          { key: "delivery", label: "Delivery" },
          { key: "amount", label: amountLabel, align: "right" },
        ];
  const cell = (s: PortalShipment, key: SortKey) => {
    switch (key) {
      case "stage":
        return (
          <span className="inline-block rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-800 ring-1 ring-inset ring-slate-300">
            {s.status}
          </span>
        );
      case "loadNumber":
        return <span className="font-mono text-blue-700">{s.loadNumber}</span>;
      case "customer":
        return <span className="font-medium text-slate-900" title={s.customer || ""}>{s.customer || "—"}</span>;
      case "carrier":
        return s.carrier || <span className="italic text-slate-400">Not assigned</span>;
      case "pickup":
        return <span className="tabular-nums">{shortDate(s.pickup)}</span>;
      case "delivery":
        return <span className="tabular-nums">{shortDate(s.delivery)}</span>;
      case "origin":
        return staff ? s.origin : <span className="font-medium text-slate-900">{s.origin} → {s.destination}</span>;
      case "destination":
        return s.destination;
      case "equipment":
        return s.equipment || "—";
      case "weight":
        return <span className="tabular-nums">{s.weight ? `${s.weight.toLocaleString()} lb` : "—"}</span>;
      case "po":
        return <span className="font-mono">{s.po || "—"}</span>;
      case "amount":
        return <span className="font-medium tabular-nums text-slate-900">{money(s.amount)}</span>;
    }
  };

  return (
    <Panel
      eyebrow={role === "carrier" ? "Your hauled freight" : documentsView ? "Invoices and signed PODs" : "Your freight"}
      title={documentsView ? "Documents" : "My loads"}
    >
      <div className="flex flex-col gap-5">
        <div role="group" aria-label="Filter by status" className={documentsView ? "hidden" : "flex flex-wrap items-center gap-2"}>
          <button
            type="button"
            aria-pressed={stage === null}
            onClick={() => setStage(null)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium ring-1 ring-inset transition ${stage === null ? "bg-[#14365b] text-white ring-[#14365b]" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"}`}
          >
            <span className="font-mono tabular-nums">{shipments.length}</span> All
          </button>
          {statusOptions.map((s) => (
            <button
              key={s.value}
              type="button"
              aria-pressed={stage === s.value}
              onClick={() => setStage(stage === s.value ? null : s.value)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium ring-1 ring-inset transition ${stage === s.value ? "bg-[#14365b] text-white ring-[#14365b]" : `${s.pill} hover:brightness-95`}`}
            >
              <span className="font-mono tabular-nums">{counts.get(s.value) || 0}</span> {s.label}
            </button>
          ))}
        </div>

        <form
          className="flex flex-wrap items-end gap-x-4 gap-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4"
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
              {staff || preset === "custom" ? <>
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
              </> : null}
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
              {staff ? "Reference" : "Find a load"}
            </label>
            <div className="flex items-center gap-2">
              {staff ? <select
                aria-label="Reference type"
                className={field}
                value={refType}
                onChange={(e) => setRefType(e.target.value as ReferenceType)}
              >
                <option value="po">PO #</option>
                <option value="load">Load #</option>
                <option value="any">Any reference</option>
              </select> : null}
              <input
                id="sb-ref"
                className={`${field} ${staff ? "w-40" : "w-52"}`}
                value={ref}
                maxLength={40}
                onChange={(e) => setRef(e.target.value)}
                placeholder={staff ? "Enter number" : "PO or load number"}
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#14365b] px-3.5 text-sm font-medium text-white hover:bg-[#24568a]"
            >
              <Search className="size-3.5" aria-hidden="true" />
              Search
            </button>
            <button
              type="button"
              onClick={clear}
              className="inline-flex h-9 items-center gap-1.5 rounded-md px-2.5 text-sm text-slate-600 hover:text-slate-900"
            >
              <X className="size-3.5" aria-hidden="true" />
              Clear
            </button>
          </div>
        </form>

        {carrierView && notice ? (
          <p
            role={notice.ok ? "status" : "alert"}
            className={`flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-sm ${notice.ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-800"}`}
          >
            {notice.text}
            <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss message" className="opacity-70 hover:opacity-100">
              <X className="size-3.5" aria-hidden="true" />
            </button>
          </p>
        ) : null}

        {preview ? (
          <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            Sample loads only. Links and uploads do nothing in test mode.
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            {error.message}
          </p>
        ) : data?.notice ? (
          <Empty>{data.notice}</Empty>
        ) : (
          <div className="overflow-hidden rounded-lg border border-slate-200">
            <div className="max-h-[70vh] overflow-auto">
              <table className={`w-full ${staff ? "min-w-[960px]" : "min-w-[720px]"} border-collapse text-left text-[13px]`}>
                <thead className="sticky top-0 z-10 bg-slate-100 text-slate-600">
                  <tr>
                    {columns.map((c) => {
                      const active = sort.key === c.key;
                      const Icon = !active ? ArrowUpDown : sort.dir === "asc" ? ArrowUp : ArrowDown;
                      return (
                        <th
                          key={c.key}
                          scope="col"
                          aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
                          className={`whitespace-nowrap px-3 py-2.5 font-medium ${c.align === "right" ? "text-right" : ""}`}
                        >
                          <button
                            type="button"
                            onClick={() => toggleSort(c.key)}
                            className={`inline-flex items-center gap-1 hover:text-slate-900 ${active ? "text-[#14365b]" : ""}`}
                          >
                            {c.label}
                            <Icon className={`size-3 ${active ? "" : "opacity-40"}`} aria-hidden="true" />
                          </button>
                        </th>
                      );
                    })}
                    {documentsView ? (
                      <>
                        <th scope="col" className="whitespace-nowrap px-3 py-2.5 font-medium">Invoice</th>
                        <th scope="col" className="whitespace-nowrap px-3 py-2.5 font-medium">Signed POD</th>
                        <th scope="col" className="whitespace-nowrap px-3 py-2.5 font-medium">BOL</th>
                      </>
                    ) : (
                      <>
                        {staff && !carrierView ? (
                          <th scope="col" className="whitespace-nowrap px-3 py-2.5 font-medium">POD</th>
                        ) : null}
                        {!staff && <th scope="col" className="px-3 py-2.5 font-medium">Tracking</th>}
                        {!staff && <th scope="col" className="px-3 py-2.5 font-medium">Documents</th>}
                      </>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {rows.map((s) => {
                    return (
                      <tr key={s.id} className="hover:bg-blue-50/40">
                        {columns.map((c) => (
                          <td
                            key={c.key}
                            className={`max-w-64 truncate whitespace-nowrap px-3 py-2 ${c.align === "right" ? "text-right" : ""}`}
                          >
                            {cell(s, c.key)}
                          </td>
                        ))}
                        {documentsView ? (
                          <>
                            <td className="px-3 py-2"><FileLinks shipment={s} kinds={["invoice"]} /></td>
                            <td className="px-3 py-2"><FileLinks shipment={s} kinds={["pod"]} /></td>
                            <td className="px-3 py-2"><FileLinks shipment={s} kinds={["bol"]} /></td>
                          </>
                        ) : (
                          <>
                            {staff && !carrierView ? (
                              <td className="whitespace-nowrap px-3 py-2">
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
                            ) : null}
                            {!staff && (
                              <td className="px-3 py-2">
                                <a
                                  href={s.trackingUrl ?? `/portal/${carrierView ? "carrier" : "customer"}/track/${s.id}`}
                                  {...(s.trackingUrl ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                                  aria-label={"Track load " + s.loadNumber}
                                  className="whitespace-nowrap rounded border border-slate-300 px-2 py-1 text-xs text-blue-800 hover:bg-blue-50"
                                >
                                  Track load
                                </a>
                              </td>
                            )}
                            {carrierView && !staff && (
                              <td className="px-3 py-2">
                                <div className="flex items-center gap-2 whitespace-nowrap">
                                  {(["pod", "invoice"] as const).map((kind) => (
                                    <LoadDocButton key={kind} kind={kind} loadNumber={s.loadNumber}
                                      count={s.uploads[kind]} disabled={s.loadNumber === "—"} onDone={docsDone} />
                                  ))}
                                </div>
                              </td>
                            )}
                            {!carrierView && !staff && (
                              <td className="px-3 py-2">
                                <div className="flex items-center gap-1.5">
                                  <FileLinks shipment={s} kinds={["invoice", "pod"]} />
                                  <button
                                    type="button"
                                    aria-label={"Documents for load " + s.loadNumber}
                                    onClick={() => setSelection({ id: s.id, action: "Documents" })}
                                    className="whitespace-nowrap rounded border border-slate-300 px-2 py-1 text-xs text-blue-800 hover:bg-blue-50"
                                  >
                                    {s.files.length ? "More" : "Documents"}
                                  </button>
                                </div>
                              </td>
                            )}
                          </>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {!rows.length ? (
                <p className="p-8 text-center text-sm text-slate-500">
                  {isLoading
                    ? "Loading…"
                    : documentsView
                      ? "No invoices or signed PODs for these dates yet. They appear here as soon as they are filed on a load."
                      : "No loads match these filters."}
                </p>
              ) : null}
            </div>
            <p className="border-t border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500" aria-live="polite">
              {isLoading && rows.length ? "Updating… " : ""}
              {documentsView ? `${rows.length} load${rows.length === 1 ? "" : "s"} with documents` : `Showing ${rows.length} of ${shipments.length}`}
              {shipments.length >= 1000 ? " (first 1,000 — narrow the date range)" : ""}
            </p>
          </div>
        )}
      </div>
      {selection && selectedShipment && <CustomerShipmentDialog key={selection.id + selection.action}
        shipment={selectedShipment} action={selection.action} close={() => setSelection(null)} />}
    </Panel>
  );
}
