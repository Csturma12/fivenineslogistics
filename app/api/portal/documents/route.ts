import { randomUUID } from "node:crypto";
import { after } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { splitCarrierPacket } from "@/lib/portal-doc-split";
import { assignedCarrierNames, carrierOwnsLoad, cleanReference, customerShipment } from "@/lib/portal-shipments";
import {
  DOCUMENT_BUCKET,
  PortalProblem,
  text,
  uuid,
} from "@/lib/portal-contract";
import { PORTAL_DISPATCH_EMAIL } from "@/lib/portal-notification";
import {
  failure,
  flushNotifications,
  portalIdentity,
  recordedDocumentState,
  requireProfile,
  result,
  sameOrigin,
} from "@/lib/portal-service";

export const dynamic = "force-dynamic";
// unpdf + pdf-lib and the AI classification need the Node.js runtime.
export const runtime = "nodejs";
// Splitting downloads a PDF, runs OCR-free text extraction and an AI call, then
// writes several files, so allow well beyond the default handler budget.
export const maxDuration = 60;

const CARRIER_KINDS = ["combined", "packet", "coi", "w9", "noa"];
const CUSTOMER_KINDS = ["bol", "po", "packing_list", "other"];
const LOAD_KINDS = ["pod", "invoice"];
const MAX_BYTES = 15_728_640; // 15 MB — covers scanned BOLs and phone photos of PODs/COIs.
const MIME_BY_EXT: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
};

function extensionOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot < 0 ? "" : name.slice(dot + 1).toLowerCase();
}

export async function GET(request: Request) {
  try {
    const { user, staff } = await portalIdentity();
    const query = new URL(request.url).searchParams;
    const db = createAdminClient();
    if (query.has("loadDoc")) {
      const id = uuid(query.get("loadDoc"));
      if (!staff) {
        const profile = await requireProfile(user.id, "carrier");
        if (profile.status !== "approved")
          throw new PortalProblem("This account does not have access to that action.", 403);
      }
      let lookup = db
        .from("fn_load_documents")
        .select("id,user_id,load_number,kind,path,name")
        .eq("id", id);
      if (!staff) lookup = lookup.eq("user_id", user.id);
      const doc = result(await lookup.maybeSingle()) as {
        id: string;
        user_id: string;
        load_number: string;
        kind: string;
        path: string;
        name: string;
      } | null;
      if (!doc) throw new PortalProblem("Document not found.", 404);
      const signed = result(
        await db.storage
          .from(DOCUMENT_BUCKET)
          .createSignedUrl(doc.path, 60, { download: doc.name }),
      );
      return new Response(null, {
        status: 303,
        headers: {
          Location: signed!.signedUrl,
          "Cache-Control": "private, no-store",
          "Referrer-Policy": "no-referrer",
        },
      });
    }
    const company = query.get("company") === "1";
    let lookup = db
      .from(company ? "fn_company_documents" : "fn_documents")
      .select("*")
      .eq("id", uuid(query.get("id")));
    if (!company && !staff) lookup = lookup.eq("user_id", user.id);
    if (!staff) await requireProfile(user.id);
    const doc = result(await lookup.maybeSingle());
    if (!doc) throw new PortalProblem("Document not found.", 404);
    const shipmentId = !company && /^([^/]+)\/shipment-(\d+)-[0-9a-f-]+\//.exec(doc.path)?.[2];
    if (shipmentId && !staff)
      await customerShipment(await requireProfile(user.id, "customer"), shipmentId);
    const signed = result(
      await db.storage
        .from(DOCUMENT_BUCKET)
        .createSignedUrl(doc.path, 60, { download: doc.name || doc.title }),
    );
    return new Response(null, {
      status: 303,
      headers: {
        Location: signed!.signedUrl,
        "Cache-Control": "private, no-store",
        "Referrer-Policy": "no-referrer",
      },
    });
  } catch (error) {
    return failure(error);
  }
}

