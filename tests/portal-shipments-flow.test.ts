import { before, test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { once } from "node:events";
import Module from "node:module";
import { carrierLoad } from "../lib/portal-contract";

// Next.js provides `server-only` virtually during builds; shim it as a no-op for Node tests.
const nodeModule = Module as unknown as {
  _load: (request: string, parent: unknown, isMain: boolean) => unknown;
};
const originalLoad = nodeModule._load;
nodeModule._load = function patchedLoad(request: string, parent: unknown, isMain: boolean) {
  if (request === "server-only") return {};
  return originalLoad.call(this, request, parent, isMain);
};

let resolveCustomerOrganization: typeof import("../lib/portal-shipments").resolveCustomerOrganization;
let resolveCustomerOrganizationMatch: typeof import("../lib/portal-shipments").resolveCustomerOrganizationMatch;
let queryShipments: typeof import("../lib/portal-shipments").queryShipments;
let openShipmentToLoadRow: typeof import("../lib/portal-load-sync").openShipmentToLoadRow;
let getPortalInbox: typeof import("../app/api/tms/portal-inbox/route").GET;

before(async () => {
  const shipmentsMod = await import("../lib/portal-shipments");
  resolveCustomerOrganization = shipmentsMod.resolveCustomerOrganization;
  resolveCustomerOrganizationMatch = shipmentsMod.resolveCustomerOrganizationMatch;
  queryShipments = shipmentsMod.queryShipments;

  const loadSyncMod = await import("../lib/portal-load-sync");
  openShipmentToLoadRow = loadSyncMod.openShipmentToLoadRow;

  const inboxMod = await import("../app/api/tms/portal-inbox/route");
  getPortalInbox = inboxMod.GET;
});

test("resolveCustomerOrganizationMatch resolves TAI org IDs, falls back to directory PK, and rejects ambiguity", () => {
  // Exact TAI organization ID match
  assert.equal(
    resolveCustomerOrganizationMatch("698049", [{ id: 19, tai_organization_id: 698049 }]),
    "698049",
  );

  // Multiple rows sharing the exact same TAI org ID still resolve unambiguously
  assert.equal(
    resolveCustomerOrganizationMatch("698049", [
      { id: 19, tai_organization_id: 698049 },
      { id: 20, tai_organization_id: "698049" },
    ]),
    "698049",
  );

  // Numeric directory PK fallback (legacy customer_account_id = customers.id)
  assert.equal(
    resolveCustomerOrganizationMatch("19", [{ id: 19, tai_organization_id: 698049 }]),
    "698049",
  );

  // Preference order: exact tai_organization_id match wins over customers.id match
  assert.equal(
    resolveCustomerOrganizationMatch("19", [
      { id: 19, tai_organization_id: 698049 },
      { id: 88, tai_organization_id: 19 },
    ]),
    "19",
  );

  // Ambiguous duplicate PK rows are rejected
  assert.equal(
    resolveCustomerOrganizationMatch("19", [
      { id: 19, tai_organization_id: 698049 },
      { id: 19, tai_organization_id: 700001 },
    ]),
    null,
  );

  // Missing or blank TAI org ID on matched PK returns null
  assert.equal(
    resolveCustomerOrganizationMatch("19", [{ id: 19, tai_organization_id: null }]),
    null,
  );
  assert.equal(
    resolveCustomerOrganizationMatch("19", [{ id: 19, tai_organization_id: "   " }]),
    null,
  );

  // Missing / blank / oversized numeric IDs return null
  assert.equal(resolveCustomerOrganizationMatch("", [{ id: 19, tai_organization_id: 698049 }]), null);
  assert.equal(resolveCustomerOrganizationMatch("999", []), null);
  assert.equal(
    resolveCustomerOrganizationMatch("1234567890123456789", [{ id: 19, tai_organization_id: 698049 }]),
    null,
  );

  // Exact legacy non-numeric name match succeeds; duplicate names are rejected as ambiguous
  assert.equal(
    resolveCustomerOrganizationMatch("Larkin Refractory", [
      { id: 19, tai_organization_id: 698049, name: "Larkin Refractory" },
    ]),
    "698049",
  );
  assert.equal(
    resolveCustomerOrganizationMatch("Larkin Refractory", [
      { id: 19, tai_organization_id: 698049, name: "Larkin Refractory" },
      { id: 20, tai_organization_id: 700001, name: "Larkin Refractory" },
    ]),
    null,
  );
});

test("resolveCustomerOrganization queries both tai_organization_id and id for numeric accounts", async () => {
  const calls: Array<{ table: string; ops: Array<[string, ...unknown[]]> }> = [];
  const makeClient = (rows: Array<Record<string, unknown>>) =>
    ({
      from(table: string) {
        const ops: Array<[string, ...unknown[]]> = [];
        calls.push({ table, ops });
        const builder: Record<string, unknown> = {
          select(cols: string) {
            ops.push(["select", cols]);
            return builder;
          },
          or(expr: string) {
            ops.push(["or", expr]);
            return builder;
          },
          eq(col: string, val: unknown) {
            ops.push(["eq", col, val]);
            return builder;
          },
          limit(n: number) {
            ops.push(["limit", n]);
            return Promise.resolve({ data: rows, error: null });
          },
        };
        return builder;
      },
    }) as unknown as Parameters<typeof resolveCustomerOrganization>[1];

  const byTai = await resolveCustomerOrganization(
    "698049",
    makeClient([{ id: 19, tai_organization_id: 698049 }]),
  );
  assert.equal(byTai, "698049");
  assert.deepEqual(calls[0].ops, [
    ["select", "id, tai_organization_id"],
    ["or", "tai_organization_id.eq.698049,id.eq.698049"],
    ["limit", 10],
  ]);

  const byPk = await resolveCustomerOrganization(
    "19",
    makeClient([{ id: 19, tai_organization_id: 698049 }]),
  );
  assert.equal(byPk, "698049");

  const byName = await resolveCustomerOrganization(
    "Acme Corp",
    makeClient([{ id: 33, tai_organization_id: 514220, name: "Acme Corp" }]),
  );
  assert.equal(byName, "514220");
  assert.deepEqual(calls[2].ops, [
    ["select", "id, tai_organization_id, name"],
    ["eq", "name", "Acme Corp"],
    ["limit", 2],
  ]);

  // Oversized numeric string is rejected before hitting the database
  const beforeCalls = calls.length;
  assert.equal(await resolveCustomerOrganization("9999999999999999999", makeClient([])), null);
  assert.equal(calls.length, beforeCalls);
});

test("queryShipments excludes Quote status for customer scope and hides customer columns from carriers", async () => {
  const recorded: Array<{ table: string; ops: Array<[string, ...unknown[]]> }> = [];
  const sampleRow = {
    id: 101,
    shipment_id: "132900001",
    status: "Committed",
    customer_name: "Larkin Refractory",
    carrier_name: "Alpha Carrier",
    current_location: "Houston, TX",
    location_updated_at: "2026-12-06T12:00:00Z",
    tracking: null,
    ship_date: "2026-12-08",
    delivery_date: "2026-12-09",
    from_city: "Houston",
    from_state: "TX",
    to_city: "Dallas",
    to_state: "TX",
    total_weight: 40000,
    equipment_type: "Flatbed",
    customer_po: "PO-555",
    pod_document_count: 0,
  };

  const client = {
    from(table: string) {
      const ops: Array<[string, ...unknown[]]> = [];
      recorded.push({ table, ops });
      const builder: Record<string, unknown> = {
        select(cols: string) {
          ops.push(["select", cols]);
          return builder;
        },
        order(col: string, opts: unknown) {
          ops.push(["order", col, opts]);
          return builder;
        },
        limit(n: number) {
          ops.push(["limit", n]);
          return builder;
        },
        eq(col: string, val: unknown) {
          ops.push(["eq", col, val]);
          return builder;
        },
        neq(col: string, val: unknown) {
          ops.push(["neq", col, val]);
          return builder;
        },
        in(col: string, vals: unknown) {
          ops.push(["in", col, vals]);
          return builder;
        },
        gte(col: string, val: unknown) {
          ops.push(["gte", col, val]);
          return builder;
        },
        lte(col: string, val: unknown) {
          ops.push(["lte", col, val]);
          return builder;
        },
        ilike(col: string, val: unknown) {
          ops.push(["ilike", col, val]);
          return builder;
        },
        or(expr: string) {
          ops.push(["or", expr]);
          return builder;
        },
        then(resolve: (value: unknown) => unknown) {
          return Promise.resolve({ data: [sampleRow], error: null }).then(resolve);
        },
      };
      return builder;
    },
  } as unknown as Parameters<typeof queryShipments>[2];

  const customerShipments = await queryShipments(
    { kind: "customer", organizationId: "698049" },
    { refType: "any" },
    client,
  );
  assert.equal(customerShipments.length, 1);
  assert.equal(customerShipments[0].customer, "Larkin Refractory");
  assert.ok(
    recorded[0].ops.some(([op, col, val]) => op === "eq" && col === "customer_tai_organization_id" && val === "698049"),
  );
  assert.ok(
    recorded[0].ops.some(([op, col, val]) => op === "neq" && col === "status" && val === "Quote"),
    "customer shipments query must exclude Quote status",
  );

  const carrierShipments = await queryShipments(
    { kind: "carrier", carriers: ["Alpha Carrier"] },
    { refType: "any" },
    client,
  );
  assert.equal(carrierShipments[0].customer, null);
  const carrierSelect = String(recorded[1].ops.find(([op]) => op === "select")?.[1] ?? "");
  assert.doesNotMatch(carrierSelect, /customer_name|buy|sell|margin/);
});

test("openShipmentToLoadRow preserves valid TAI customer scope without exposing it via carrierLoad", () => {
  const row = openShipmentToLoadRow(
    {
      id: 1,
      shipment_id: "132900099",
      status: "Committed",
      carrier_name: "",
      customer_tai_organization_id: "698049",
      from_city: "Houston",
      from_state: "TX",
      to_city: "Atlanta",
      to_state: "GA",
      ship_date: "2026-12-10",
      delivery_date: "2026-12-11",
      equipment_type: "Flatbed",
      total_weight: 42000,
    },
    "2026-12-06T18:00:00.000Z",
  );
  assert.equal(row.customer_account_id, "698049");

  // Blank or zero org IDs stay null
  assert.equal(
    openShipmentToLoadRow(
      {
        id: 2,
        shipment_id: "132900100",
        status: "Committed",
        carrier_name: null,
        customer_tai_organization_id: "",
        from_city: "Houston",
        from_state: "TX",
        to_city: "Dallas",
        to_state: "TX",
        ship_date: "2026-12-10",
        delivery_date: "2026-12-10",
        equipment_type: "Flatbed",
        total_weight: 20000,
      },
      "2026-12-06T18:00:00.000Z",
    ).customer_account_id,
    null,
  );

  // Quotes remain available to carriers but must not enter the customer's
  // fn_loads feed, which filters on customer_account_id rather than TAI status.
  const quote = openShipmentToLoadRow(
    {
      id: 3,
      shipment_id: "132900101",
      status: "Quote",
      carrier_name: null,
      customer_tai_organization_id: "698049",
      from_city: "Houston",
      from_state: "TX",
      to_city: "Dallas",
      to_state: "TX",
      ship_date: "2026-12-10",
      delivery_date: "2026-12-10",
      equipment_type: "Flatbed",
      total_weight: 20000,
    },
    "2026-12-06T18:00:00.000Z",
  );
  assert.equal(quote.status, "available");
  assert.equal(quote.customer_account_id, null);

  // Carrier projection strips customer_account_id and external_id
  const projected = carrierLoad({ id: "00000000-0000-4000-8000-000000000001", ...row }, false);
  assert.equal("customer_account_id" in projected, false);
  assert.equal(projected.external_id, undefined);
});

test("portal-inbox returns backward-compatible and extended control-tower queues without paths or secrets", async () => {
  const requestsSeen: Array<{ path: string; query: URLSearchParams; method: string }> = [];
  const server = http.createServer((req, res) => {
    const url = new URL(req.url || "/", "http://127.0.0.1");
    requestsSeen.push({ path: url.pathname, query: url.searchParams, method: req.method || "GET" });
    res.setHeader("Content-Type", "application/json");

    if (req.method === "HEAD") {
      const counts: Record<string, number> = {
        "/rest/v1/fn_profiles": 2,
        "/rest/v1/fn_notifications": 1,
        "/rest/v1/fn_requests": 3,
        "/rest/v1/portal_access_requests": 4,
      };
      const total = counts[url.pathname] ?? 0;
      res.setHeader("Content-Range", total ? `0-0/${total}` : "*/0");
      res.end();
      return;
    }

    const fixtures: Record<string, unknown[]> = {
      "/rest/v1/fn_bids": [
        {
          id: "bid-1",
          amount: 1850,
          status: "submitted",
          updated_at: "2026-12-06T12:00:00Z",
          fn_loads: { external_id: "132900001", origin_city: "Houston", origin_state: "TX", dest_city: "Dallas", dest_state: "TX" },
          fn_profiles: { company: "Alpha Carrier" },
        },
      ],
      "/rest/v1/fn_bookings": [
        {
          id: "book-1",
          amount: 1800,
          status: "awaiting_dispatch",
          created_at: "2026-12-06T11:00:00Z",
          fn_loads: { external_id: "132900002", origin_city: "Houston", origin_state: "TX", dest_city: "Memphis", dest_state: "TN" },
          fn_profiles: { company: "Beta Carrier" },
        },
      ],
      "/rest/v1/fn_requests": [
        {
          id: "req-1",
          kind: "load",
          status: "new",
          details: { origin: "Houston, TX", destination: "Atlanta, GA", equipment: "Flatbed" },
          created_at: "2026-12-06T10:00:00Z",
          fn_loads: null,
          fn_profiles: { company: "Larkin Refractory", customer_account_id: "698049" },
        },
      ],
      "/rest/v1/fn_load_documents": [
        {
          id: "doc-1",
          load_number: "132900001",
          kind: "pod",
          name: "POD-132900001~signed-bol.pdf",
          created_at: "2026-12-06T12:30:00Z",
          fn_profiles: { company: "Alpha Carrier" },
        },
      ],
    };

    const payload = fixtures[url.pathname] ?? [];
    res.end(JSON.stringify(payload));
  });

  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address() as { port: number };

  const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const prevKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const prevToken = process.env.TMS_INGEST_TOKEN;
  const bridgeToken = "test-bridge-token-at-least-32-chars-long";

  process.env.NEXT_PUBLIC_SUPABASE_URL = `http://127.0.0.1:${port}`;
  process.env.SUPABASE_SERVICE_ROLE_KEY = "synthetic-service-role-key-for-unit-test";
  process.env.TMS_INGEST_TOKEN = bridgeToken;

  try {
    // Reject unauthorized caller before touching Supabase
    const unauthorized = await getPortalInbox(
      new Request("https://fivenineslogistics.com/api/tms/portal-inbox"),
    );
    assert.equal(unauthorized.status, 401);
    assert.equal(requestsSeen.length, 0);

    const response = await getPortalInbox(
      new Request("https://fivenineslogistics.com/api/tms/portal-inbox", {
        headers: { Authorization: `Bearer ${bridgeToken}` },
      }),
    );
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "private, no-store");

    const body = (await response.json()) as Record<string, unknown>;
    assert.equal(body.pendingReviews, 2);
    assert.equal(body.pendingEmails, 1);
    assert.equal(body.pendingRequests, 3);
    assert.equal(body.pendingAccessRequests, 4);
    assert.equal(Array.isArray(body.bids) && body.bids.length, 1);
    assert.equal(Array.isArray(body.bookings) && body.bookings.length, 1);
    assert.equal(Array.isArray(body.requests) && body.requests.length, 1);
    assert.equal(Array.isArray(body.loadDocuments) && body.loadDocuments.length, 1);

    // Privacy invariant: loadDocuments query & payload must never select or leak storage paths or signed URLs
    const loadDocReq = requestsSeen.find(
      (r) => r.path === "/rest/v1/fn_load_documents" && r.method === "GET",
    );
    assert.ok(loadDocReq, "fn_load_documents should be queried");
    const selectParam = loadDocReq.query.get("select") || "";
    assert.doesNotMatch(selectParam, /\bpath\b|signedUrl|signed_url|email|password|token|secret/i);

    const serialized = JSON.stringify(body);
    assert.doesNotMatch(serialized, /signedUrl|fn-private-documents|synthetic-service-role-key|test-bridge-token/i);
    assert.equal("path" in (body.loadDocuments as Array<Record<string, unknown>>)[0], false);

    // Confirm open request and pending access request filters
    const reqListCall = requestsSeen.find(
      (r) => r.path === "/rest/v1/fn_requests" && r.method === "GET",
    );
    assert.equal(reqListCall?.query.get("status"), "in.(new,reviewing)");
    const accessCountCall = requestsSeen.find(
      (r) => r.path === "/rest/v1/portal_access_requests" && r.method === "HEAD",
    );
    assert.equal(accessCountCall?.query.get("status"), "eq.pending");
  } finally {
    if (prevUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;
    if (prevKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = prevKey;
    if (prevToken === undefined) delete process.env.TMS_INGEST_TOKEN;
    else process.env.TMS_INGEST_TOKEN = prevToken;
    server.close();
  }
});
