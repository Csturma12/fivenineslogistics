"use client";
import { useMemo, useState } from "react";
import { Download, Search } from "lucide-react";
import type { PortalLoadDoc, Workspace } from "@/lib/portal-contract";
import { DOCUMENT_KINDS } from "@/lib/portal-contract";
import {
  Badge,
  button,
  secondary,
  input,
  Empty,
  Field,
  DocumentList,
  documentKindLabel,
  lane,
  Panel,
  usd,
  type Act,
  type Upload,
} from "./workspace-ui";
import { UploadForm } from "./workspace-forms";

export function WorkspaceDesk({
  data,
  tab,
  act,
  upload,
  busy,
}: {
  data: Workspace;
  tab: string;
  act: Act;
  upload: Upload;
  busy: boolean;
}) {
  const company = (id?: string) =>
    data.profiles?.find((p) => p.user_id === id)?.company || "Account";
  const loadName = (id: string) => {
    const l = data.loads.find((x) => x.id === id);
    return `${l?.external_id || id} · ${lane(l)}`;
  };
  if (tab === "Setup reviews")
    return (
      <Panel eyebrow="Carrier & customer access" title="Setup reviews">
        <p className="mb-5 text-sm text-slate-600">
          Verify documents and identity before approving. Customer IDs (TAI
          Organization ID or directory ID) must come from your trusted customer
          record, never from signup details.
        </p>
        <div className="space-y-4">
          {data.profiles?.map((p) => {
            const documents = data.documents.filter((d) => d.user_id === p.user_id);
            const packets = p.role === "carrier"
              ? documents.filter((d) => ["packet", "combined"].includes(d.kind || ""))
              : [];
            return (
            <details
              key={`${p.user_id}/${p.version}`}
              className="rounded-lg border p-4"
            >
              <summary className="cursor-pointer font-medium">
                {p.company || p.email} · {p.role} <Badge value={p.status} />
              </summary>
              <div className="mt-5">
                <p className="mb-4 text-sm text-slate-500">{p.email}</p>
                <dl className="mb-5 grid gap-3 text-sm sm:grid-cols-2">
                  {Object.entries(p.details)
                    .filter(([, v]) => v)
                    .map(([key, value]) => (
                      <div key={key}>
                        <dt className="text-xs uppercase text-slate-500">
                          {key.replaceAll("_", " ")}
                        </dt>
                        <dd className="mt-1 break-words">{value}</dd>
                      </div>
                    ))}
                </dl>
                <DocumentList docs={documents} />
                <form
                  className="mt-5"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget);
                    await act({
                      action: "review_profile",
                      userId: p.user_id,
                      version: p.version,
                      highway: f.get("highway"),
                      accountId: f.get("accountId"),
                      status: f.get("status"),
                      note: f.get("note"),
                      documentReviews: packets.map((doc) => ({
                          id: doc.id,
                          confirmed: f.get(`confirm:${doc.id}`) === "yes",
                          included_kinds: f.get(`confirm:${doc.id}`) === "yes"
                            ? f.getAll(`packet:${doc.id}`)
                            : [],
                        })),
                    });
                  }}
                >
                  <fieldset
                    disabled={busy}
                    className="grid gap-4 sm:grid-cols-2"
                  >
                    {packets.map((doc) => (
                      <fieldset
                        key={`${doc.id}/${doc.reviewed_at || "pending"}/${doc.included_kinds?.join(",") || ""}`}
                        className="rounded-lg border border-slate-200 bg-slate-50 p-4 sm:col-span-2"
                      >
                        <legend className="px-1 text-sm font-semibold text-[#14365b]">
                          Confirm packet contents: {doc.name}
                        </legend>
                        <p className="mb-3 text-xs leading-5 text-slate-600">
                          Open the file above and check only the documents you
                          verified inside. One PDF can satisfy multiple document
                          requirements; its contents are not detected automatically.
                        </p>
                        <div className="grid gap-3 sm:grid-cols-2">
                          {DOCUMENT_KINDS.map((kind) => (
                            <label key={kind} className="flex items-start gap-2 text-sm">
                              <input
                                className="mt-0.5 size-4"
                                type="checkbox"
                                name={`packet:${doc.id}`}
                                value={kind}
                                defaultChecked={doc.reviewed_at
                                  ? doc.included_kinds?.includes(kind)
                                  : doc.kind === "packet" && kind === "packet"}
                              />
                              {documentKindLabel(kind)}
                            </label>
                          ))}
                        </div>
                        <label className="mt-4 flex items-start gap-2 border-t border-slate-200 pt-3 text-sm font-medium">
                          <input
                            className="mt-0.5 size-4"
                            type="checkbox"
                            name={`confirm:${doc.id}`}
                            value="yes"
                            defaultChecked={Boolean(doc.reviewed_at)}
                          />
                          I opened this file and confirmed these documents.
                        </label>
                        {doc.reviewed_at ? (
                          <p className="mt-2 text-xs text-slate-600">
                            Uncheck this and save a review needing changes to withdraw the earlier confirmation.
                          </p>
                        ) : null}
                      </fieldset>
                    ))}
                    {p.role === "carrier" ? (
                      <label className="text-sm">
                        Highway status
                        <select
                          className={input}
                          name="highway"
                          defaultValue={p.highway_status}
                        >
                          <option value="awaiting_invitation">
                            Awaiting invitation
                          </option>
                          <option value="invited">Invitation sent</option>
                          <option value="verified">Verified in Highway</option>
                        </select>
                      </label>
                    ) : (
                      <div>
                        <Field
                          label="Verified customer account ID"
                          name="accountId"
                          value={p.customer_account_id || ""}
                          maxLength={120}
                        />
                        <p className="mt-1.5 text-xs leading-5 text-slate-500">
                          Accepts either the TAI Organization ID or customer directory ID from your trusted customer record.
                        </p>
                      </div>
                    )}
                    <label className="text-sm">
                      Review outcome
                      <select
                        className={input}
                        name="status"
                        defaultValue="changes_requested"
                      >
                        <option value="changes_requested">
                          Needs changes / pending verification
                        </option>
                        <option value="approved">Approve access</option>
                        <option value="suspended">Suspend access</option>
                      </select>
                    </label>
                    <Field
                      label="Note for account owner"
                      name="note"
                      value={p.review_note}
                    />
                    <div className="self-end">
                      <button className={button}>Save review</button>
                    </div>
                  </fieldset>
                </form>
              </div>
            </details>
            );
          })}
        </div>
        {!data.profiles?.length ? (
          <Empty>No profiles submitted yet.</Empty>
        ) : null}
      </Panel>
    );
  if (tab === "Bids & bookings")
    return (
      <div className="space-y-6">
        <Panel title="Carrier reservations">
          <p className="mb-5 text-sm leading-6 text-slate-600">
            These are portal reservations, not verified TAI assignments.
            Complete assignment in the existing operations system and send the
            rate confirmation. This portal does not write directly to TAI.
          </p>
          {data.bookings.length ? (
            <div className="space-y-3">
              {data.bookings.map((b) => (
                <article key={b.id} className="rounded-lg border p-4">
                  <h3 className="font-semibold">{loadName(b.load_id)}</h3>
                  <p className="my-3 text-sm">
                    {company(b.user_id)} · {usd(Number(b.amount))} ·{" "}
                    {b.source.replaceAll("_", " ")}
                  </p>
                  <Badge value={b.status} />
                </article>
              ))}
            </div>
          ) : (
            <Empty>No reservations awaiting dispatch.</Empty>
          )}
        </Panel>
        <Panel title="Bid inbox">
          <div className="space-y-4">
            {data.bids.map((b) => (
              <article key={b.id} className="rounded-lg border p-4">
                <h3 className="font-semibold">{loadName(b.load_id)}</h3>
                <p className="my-2 text-sm">
                  {company(b.user_id)} · bid {usd(Number(b.amount))}
                </p>
                <Badge value={b.status} />
                {b.note ? (
                  <p className="my-3 text-sm text-slate-600">{b.note}</p>
                ) : null}
                {b.counter_amount ? (
                  <p className="my-3 text-sm">
                    Counter: {usd(Number(b.counter_amount))}
                  </p>
                ) : null}
                {["submitted", "countered"].includes(b.status) ? (
                  <div className="mt-4 flex flex-wrap items-end gap-3">
                    {b.status === "submitted" ? (
                      <button
                        disabled={busy}
                        className={button}
                        onClick={() => {
                          if (
                            window.confirm(
                              `Accept ${company(b.user_id)} at ${usd(Number(b.amount))}?`,
                            )
                          )
                            void act({
                              action: "accept",
                              loadId: b.load_id,
                              bidId: b.id,
                              version: b.version,
                            });
                        }}
                      >
                        Accept bid
                      </button>
                    ) : null}
                    <button
                      disabled={busy}
                      className={secondary}
                      onClick={() =>
                        void act({
                          action: "deny",
                          loadId: b.load_id,
                          bidId: b.id,
                          version: b.version,
                        })
                      }
                    >
                      Deny
                    </button>
                    <form
                      className="flex items-end gap-3"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void act({
                          action: "counter",
                          loadId: b.load_id,
                          bidId: b.id,
                          version: b.version,
                          amount: new FormData(e.currentTarget).get("amount"),
                        });
                      }}
                    >
                      <label className="text-xs">
                        Counteroffer (USD)
                        <input
                          className={`${input} max-w-36`}
                          type="number"
                          min="0.01"
                          max="1000000"
                          step="0.01"
                          required
                          name="amount"
                          disabled={busy}
                        />
                      </label>
                      <button disabled={busy} className={secondary}>
                        Send counter
                      </button>
                    </form>
                  </div>
                ) : null}
              </article>
            ))}
          </div>
          {!data.bids.length ? <Empty>No carrier bids yet.</Empty> : null}
        </Panel>
      </div>
    );
  if (tab === "Customer requests")
    return (
      <Panel title="Customer request inbox">
        <div className="space-y-4">
          {data.requests.map((r) => (
            <article key={r.id} className="rounded-lg border p-5">
              <div className="flex flex-wrap items-center gap-3">
                <h3 className="font-semibold">
                  {company(r.user_id)} · {r.kind.toUpperCase()}
                </h3>
                <Badge value={r.status} />
              </div>
              {r.load_id ? (
                <p className="mt-3 text-sm">{loadName(r.load_id)}</p>
              ) : null}
              <dl className="my-4 grid gap-3 text-sm sm:grid-cols-2">
                {Object.entries(r.details)
                  .filter(([, v]) => v)
                  .map(([k, v]) => (
                    <div key={k}>
                      <dt className="text-xs uppercase text-slate-500">
                        {k.replaceAll("_", " ")}
                      </dt>
                      <dd className="mt-1">{v}</dd>
                    </div>
                  ))}
              </dl>
              {r.status !== "completed" ? (
                <button
                  className={secondary}
                  disabled={busy}
                  onClick={() =>
                    void act({ action: "complete_request", id: r.id })
                  }
                >
                  Mark handled
                </button>
              ) : null}
            </article>
          ))}
        </div>
        {!data.requests.length ? (
          <Empty>No customer requests yet.</Empty>
        ) : null}
      </Panel>
    );
  if (tab === "Load documents")
    return (
      <LoadDocumentsTab
        docs={data.loadDocuments ?? []}
        companyFor={company}
      />
    );
  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <Panel title="Company documents">
        <p className="mb-5 text-sm text-slate-600">
          Publish your approved company packet, W9, insurance and other
          documents for signed-in accounts. These files are not public.
        </p>
        <UploadForm company upload={upload} busy={busy} />
        <DocumentList docs={data.companyDocuments} company />
      </Panel>
      <Panel title="Email delivery queue">
        <p className="mb-4 text-sm text-slate-600">
          Carrier bids and reservations go to dispatch@fivenineslogistics.com. Saved
          alerts remain in the queue if email delivery fails. Items older than
          23 hours require manual follow-up.
        </p>
        <button
          className={secondary}
          disabled={busy}
          onClick={() => void act({ action: "retry_notifications" })}
        >
          Retry pending email
        </button>
        <div className="mt-4 space-y-3">
          {data.notifications?.map((n) => (
            <div key={n.id} className="rounded-lg bg-slate-50 p-4 text-sm">
              <p className="font-medium">{n.subject}</p>
              <p className="mt-1 text-slate-500">
                {n.last_error || "Queued for delivery"}
              </p>
            </div>
          ))}
        </div>
        {!data.notifications?.length ? (
          <p className="mt-5 text-sm text-emerald-700">
            No pending email notifications.
          </p>
        ) : null}
      </Panel>
    </div>
  );
}

