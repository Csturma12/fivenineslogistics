"use client";
import type { ReactNode } from "react";
import { ExternalLink, FileText } from "lucide-react";
import type { PortalDoc, PortalLoad } from "@/lib/portal-contract";

export const button =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-[#12345a] px-4 py-2 text-sm font-medium text-white shadow-xs transition hover:bg-[#174e83] disabled:cursor-wait disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1768b2]";
export const secondary =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-[#12345a] transition hover:bg-slate-50 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1768b2]";
export const input =
  "mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#1768b2] focus:outline-2 focus:outline-[#1768b2]/30";
export type Act = (body: Record<string, unknown>) => Promise<boolean>;
export type Upload = (data: FormData) => Promise<boolean>;

const DOC_KIND_LABELS: Record<string, string> = {
  bol: "Bill of Lading",
  po: "Purchase Order",
  packing_list: "Packing List",
  other: "Other",
  pod: "Proof of Delivery (POD)",
  invoice: "Invoice",
  packet: "Carrier Packet",
  combined: "Combined Packet",
  coi: "COI",
  w9: "W-9",
  noa: "NOA",
};

export const documentKindLabel = (kind: string) => {
  const key = kind.trim().toLowerCase();
  if (Object.hasOwn(DOC_KIND_LABELS, key)) return DOC_KIND_LABELS[key];
  return kind
    .replaceAll("_", " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
};

const docDateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "America/Chicago",
});

function formatDocDate(iso?: string | null) {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (!Number.isFinite(parsed.getTime())) return null;
  return docDateFormatter.format(parsed);
}

const BADGE_TONES = {
  emerald: {
    pill: "bg-emerald-50 text-emerald-800 ring-emerald-200",
    dot: "bg-emerald-500",
  },
  blue: {
    pill: "bg-blue-50 text-blue-800 ring-blue-200",
    dot: "bg-blue-500",
  },
  amber: {
    pill: "bg-amber-50 text-amber-900 ring-amber-200",
    dot: "bg-amber-500",
  },
  rose: {
    pill: "bg-rose-50 text-rose-800 ring-rose-200",
    dot: "bg-rose-500",
  },
  slate: {
    pill: "bg-slate-100 text-slate-700 ring-slate-200",
    dot: "bg-slate-400",
  },
} as const;

type BadgeTone = keyof typeof BADGE_TONES;

function badgeToneFor(value: string): BadgeTone {
  const key = value.trim().toLowerCase().replaceAll(" ", "_");
  if (["approved", "confirmed", "delivered", "verified", "completed", "accepted"].includes(key)) {
    return "emerald";
  }
  if (["in_transit", "dispatched", "submitted", "covered", "available", "active", "invited"].includes(key)) {
    return "blue";
  }
  if (
    [
      "changes_requested",
      "countered",
      "draft",
      "uncovered",
      "new",
      "reviewing",
      "awaiting_dispatch",
      "awaiting_invitation",
      "pending",
      "pending_review",
      "open",
    ].includes(key)
  ) {
    return "amber";
  }
  if (["suspended", "declined", "cancelled", "canceled", "rejected", "expired"].includes(key)) {
    return "rose";
  }
  return "slate";
}

export function Panel({
  title,
  eyebrow,
  children,
}: {
  title: string;
  eyebrow?: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-7">
      {eyebrow ? (
        <p className="mb-1.5 font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-[#1768b2]">
          {eyebrow}
        </p>
      ) : null}
      <h2 className="mb-5 text-xl font-semibold tracking-tight text-[#12345a]">
        {title}
      </h2>
      {children}
    </section>
  );
}
export function Empty({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-lg border border-dashed border-slate-300 bg-slate-50/80 p-6 text-sm leading-6 text-slate-600">
      {children}
    </p>
  );
}
export function Badge({ value }: { value: string }) {
  const tone = BADGE_TONES[badgeToneFor(value)];
  const label = value
    .replaceAll("_", " ")
    .replace(/^\w/, (ch) => ch.toUpperCase());
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${tone.pill}`}
    >
      <span className={`size-1.5 shrink-0 rounded-full ${tone.dot}`} aria-hidden="true" />
      {label}
    </span>
  );
}
export function Field({
  label,
  name,
  value = "",
  type = "text",
  required = false,
  maxLength = 1000,
}: {
  label: string;
  name: string;
  value?: string;
  type?: string;
  required?: boolean;
  maxLength?: number;
}) {
  return (
    <label className="block text-sm font-medium text-slate-700">
      {label}
      <input
        className={input}
        name={name}
        defaultValue={value}
        type={type}
        required={required}
        maxLength={maxLength}
      />
    </label>
  );
}
export function DocumentList({
  docs,
  company = false,
  readOnlySamples = false,
}: {
  docs: PortalDoc[];
  company?: boolean;
  readOnlySamples?: boolean;
}) {
  return docs.length ? (
    <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
      {docs.map((doc) => {
        const kindLabel = !company && doc.kind ? documentKindLabel(doc.kind) : null;
        const displayName = doc.title || doc.name || kindLabel || "Document";
        const uploaded = formatDocDate(doc.created_at);
        const reviewed = formatDocDate(doc.reviewed_at);
        return (
          <li key={doc.id} className="px-4 py-3.5 transition-colors hover:bg-slate-50/70">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-md bg-slate-100 text-[#12345a]">
                  <FileText className="size-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    {kindLabel ? (
                      <span className="inline-block rounded bg-slate-100 px-2 py-0.5 font-mono text-[10.5px] font-medium uppercase tracking-wide text-slate-700">
                        {kindLabel}
                      </span>
                    ) : null}
                    {readOnlySamples ? (
                      <span className="truncate text-sm font-medium text-slate-700">
                        {displayName}{" "}
                        <span className="font-normal text-slate-500">· Sample only</span>
                      </span>
                    ) : (
                      <a
                        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1768b2] underline-offset-4 hover:underline"
                        href={`/api/portal/documents?id=${doc.id}${company ? "&company=1" : ""}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <span className="break-all">{displayName}</span>
                        <ExternalLink className="size-3.5 shrink-0 opacity-70" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                  {uploaded ? (
                    <p className="mt-1 text-xs text-slate-500">Uploaded {uploaded}</p>
                  ) : null}
                </div>
              </div>
            </div>
            {!company && doc.kind === "combined" ? (
              <p className="mt-2.5 rounded-md bg-slate-50 px-3 py-2 text-xs leading-5 text-slate-600">
                {reviewed
                  ? `Staff reviewed ${reviewed} · Confirmed contents: ${doc.included_kinds?.length ? doc.included_kinds.map(documentKindLabel).join(", ") : "none confirmed"}.`
                  : "Received — awaiting staff review of the documents inside."}
              </p>
            ) : null}
          </li>
        );
      })}
    </ul>
  ) : (
    <Empty>No documents have been added yet.</Empty>
  );
}
export const usd = (amount: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(amount);
export const lane = (load?: PortalLoad) =>
  load
    ? `${load.origin_city}, ${load.origin_state} → ${load.dest_city}, ${load.dest_state}`
    : "Load no longer on the open board";
export function LoadFacts({ load }: { load: PortalLoad }) {
  return (
    <dl className="my-4 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
      {[
        ["Pickup", load.pickup_date || "Confirm with dispatch"],
        ["Delivery", load.delivery_date || "Confirm with dispatch"],
        ["Equipment", load.equipment || "Contact dispatch"],
        [
          "Weight",
          load.weight_lbs
            ? `${Number(load.weight_lbs).toLocaleString()} lb`
            : "Not provided",
        ],
        ...(load.rate_usd !== undefined
          ? [["Rate", load.rate_usd ? usd(load.rate_usd) : "Call for rate"]]
          : []),
        ...(load.dimensions ? [["Dimensions", load.dimensions]] : []),
      ].map(([label, value]) => (
        <div key={label}>
          <dt className="mb-1 font-mono text-[10px] uppercase tracking-wider text-slate-500">
            {label}
          </dt>
          <dd className="font-medium text-slate-800">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
