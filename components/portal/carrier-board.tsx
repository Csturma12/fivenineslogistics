"use client";
import { Fragment, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronLeft,
  ChevronRight,
  Gavel,
  Search,
  X,
  Zap,
} from "lucide-react";
import { carrierLoadRef, filterCarrierLoads } from "@/lib/portal-board";
import { HIGHWAY_ONBOARDING_EMAIL, highwayOnboardingMailto } from "@/lib/portal-highway-onboarding";
import {
  centralToday,
  setupMissing,
  type PortalLoad,
  type Profile,
  type Workspace,
} from "@/lib/portal-contract";
import { pickupWindow } from "@/lib/portal-load-window";
import { groupOf, TAI_EQUIPMENT_GROUPS } from "@/lib/tai-equipment";
import { Badge, button, secondary, input, Empty, lane, Panel, usd, type Act } from "./workspace-ui";

const field =
  "h-9 rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-900 focus:outline-2 focus:outline-blue-500";
const label = "mb-1 block font-mono text-[10px] uppercase tracking-[.16em] text-slate-500";

type SortKey = "ref" | "pickup" | "origin" | "destination" | "delivery" | "equipment" | "weight" | "rate";

type BoardDraft = {
  search: string;
  pickupFrom: string;
  pickupThrough: string;
  origin: string;
  destination: string;
  equipment: string;
  equipmentGroup: string;
};

const EMPTY_DRAFT: BoardDraft = {
  search: "",
  pickupFrom: "",
  pickupThrough: "",
  origin: "",
  destination: "",
  equipment: "",
  equipmentGroup: "",
};

const shortDate = (iso: string | null) =>
  iso
    ? new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })
    : "—";

function shiftIsoDate(iso: string, days: number): string {
  const [year, month, day] = iso.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

const displayRate = (l: PortalLoad): number | null => {
  if (l.auto_book && l.carrier_offer_usd != null) return l.carrier_offer_usd;
  if (l.rate_usd != null && l.rate_usd > 0) return l.rate_usd;
  return null;
};

const sortValue = (l: PortalLoad, key: SortKey): string | number | null => {
  switch (key) {
    case "ref": return carrierLoadRef(l);
    case "pickup": return l.pickup_date;
    case "delivery": return l.delivery_date;
    case "origin": return `${l.origin_city}, ${l.origin_state}`;
    case "destination": return `${l.dest_city}, ${l.dest_state}`;
    case "equipment": return l.equipment;
    case "weight": return l.weight_lbs;
    case "rate": return displayRate(l);
  }
};

function RateBadge({ load }: { load: PortalLoad }) {
  if (load.auto_book && load.carrier_offer_usd != null) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-800 ring-1 ring-inset ring-emerald-200">
        <Zap className="size-3 shrink-0" aria-hidden="true" />
        Auto-book {usd(load.carrier_offer_usd)}
      </span>
    );
  }
  if (load.rate_usd != null && load.rate_usd > 0) {
    return (
      <span className="font-mono text-[13px] font-semibold tabular-nums text-[#14365b]">
        {usd(load.rate_usd)}
      </span>
    );
  }
  return <span className="text-xs text-slate-400">Open to bids</span>;
}

function LoadMetaChips({ load }: { load?: PortalLoad }) {
  if (!load) return null;
  const parts: string[] = [];
  if (load.pickup_date) parts.push(`Pickup ${shortDate(load.pickup_date)}`);
  if (load.equipment) parts.push(load.equipment);
  if (load.weight_lbs) parts.push(`${load.weight_lbs.toLocaleString()} lb`);
  if (load.dimensions) parts.push(load.dimensions);
  if (!parts.length) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {parts.map((part) => (
        <span
          key={part}
          className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600"
        >
          {part}
        </span>
      ))}
    </div>
  );
}