function LoadDocumentsTab({
  docs,
  companyFor,
}: {
  docs: PortalLoadDoc[];
  companyFor: (id?: string) => string;
}) {
  const [kindFilter, setKindFilter] = useState<"all" | "pod" | "invoice">("all");
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return docs.filter((doc) => {
      if (kindFilter !== "all" && doc.kind !== kindFilter) return false;
      if (!q) return true;
      const carrier = (doc.company || companyFor(doc.user_id)).toLowerCase();
      return (
        doc.load_number.toLowerCase().includes(q) ||
        doc.name.toLowerCase().includes(q) ||
        carrier.includes(q)
      );
    });
  }, [docs, kindFilter, query, companyFor]);

  const podCount = docs.filter((d) => d.kind === "pod").length;
  const invoiceCount = docs.filter((d) => d.kind === "invoice").length;

  return (
    <Panel eyebrow="Carrier paperwork" title="Load documents">
      <p className="mb-5 text-sm leading-6 text-slate-600">
        PODs and carrier invoices uploaded through the Carrier Portal. Downloads
        use short-lived private links.
      </p>
      {docs.length ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter load documents by type">
              {([
                ["all", `All (${docs.length})`],
                ["pod", `POD (${podCount})`],
                ["invoice", `Invoice (${invoiceCount})`],
              ] as const).map(([value, labelText]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={kindFilter === value}
                  onClick={() => setKindFilter(value)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium ring-1 ring-inset transition ${
                    kindFilter === value
                      ? "bg-[#14365b] text-white ring-[#14365b]"
                      : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"
                  }`}
                >
                  {labelText}
                </button>
              ))}
            </div>
            <label className="relative flex items-center">
              <Search className="pointer-events-none absolute left-2.5 size-3.5 text-slate-400" aria-hidden="true" />
              <input
                type="search"
                aria-label="Filter load documents"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search load #, carrier, file…"
                className="h-9 w-64 rounded-md border border-slate-300 bg-white pl-8 pr-3 text-sm text-slate-900 focus:outline-2 focus:outline-blue-500"
              />
            </label>
          </div>

          {filtered.length ? (
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full min-w-[680px] border-collapse text-left text-sm">
                <thead className="bg-slate-100 text-xs uppercase tracking-wider text-slate-600">
                  <tr>
                    <th scope="col" className="px-4 py-2.5 font-medium">Load #</th>
                    <th scope="col" className="px-4 py-2.5 font-medium">Type</th>
                    <th scope="col" className="px-4 py-2.5 font-medium">Carrier</th>
                    <th scope="col" className="px-4 py-2.5 font-medium">File</th>
                    <th scope="col" className="px-4 py-2.5 font-medium">Uploaded</th>
                    <th scope="col" className="px-4 py-2.5 text-right font-medium">Download</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {filtered.map((doc) => {
                    const carrierName = doc.company || companyFor(doc.user_id);
                    const uploaded = doc.created_at
                      ? new Date(doc.created_at).toLocaleString("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                          hour: "numeric",
                          minute: "2-digit",
                        })
                      : "—";
                    return (
                      <tr key={doc.id} className="hover:bg-blue-50/40">
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-blue-700">
                          {doc.load_number}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <span
                            className={`inline-block rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold uppercase ${
                              doc.kind === "pod"
                                ? "bg-emerald-50 text-emerald-800 ring-1 ring-inset ring-emerald-200"
                                : "bg-blue-50 text-blue-800 ring-1 ring-inset ring-blue-200"
                            }`}
                          >
                            {doc.kind === "pod" ? "POD" : "Invoice"}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-800">{carrierName}</td>
                        <td className="max-w-xs truncate px-4 py-3 text-slate-600" title={doc.name}>
                          {doc.name}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs tabular-nums text-slate-500">
                          {uploaded}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          <a
                            href={`/api/portal/documents?loadDoc=${doc.id}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-[#14365b] hover:bg-slate-50"
                          >
                            <Download className="size-3.5" aria-hidden="true" />
                            Download
                          </a>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>No load documents match your filter.</Empty>
          )}
        </div>
      ) : (
        <Empty>No carrier load documents uploaded yet.</Empty>
      )}
    </Panel>
  );
}