// Uploads use a two-phase, direct-to-storage flow so large files never pass
// through this API route (Vercel caps request bodies at ~4.5 MB and the preview
// proxy lower still):
//   1. action "sign"   -> validate, reserve a private path, return a one-time
//                         signed upload URL token. The browser PUTs the bytes
//                         straight to Supabase Storage.
//   2. action "record" -> verify the uploaded object's owner, size and type
//                         from storage metadata, then persist the DB row.
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const { user, staff } = await portalIdentity();
    let payload: Record<string, unknown>;
    try {
      payload = (await request.json()) as Record<string, unknown>;
    } catch {
      throw new PortalProblem("Refresh this page before submitting.");
    }
    const action =
      payload.action === "record"
        ? "record"
        : payload.action === "split"
          ? "split"
          : "sign";

    // "split" takes an already-uploaded combined PDF and fans it out into one
    // recorded document per detected type. Carrier accounts only; the kind
    // whitelist below does not apply because the AI assigns each kind.
    if (action === "split") {
      const profile = await requireProfile(user.id);
      if (profile.role !== "carrier")
        throw new PortalProblem("Packet splitting is for carrier accounts.", 403);
      const path = text(payload.path, 300);
      if (!path.startsWith(`${user.id}/`) || path.split("/").length !== 3)
        throw new PortalProblem("Invalid upload. Please try again.");
      if (extensionOf(path) !== "pdf")
        throw new PortalProblem("Only PDF packets can be split.");
      const db = createAdminClient();
      const dir = path.slice(0, path.lastIndexOf("/"));
      const fileName = path.slice(path.lastIndexOf("/") + 1);
      const listed = result(await db.storage.from(DOCUMENT_BUCKET).list(dir));
      const object = listed?.find((entry) => entry.name === fileName);
      if (!object)
        throw new PortalProblem("Upload did not complete. Try again.");
      const size = Number(object.metadata?.size ?? 0);
      if (size <= 0 || size > MAX_BYTES)
        throw new PortalProblem(
          "That file is larger than 15 MB. Please upload a smaller file.",
        );
      const created = await splitCarrierPacket(user.id, path);
      return Response.json({ ok: true, created });
    }

    const kind = text(payload.kind, 30);
    // Customer shipment files use the regular customer file store; reserve a
    // shipment-specific folder so the association survives an upload retry.
    let shipmentFolder = "";
    if (payload.load && CUSTOMER_KINDS.includes(kind)) {
      const profile = await requireProfile(user.id, "customer");
      const shipment = await customerShipment(profile, text(payload.load, 40));
      shipmentFolder = `shipment-${shipment.id}-`;
    }

    if (LOAD_KINDS.includes(kind)) {
      const profile = await requireProfile(user.id, "carrier");
      const carriers = await assignedCarrierNames(user, profile);
      const loadNumber = cleanReference(text(payload.load, 40));
      if (!loadNumber || !(await carrierOwnsLoad(carriers, loadNumber)))
        throw new PortalProblem("That load is not assigned to your carrier account.", 403);
      const db = createAdminClient();

      if (action === "sign") {
        const rawName = text(payload.name, 200);
        const ext = extensionOf(rawName);
        if (!MIME_BY_EXT[ext]) throw new PortalProblem("Upload a PDF, JPG or PNG.");
        const counted = await db
          .from("fn_load_documents")
          .select("id", { count: "exact", head: true })
          .eq("user_id", user.id)
          .eq("load_number", loadNumber);
        if (counted.error) throw new PortalProblem("Document storage unavailable.", 503);
        if ((counted.count || 0) >= 20)
          throw new PortalProblem("Document limit reached for this load. Contact dispatch.");
        const safeName = rawName.replace(/[^a-zA-Z0-9._ -]/g, "_") || `document.${ext}`;
        const path = `${user.id}/${randomUUID()}/${kind.toUpperCase()}-${loadNumber}~${safeName}`;
        const signed = result(await db.storage.from(DOCUMENT_BUCKET).createSignedUploadUrl(path));
        return Response.json({ path, token: signed!.token });
      }
      if (action !== "record") throw new PortalProblem("Unsupported action.");

      const path = text(payload.path, 300);
      if (!path.startsWith(`${user.id}/`) || path.split("/").length !== 3)
        throw new PortalProblem("Invalid upload. Please try again.");
      const fileName = path.slice(path.lastIndexOf("/") + 1);
      if (!fileName.startsWith(`${kind.toUpperCase()}-${loadNumber}~`))
        throw new PortalProblem("Choose this file again for the selected load.");
      const expectedMime = MIME_BY_EXT[extensionOf(fileName)];
      if (!expectedMime) throw new PortalProblem("Upload a PDF, JPG or PNG.");
      const existing = result(
        await db.from("fn_load_documents").select("load_number, kind").eq("path", path).maybeSingle(),
      ) as { load_number: string; kind: string } | null;
      if (existing) {
        if (existing.load_number === loadNumber && existing.kind === kind)
          return Response.json({ ok: true, alreadyRecorded: true });
        throw new PortalProblem("This upload was already saved with different details.", 409);
      }
      const dir = path.slice(0, path.lastIndexOf("/"));
      const listed = result(await db.storage.from(DOCUMENT_BUCKET).list(dir));
      const object = listed?.find((entry) => entry.name === fileName);
      if (!object) throw new PortalProblem("Upload did not complete. Try again.");
      const size = Number(object.metadata?.size ?? 0);
      if (size <= 0 || size > MAX_BYTES || String(object.metadata?.mimetype ?? "") !== expectedMime) {
        await db.storage.from(DOCUMENT_BUCKET).remove([path]);
        throw new PortalProblem(
          size > MAX_BYTES
            ? "That file is larger than 15 MB. Please upload a smaller file."
            : "Upload a valid PDF, JPG or PNG.",
        );
      }
      const saved = await db.from("fn_load_documents").insert({
        user_id: user.id,
        load_number: loadNumber,
        kind,
        path,
        name: fileName,
      });
      if (saved.error) {
        const { data: recorded, error: lookupError } = await db.from("fn_load_documents")
          .select("load_number, kind").eq("path", path).maybeSingle();
        if (lookupError)
          throw new PortalProblem("Upload status could not be verified. Refresh before retrying.", 503);
        if (recorded) {
          if (recorded.load_number === loadNumber && recorded.kind === kind)
            return Response.json({ ok: true, alreadyRecorded: true });
          throw new PortalProblem("This upload was already saved with different details.", 409);
        }
        // Another recording request may commit after this lookup. Preserve the
        // private object for the same-path retry so a saved POD cannot lose its bytes.
        throw new PortalProblem("Document could not be saved. Please try again.", 503);
      }
      const label = kind === "pod" ? "POD" : "invoice";
      const carrierLabel = profile.company?.trim() || "Carrier";
      const displayName = fileName.includes("~") ? fileName.slice(fileName.indexOf("~") + 1) : fileName;
      try {
        const notify = await db.from("fn_notifications").insert({
          recipient: PORTAL_DISPATCH_EMAIL,
          subject: `Carrier ${label} uploaded - Load ${loadNumber}`,
          detail: `${carrierLabel} uploaded a ${label} (${displayName}) for load ${loadNumber}. Review it in /agent-desk under Load documents.`,
        });
        if (notify.error) {
          console.error("Load document notification insert failed", notify.error.message);
        } else {
          after(flushNotifications);
        }
      } catch (notifyErr) {
        console.error(
          "Load document notification failed",
          notifyErr instanceof Error ? notifyErr.message : notifyErr,
        );
      }
      return Response.json({ ok: true });
    }

    const company = kind === "company";
    let isCustomerUpload = false;

    if (company) {
      if (!staff) throw new PortalProblem("Agent desk access required.", 403);
    } else {
      // Carriers and customers both upload to their own account (fn_documents,
      // scoped by user_id); each role may only use its own document kinds.
      const profile = await requireProfile(user.id);
      const allowed =
        profile.role === "carrier" ? CARRIER_KINDS : CUSTOMER_KINDS;
      if (!allowed.includes(kind))
        throw new PortalProblem("Choose a document type.");
      isCustomerUpload = profile.role === "customer" && CUSTOMER_KINDS.includes(kind);
    }

    const db = createAdminClient();
    const owner = company ? "company" : user.id;

    if (action === "sign") {
      const rawName = text(payload.name, 200);
      const ext = extensionOf(rawName);
      if (!MIME_BY_EXT[ext])
        throw new PortalProblem("Upload a PDF, JPG or PNG.");
      if (kind === "combined" && ext !== "pdf")
        throw new PortalProblem("Upload the combined carrier packet as one PDF.");
      if (company && !text(payload.title, 150))
        throw new PortalProblem("Enter a document title.");

      let countQuery = db
        .from(company ? "fn_company_documents" : "fn_documents")
        .select("id", { count: "exact", head: true });
      if (!company) countQuery = countQuery.eq("user_id", user.id);
      const counted = await countQuery;
      if (counted.error)
        throw new PortalProblem("Document storage unavailable.", 503);
      if ((counted.count || 0) >= 100)
        throw new PortalProblem("Document limit reached. Contact dispatch.");

      const safeName =
        rawName.replace(/[^a-zA-Z0-9._ -]/g, "_") || `document.${ext}`;
      const path = `${owner}/${shipmentFolder}${randomUUID()}/${safeName}`;
      const signed = result(
        await db.storage.from(DOCUMENT_BUCKET).createSignedUploadUrl(path),
      );
      return Response.json({ path, token: signed!.token });
    }

    // action === "record"
    const path = text(payload.path, 300);
    if (!path.startsWith(`${owner}/`) || path.split("/").length !== 3)
      throw new PortalProblem("Invalid upload. Please try again.");
    const folder = path.split("/")[1];
    if ((shipmentFolder || folder.startsWith("shipment-")) &&
        (!shipmentFolder || !folder.startsWith(shipmentFolder) || !/^[0-9a-f-]{36}$/.test(folder.slice(shipmentFolder.length))))
      throw new PortalProblem("Select the shipment again and retry the upload.");
    const fileName = path.slice(path.lastIndexOf("/") + 1);
    const ext = extensionOf(fileName);
    const expectedMime = MIME_BY_EXT[ext];
    if (!expectedMime) throw new PortalProblem("Upload a PDF, JPG or PNG.");
    if (kind === "combined" && expectedMime !== "application/pdf")
      throw new PortalProblem("Upload the combined carrier packet as one PDF.");

    const dir = path.slice(0, path.lastIndexOf("/"));
    const listed = result(await db.storage.from(DOCUMENT_BUCKET).list(dir));
    const object = listed?.find((entry) => entry.name === fileName);
    if (!object) throw new PortalProblem("Upload did not complete. Try again.");
    const size = Number(object.metadata?.size ?? 0);
    const mimetype = String(object.metadata?.mimetype ?? "");
    const invalid =
      size <= 0 || size > MAX_BYTES || mimetype !== expectedMime;
    if (invalid) {
      await db.storage.from(DOCUMENT_BUCKET).remove([path]);
      throw new PortalProblem(
        size > MAX_BYTES
          ? "That file is larger than 15 MB. Please upload a smaller file."
          : "Upload a valid PDF, JPG or PNG.",
      );
    }

    const title = company ? text(payload.title, 150) : "";
    if (company && !title) {
      await db.storage.from(DOCUMENT_BUCKET).remove([path]);
      throw new PortalProblem("Enter a document title.");
    }
    const record = () => recordedDocumentState({
      db, company, path, userId: user.id, kind, name: fileName, title,
    });
    const existing = await record();
    if (existing === "matching")
      return Response.json({ ok: true, alreadyRecorded: true });
    if (existing === "conflict")
      throw new PortalProblem("This upload was already saved with different details.", 409);
    let saved;
    if (company) {
      saved = await db.from("fn_company_documents").insert({ title, path });
    } else if (shipmentFolder || isCustomerUpload) {
      // fn_add_document reopens onboarding. Customer paperwork (both shipment-
      // attached and account-level) must preserve approval and shipment-board
      // access; carrier onboarding docs still go through fn_add_document.
      saved = await db.from("fn_documents").insert({ user_id: user.id, kind, path, name: fileName });
    } else {
      saved = await db.rpc("fn_add_document", {
        p_user: user.id, p_kind: kind, p_path: path, p_name: fileName,
      });
    }
    if (saved.error) {
      // Another request may have committed this path while this one waited.
      // Never delete an object already referenced by a saved document row.
      const afterError = await record();
      if (afterError === "matching")
        return Response.json({ ok: true, alreadyRecorded: true });
      if (afterError === "conflict")
        throw new PortalProblem("This upload was already saved with different details.", 409);
      await db.storage.from(DOCUMENT_BUCKET).remove([path]);
      throw new PortalProblem(
        "Document could not be saved. Please try again.",
        503,
      );
    }
    return Response.json({ ok: true });
  } catch (error) {
    return failure(error);
  }
}