function BidPanel({
  load,
  profile,
  busy,
  bookingOpen,
  onToggleBooking,
  onClose,
  act,
}: {
  load: PortalLoad;
  profile: Profile;
  busy: boolean;
  bookingOpen: boolean;
  onToggleBooking: (open: boolean) => void;
  onClose: () => void;
  act: Act;
}) {
  return (
    <div className="space-y-3">
      {load.dimensions ? (
        <p className="text-xs text-slate-600">
          <span className="font-mono uppercase tracking-wider text-slate-500">Dimensions:</span>{" "}
          <span className="font-medium text-slate-800">{load.dimensions}</span>
        </p>
      ) : null}
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          if (await act({ action: "submit", loadId: load.id, amount: f.get("amount"), note: f.get("note") }))
            onClose();
        }}
      >
        <label className="block text-xs font-medium text-slate-600">
          Your bid (USD)
          <input
            aria-label={`Bid for ${lane(load)}`}
            className={`${input} max-w-36`}
            name="amount"
            type="number"
            min="0.01"
            max="1000000"
            step="0.01"
            required
            autoFocus
            disabled={busy}
          />
        </label>
        <label className="block min-w-52 flex-1 text-xs font-medium text-slate-600 sm:flex-none">
          Optional note
          <input
            className={`${input} sm:w-64`}
            name="note"
            maxLength={1000}
            disabled={busy}
            placeholder="Truck ready time, equipment notes"
          />
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <button className={button} disabled={busy}>
            {busy ? "Sending…" : "Send bid"}
          </button>
          <button type="button" className={secondary} onClick={onClose}>
            Cancel
          </button>
          {load.auto_book && load.carrier_offer_usd != null ? (
            <button
              type="button"
              className="inline-flex items-center gap-1.5 rounded-md border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-900 transition hover:bg-emerald-100 disabled:opacity-50"
              disabled={busy}
              onClick={() => onToggleBooking(true)}
            >
              <Zap className="size-3.5" aria-hidden="true" />
              Auto-book at {usd(load.carrier_offer_usd)}
            </button>
          ) : null}
        </div>
        <p className="basis-full text-xs leading-5 text-slate-600">
          Dispatch receives your bid with {profile.details.contact}, {profile.details.phone} and {profile.email}. This is not a rate confirmation.
        </p>
      </form>
      {bookingOpen && load.carrier_offer_usd != null ? (
        <div className="rounded-lg border border-blue-200 bg-white p-4" role="group" aria-label="Confirm reservation">
          <p className="mb-3 text-sm leading-6 text-slate-800">
            Reserve this load at <strong>{usd(load.carrier_offer_usd)}</strong>? It leaves the open board and goes to dispatch.
            Do not dispatch a truck until assignment is confirmed.
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              className={button}
              disabled={busy}
              onClick={async () => {
                if (await act({ action: "auto_book", loadId: load.id, amount: load.carrier_offer_usd })) {
                  onToggleBooking(false);
                  onClose();
                }
              }}
            >
              Confirm reservation
            </button>
            <button type="button" className={secondary} onClick={() => onToggleBooking(false)}>
              Cancel
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function CarrierBoard({
  data,
  act,
  busy,
  pickupFrom: windowFrom = centralToday(),
  onPickupFromChange,
  onOpenSetup,
}: {
  data: Workspace;
  act: Act;
  busy: boolean;
  pickupFrom?: string;
  onPickupFromChange?: (date: string) => void;
  onOpenSetup?: () => void;
}) {
  const [draft, setDraft] = useState<BoardDraft>(EMPTY_DRAFT);
  const [applied, setApplied] = useState<BoardDraft>(EMPTY_DRAFT);
  const [bidding, setBidding] = useState<string | null>(null);
  const [booking, setBooking] = useState<string | null>(null);
  const [confirmingCounter, setConfirmingCounter] = useState<string | null>(null);
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" }>({ key: "pickup", dir: "asc" });

  const p = data.profile!;
  const today = centralToday();
  const missingApproval = setupMissing(p, data.documents, today);
  const ready = data.staff || (
    p.status === "approved" &&
    p.highway_status === "verified" &&
    !missingApproval.length
  );
  const pickupRange = pickupWindow(windowFrom);
  const windowReady = !data.loadWindow || data.loadWindow.from === pickupRange.from;
  const equipmentTypes = [...new Set(data.loads.map((l) => l.equipment).filter(
    (type): type is string => !!type,
  ))].sort();
  const bidLoads = new Set(data.bids.filter((b) => b.status !== "denied").map((b) => b.load_id));
  const counteredCount = data.bids.filter((b) => b.status === "countered").length;

  const rows = useMemo(() => {
    const filtered = filterCarrierLoads(windowReady ? data.loads : [], applied)
      .filter((l) => !applied.equipment || l.equipment === applied.equipment)
      .filter((l) => !applied.equipmentGroup || (!!l.equipment && groupOf(l.equipment) === applied.equipmentGroup));
    const dir = sort.dir === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      const av = sortValue(a, sort.key);
      const bv = sortValue(b, sort.key);
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      if (typeof av === "number" && typeof bv === "number") return (av - bv) * dir;
      return String(av).localeCompare(String(bv), undefined, { numeric: true }) * dir;
    });
  }, [data.loads, windowReady, applied, sort]);

  const set = (key: keyof BoardDraft) => (e: { target: { value: string } }) =>
    setDraft((d) => ({
      ...d,
      [key]: e.target.value,
      ...(key === "equipment" ? { equipmentGroup: "" } : {}),
    }));

  const selectEquipmentGroup = (group: string) => {
    const nextGroup = applied.equipmentGroup === group ? "" : group;
    const next = { ...draft, equipmentGroup: nextGroup, equipment: "" };
    setDraft(next);
    setApplied((prev) => ({ ...prev, equipmentGroup: nextGroup, equipment: "" }));
  };

  const clear = () => {
    setDraft(EMPTY_DRAFT);
    setApplied(EMPTY_DRAFT);
  };

  const shiftWindow = (days: number) => {
    if (!onPickupFromChange) return;
    const shifted = shiftIsoDate(pickupRange.from, days);
    const nextFrom = shifted < today ? today : shifted;
    setDraft((d) => ({ ...d, pickupFrom: "", pickupThrough: "" }));
    setApplied((a) => ({ ...a, pickupFrom: "", pickupThrough: "" }));
    onPickupFromChange(nextFrom);
  };

  const resetWindowToToday = () => {
    if (!onPickupFromChange) return;
    setDraft((d) => ({ ...d, pickupFrom: "", pickupThrough: "" }));
    setApplied((a) => ({ ...a, pickupFrom: "", pickupThrough: "" }));
    onPickupFromChange(today);
  };

  const toggleSort = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" }));

  const hasActiveFilters = Boolean(
    applied.search || applied.pickupFrom || applied.pickupThrough ||
    applied.origin || applied.destination || applied.equipment || applied.equipmentGroup,
  );

  const columns: { key: SortKey; label: string; align?: "right" }[] = [
    { key: "ref", label: "Load #" },
    { key: "pickup", label: "Pickup" },
    { key: "origin", label: "Origin" },
    { key: "destination", label: "Destination" },
    { key: "delivery", label: "Delivery" },
    { key: "equipment", label: "Equipment" },
    { key: "weight", label: "Weight", align: "right" },
    { key: "rate", label: "Rate / Offer", align: "right" },
  ];
  const allLoads = [...data.loads, ...(data.historyLoads || [])];

  return (
    <div className="space-y-6">
      <div className="rounded-xl bg-[#14365b] p-6 text-white sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div>
            <h2 className="text-2xl font-semibold">Find your next lane.</h2>
            <p className="my-3 max-w-xl text-sm leading-6 text-blue-100">
              Pick a load below and send your bid. It goes straight to our dispatch team,
              who confirm assignment and send the rate confirmation before a truck rolls.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <a
                href="#carrier-loads"
                className="inline-flex items-center gap-1.5 rounded-md bg-white px-4 py-2 text-sm font-semibold text-[#14365b] transition hover:bg-blue-50"
              >
                View open loads →
              </a>
              {counteredCount > 0 ? (
                <a
                  href="#carrier-bids"
                  className="inline-flex items-center gap-1.5 rounded-md border border-amber-300/60 bg-amber-400/15 px-3.5 py-2 text-xs font-semibold text-amber-100 hover:bg-amber-400/25"
                >
                  {counteredCount} counteroffer{counteredCount === 1 ? "" : "s"} awaiting reply
                </a>
              ) : null}
            </div>
          </div>
          {ready ? (
            <dl className="grid grid-cols-3 gap-3 text-center sm:min-w-64">
              <div className="rounded-lg border border-white/15 bg-white/10 px-3 py-2.5">
                <dt className="font-mono text-[10px] uppercase tracking-wider text-blue-200">Open</dt>
                <dd className="mt-1 font-mono text-xl font-semibold tabular-nums">{windowReady ? data.loads.length : "—"}</dd>
              </div>
              <div className="rounded-lg border border-white/15 bg-white/10 px-3 py-2.5">
                <dt className="font-mono text-[10px] uppercase tracking-wider text-blue-200">Bids</dt>
                <dd className="mt-1 font-mono text-xl font-semibold tabular-nums">{data.bids.length}</dd>
              </div>
              <div className="rounded-lg border border-white/15 bg-white/10 px-3 py-2.5">
                <dt className="font-mono text-[10px] uppercase tracking-wider text-blue-200">Booked</dt>
                <dd className="mt-1 font-mono text-xl font-semibold tabular-nums">{data.bookings.length}</dd>
              </div>
            </dl>
          ) : null}
        </div>
      </div>

      <Panel eyebrow="Carrier opportunities" title="Available loads">
        {!ready ? (
          <Empty>
            <span className="block font-medium text-slate-800">
              Load-board access opens after your documents, insurance and Highway
              setup are approved. Visit Setup &amp; profile to finish your packet.
            </span>
            <span className="mt-3 flex flex-wrap gap-2 text-xs">
              <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium ${!missingApproval.length ? "bg-emerald-50 text-emerald-800" : "bg-slate-200/80 text-slate-700"}`}>
                {!missingApproval.length ? <Check className="size-3" aria-hidden="true" /> : null}
                Docs &amp; insurance: {!missingApproval.length ? "Complete" : `${missingApproval.length} needed`}
              </span>
              <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium ${p.highway_status === "verified" ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-800"}`}>
                {p.highway_status === "verified" ? <Check className="size-3" aria-hidden="true" /> : null}
                Highway: {p.highway_status.replaceAll("_", " ")}
              </span>
              <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium ${p.status === "approved" ? "bg-emerald-50 text-emerald-800" : "bg-blue-50 text-blue-800"}`}>
                {p.status === "approved" ? <Check className="size-3" aria-hidden="true" /> : null}
                Account: {p.status.replaceAll("_", " ")}
              </span>
            </span>
            {p.highway_status !== "verified" ? (
              <span className="mt-3 block">
                To complete Highway setup, email{" "}
                <a className="font-medium text-blue-700 underline" href={highwayOnboardingMailto(p.company)}>
                  {HIGHWAY_ONBOARDING_EMAIL}
                </a>.
              </span>
            ) : null}
            {onOpenSetup ? (
              <span className="mt-4 block">
                <button type="button" className={button} onClick={onOpenSetup}>
                  Go to Setup &amp; profile
                  <ArrowRight className="ml-1.5 size-4" aria-hidden="true" />
                </button>
              </span>
            ) : null}
          </Empty>
        ) : (
          <div id="carrier-loads" className="flex scroll-mt-24 flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div role="group" aria-label="Filter by equipment" className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  aria-pressed={!applied.equipment && !applied.equipmentGroup}
                  onClick={() => {
                    setDraft((d) => ({ ...d, equipment: "", equipmentGroup: "" }));
                    setApplied((a) => ({ ...a, equipment: "", equipmentGroup: "" }));
                  }}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium ring-1 ring-inset transition ${!applied.equipment && !applied.equipmentGroup ? "bg-[#14365b] text-white ring-[#14365b]" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"}`}
                >
                  <span className="font-mono tabular-nums">{windowReady ? data.loads.length : 0}</span> Open loads
                </button>
                {TAI_EQUIPMENT_GROUPS.map((g) => {
                  const count = data.loads.filter((l) => l.equipment && groupOf(l.equipment) === g.label).length;
                  const active = applied.equipmentGroup === g.label;
                  return count ? (
                    <button
                      key={g.label}
                      type="button"
                      aria-pressed={active}
                      onClick={() => selectEquipmentGroup(g.label)}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium ring-1 ring-inset transition ${
                        active
                          ? "bg-[#14365b] text-white ring-[#14365b]"
                          : "bg-blue-50 text-blue-700 ring-blue-200 hover:bg-blue-100"
                      }`}
                    >
                      <span className="font-mono tabular-nums">{count}</span> {g.label}
                    </button>
                  ) : null;
                })}
              </div>

              {onPickupFromChange ? (
                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Pickup window">
                  <button
                    type="button"
                    disabled={busy || pickupRange.from <= today}
                    onClick={() => shiftWindow(-14)}
                    className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <ChevronLeft className="size-3.5" aria-hidden="true" />
                    Previous 2 weeks
                  </button>
                  <button
                    type="button"
                    disabled={busy || pickupRange.from === today}
                    onClick={resetWindowToToday}
                    className="inline-flex h-8 items-center rounded-md border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => shiftWindow(14)}
                    className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    Next 2 weeks
                    <ChevronRight className="size-3.5" aria-hidden="true" />
                  </button>
                </div>
              ) : null}
            </div>

            <form
              className="flex flex-wrap items-end gap-x-4 gap-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4"
              onSubmit={(e) => { e.preventDefault(); setApplied(draft); }}
            >
              <div>
                <label className={label} htmlFor="cb-from">Pickup dates</label>
                <div className="flex flex-wrap items-center gap-2">
                  <input id="cb-from" aria-label="Pickup from" type="date" className={field} min={pickupRange.from} max={pickupRange.through} value={draft.pickupFrom} onChange={set("pickupFrom")} />
                  <span className="text-xs text-slate-500">to</span>
                  <input aria-label="Pickup through" type="date" className={field} min={pickupRange.from} max={pickupRange.through} value={draft.pickupThrough} onChange={set("pickupThrough")} />
                </div>
              </div>
              <div>
                <label className={label} htmlFor="cb-origin">Origin</label>
                <input id="cb-origin" className={`${field} w-36`} value={draft.origin} onChange={set("origin")} placeholder="City or state" />
              </div>
              <div>
                <label className={label} htmlFor="cb-dest">Destination</label>
                <input id="cb-dest" className={`${field} w-36`} value={draft.destination} onChange={set("destination")} placeholder="City or state" />
              </div>
              <div>
                <label className={label} htmlFor="cb-equip">Equipment</label>
                <select id="cb-equip" className={`${field} max-w-52`} value={draft.equipment} onChange={set("equipment")}>
                  <option value="">All equipment</option>
                  {TAI_EQUIPMENT_GROUPS.map((g) => {
                    const groupTypes = equipmentTypes.filter((type) => groupOf(type) === g.label);
                    if (!groupTypes.length) return null;
                    return (
                      <optgroup key={g.label} label={g.label}>
                        {groupTypes.map((type) => (
                          <option key={type} value={type}>{type}</option>
                        ))}
                      </optgroup>
                    );
                  })}
                </select>
              </div>
              <div>
                <label className={label} htmlFor="cb-search">Reference</label>
                <input id="cb-search" type="search" className={`${field} w-40`} value={draft.search} onChange={set("search")} placeholder="Lane or load #" />
              </div>
              <div className="flex items-center gap-2">
                <button type="submit" className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#14365b] px-3.5 text-sm font-medium text-white hover:bg-[#24568a]">
                  <Search className="size-3.5" aria-hidden="true" />
                  Search
                </button>
                {hasActiveFilters || draft !== applied ? (
                  <button type="button" onClick={clear} className="inline-flex h-9 items-center gap-1.5 rounded-md px-2.5 text-sm text-slate-600 hover:text-slate-900">
                    <X className="size-3.5" aria-hidden="true" />
                    Clear
                  </button>
                ) : null}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => act({ action: "refresh_loads", pickupFrom: windowFrom })}
                  className="inline-flex h-9 items-center rounded-md px-2.5 text-sm text-blue-700 hover:text-blue-900 disabled:opacity-50"
                >
                  {busy ? "Refreshing…" : "Refresh"}
                </button>
              </div>
            </form>

            {/* Mobile card layout */}
            <div className="space-y-3 md:hidden">
              {rows.map((load) => {
                const open = bidding === load.id;
                const bid = bidLoads.has(load.id);
                const ref = carrierLoadRef(load);
                return (
                  <article
                    key={load.id}
                    className={`rounded-lg border p-4 transition ${open ? "border-blue-300 bg-blue-50/40" : "border-slate-200 bg-white"}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-blue-700">{ref}</span>
                      <RateBadge load={load} />
                    </div>
                    <h3 className="mt-1.5 text-sm font-semibold text-[#14365b]">
                      {`${load.origin_city}, ${load.origin_state}`.toUpperCase()}{" "}
                      <span className="font-normal text-slate-400">→</span>{" "}
                      {`${load.dest_city}, ${load.dest_state}`.toUpperCase()}
                    </h3>
                    <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                      <div>
                        <dt className="font-mono text-[10px] uppercase tracking-wider text-slate-500">Pickup</dt>
                        <dd className="mt-0.5 font-medium tabular-nums text-slate-800">{shortDate(load.pickup_date)}</dd>
                      </div>
                      <div>
                        <dt className="font-mono text-[10px] uppercase tracking-wider text-slate-500">Delivery</dt>
                        <dd className="mt-0.5 font-medium tabular-nums text-slate-800">{shortDate(load.delivery_date)}</dd>
                      </div>
                      <div>
                        <dt className="font-mono text-[10px] uppercase tracking-wider text-slate-500">Equipment</dt>
                        <dd className="mt-0.5 font-medium text-slate-800">{load.equipment || "—"}</dd>
                      </div>
                      <div>
                        <dt className="font-mono text-[10px] uppercase tracking-wider text-slate-500">Weight</dt>
                        <dd className="mt-0.5 font-medium tabular-nums text-slate-800">
                          {load.weight_lbs ? `${load.weight_lbs.toLocaleString()} lb` : "—"}
                        </dd>
                      </div>
                      {load.dimensions ? (
                        <div className="col-span-2">
                          <dt className="font-mono text-[10px] uppercase tracking-wider text-slate-500">Dimensions</dt>
                          <dd className="mt-0.5 font-medium text-slate-800">{load.dimensions}</dd>
                        </div>
                      ) : null}
                    </dl>
                    <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                      <button
                        type="button"
                        aria-expanded={open}
                        aria-label={`${bid ? "Update bid" : "Submit bid"} for ${lane(load)}`}
                        onClick={() => { setBidding(open ? null : load.id); setBooking(null); }}
                        className={`inline-flex w-full items-center justify-center gap-1.5 rounded-md px-3 py-2 font-mono text-xs font-semibold uppercase tracking-wide ring-1 ring-inset transition ${
                          bid
                            ? "bg-emerald-50 text-emerald-700 ring-emerald-200 hover:bg-emerald-100"
                            : "bg-[#14365b] text-white ring-[#14365b] hover:bg-[#24568a]"
                        }`}
                      >
                        <Gavel className="size-3.5" aria-hidden="true" />
                        {bid ? "Bid sent" : "Submit bid"}
                      </button>
                    </div>
                    {open ? (
                      <div className="mt-4 border-t border-blue-200 pt-4">
                        <BidPanel
                          load={load}
                          profile={p}
                          busy={busy}
                          bookingOpen={booking === load.id}
                          onToggleBooking={(next) => setBooking(next ? load.id : null)}
                          onClose={() => { setBidding(null); setBooking(null); }}
                          act={act}
                        />
                      </div>
                    ) : null}
                  </article>
                );
              })}
              {!rows.length ? (
                <p className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                  {windowReady ? "No open loads match these filters." : "Loading open loads…"}
                </p>
              ) : null}
              <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500" aria-live="polite">
                Showing {rows.length} of {windowReady ? data.loads.length : 0} open loads · pickup {pickupRange.from} through {pickupRange.through}
              </p>
            </div>

            {/* Desktop table layout */}
            <div className="hidden overflow-hidden rounded-lg border border-slate-200 md:block">
              <div className="max-h-[70vh] overflow-auto">
                <table className="w-full min-w-[960px] border-collapse text-left text-[13px]">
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
                            <button type="button" onClick={() => toggleSort(c.key)} className={`inline-flex items-center gap-1 hover:text-slate-900 ${active ? "text-[#14365b]" : ""}`}>
                              {c.label}
                              <Icon className={`size-3 ${active ? "" : "opacity-40"}`} aria-hidden="true" />
                            </button>
                          </th>
                        );
                      })}
                      <th scope="col" className="whitespace-nowrap px-3 py-2.5 text-right font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {rows.map((load) => {
                      const open = bidding === load.id;
                      const bid = bidLoads.has(load.id);
                      const ref = carrierLoadRef(load);
                      return (
                        <Fragment key={load.id}>
                          <tr className={open ? "bg-blue-50/60" : "hover:bg-blue-50/40"}>
                            <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs font-semibold text-blue-700">{ref}</td>
                            <td className="whitespace-nowrap px-3 py-2.5 tabular-nums">{shortDate(load.pickup_date)}</td>
                            <td className="whitespace-nowrap px-3 py-2.5 font-medium text-slate-800">{`${load.origin_city}, ${load.origin_state}`.toUpperCase()}</td>
                            <td className="whitespace-nowrap px-3 py-2.5 font-medium text-slate-800">{`${load.dest_city}, ${load.dest_state}`.toUpperCase()}</td>
                            <td className="whitespace-nowrap px-3 py-2.5 tabular-nums">{shortDate(load.delivery_date)}</td>
                            <td className="px-3 py-2.5">
                              <span className="whitespace-nowrap">{load.equipment || "—"}</span>
                              {load.dimensions ? (
                                <span className="block text-[11px] text-slate-500">{load.dimensions}</span>
                              ) : null}
                            </td>
                            <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">
                              {load.weight_lbs ? `${load.weight_lbs.toLocaleString()} lb` : "—"}
                            </td>
                            <td className="whitespace-nowrap px-3 py-2.5 text-right">
                              <RateBadge load={load} />
                            </td>
                            <td className="whitespace-nowrap px-3 py-2.5 text-right">
                              <button
                                type="button"
                                aria-expanded={open}
                                aria-label={`${bid ? "Update bid" : "Submit bid"} for ${lane(load)}`}
                                onClick={() => { setBidding(open ? null : load.id); setBooking(null); }}
                                className={`inline-flex items-center gap-1 rounded px-2.5 py-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-wide ring-1 ring-inset transition ${
                                  bid
                                    ? "bg-emerald-50 text-emerald-700 ring-emerald-200 hover:bg-emerald-100"
                                    : "bg-[#14365b] text-white ring-[#14365b] hover:bg-[#24568a]"
                                }`}
                              >
                                <Gavel className="size-3" aria-hidden="true" />
                                {bid ? "Bid sent" : "Submit bid"}
                              </button>
                            </td>
                          </tr>
                          {open ? (
                            <tr className="bg-blue-50/60">
                              <td colSpan={columns.length + 1} className="px-4 pb-4 pt-2">
                                <BidPanel
                                  load={load}
                                  profile={p}
                                  busy={busy}
                                  bookingOpen={booking === load.id}
                                  onToggleBooking={(next) => setBooking(next ? load.id : null)}
                                  onClose={() => { setBidding(null); setBooking(null); }}
                                  act={act}
                                />
                              </td>
                            </tr>
                          ) : null}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
                {!rows.length ? (
                  <p className="p-8 text-center text-sm text-slate-500">
                    {windowReady ? "No open loads match these filters." : "Loading open loads…"}
                  </p>
                ) : null}
              </div>
              <p className="border-t border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500" aria-live="polite">
                Showing {rows.length} of {windowReady ? data.loads.length : 0} open loads · pickup {pickupRange.from} through {pickupRange.through}
              </p>
            </div>
          </div>
        )}
      </Panel>

      <div id="carrier-bids" className="grid scroll-mt-24 items-start gap-6 lg:grid-cols-2">
        <Panel title="Your bids & counteroffers">
          {data.bids.length ? (
            <div className="space-y-4">
              {data.bids.map((b) => {
                const load = allLoads.find((l) => l.id === b.load_id);
                const confirming = confirmingCounter === b.id;
                return (
                  <article key={b.id} className="rounded-lg border border-slate-200 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        {load ? (
                          <p className="font-mono text-[11px] font-semibold text-blue-700">
                            {carrierLoadRef(load)}
                          </p>
                        ) : null}
                        <h3 className="font-semibold text-[#14365b]">{lane(load)}</h3>
                      </div>
                      <Badge value={b.status} />
                    </div>
                    <LoadMetaChips load={load} />
                    <p className="mt-3 text-sm text-slate-700">
                      Your bid: <strong className="tabular-nums text-slate-900">{usd(Number(b.amount))}</strong>
                    </p>
                    {b.note ? (
                      <p className="mt-2 rounded-md bg-slate-50 px-3 py-2 text-xs leading-5 text-slate-600">
                        <span className="font-medium text-slate-700">Your note:</span> {b.note}
                      </p>
                    ) : null}
                    {b.status === "countered" && b.counter_amount ? (
                      <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50/70 p-3.5">
                        <p className="text-sm text-amber-950">
                          Dispatch offers:{" "}
                          <strong className="tabular-nums">{usd(Number(b.counter_amount))}</strong>
                        </p>
                        {confirming ? (
                          <div className="mt-3 space-y-2.5 border-t border-amber-200 pt-3" role="group" aria-label="Confirm counteroffer acceptance">
                            <p className="text-xs leading-5 text-amber-900">
                              Accept the carrier counteroffer of <strong>{usd(Number(b.counter_amount))}</strong>?
                              Dispatch must still confirm assignment and send a rate confirmation before a truck rolls.
                            </p>
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                className={button}
                                disabled={busy || !ready}
                                onClick={async () => {
                                  if (await act({ action: "accept_counter", loadId: b.load_id, bidId: b.id, version: b.version }))
                                    setConfirmingCounter(null);
                                }}
                              >
                                {busy ? "Accepting…" : "Confirm accept"}
                              </button>
                              <button
                                type="button"
                                className={secondary}
                                disabled={busy}
                                onClick={() => setConfirmingCounter(null)}
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            className={`${button} mt-3`}
                            disabled={busy || !ready}
                            onClick={() => setConfirmingCounter(b.id)}
                          >
                            Accept counteroffer
                          </button>
                        )}
                      </div>
                    ) : null}
                  </article>
                );
              })}
            </div>
          ) : (
            <Empty>Your submitted bids will appear here.</Empty>
          )}
        </Panel>
        <Panel title="Your reservations">
          {data.bookings.length ? (
            <div className="space-y-4">
              {data.bookings.map((b) => {
                const load = allLoads.find((l) => l.id === b.load_id);
                return (
                  <article key={b.id} className="rounded-lg border border-slate-200 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        {load ? (
                          <p className="font-mono text-[11px] font-semibold text-blue-700">
                            {carrierLoadRef(load)}
                          </p>
                        ) : null}
                        <h3 className="font-semibold text-[#14365b]">{lane(load)}</h3>
                      </div>
                      <Badge value={b.status} />
                    </div>
                    <LoadMetaChips load={load} />
                    <p className="mt-3 text-sm text-slate-700">
                      Carrier rate: <strong className="tabular-nums text-slate-900">{usd(Number(b.amount))}</strong>
                    </p>
                    <p className="mt-2 text-xs leading-5 text-slate-500">
                      {b.status === "awaiting_dispatch"
                        ? "Received by dispatch. Await assignment and rate confirmation before dispatching."
                        : "Contact dispatch for load instructions."}
                    </p>
                  </article>
                );
              })}
            </div>
          ) : (
            <Empty>No reservations yet.</Empty>
          )}
        </Panel>
      </div>
    </div>
  );
}
