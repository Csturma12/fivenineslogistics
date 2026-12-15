"use client";
import { useState } from "react";
import { Check, Clock, FileText, Layers } from "lucide-react";
import type { Profile, Workspace } from "@/lib/portal-contract";
import { centralToday, setupMissing } from "@/lib/portal-contract";
import { HIGHWAY_ONBOARDING_EMAIL, highwayOnboardingMailto } from "@/lib/portal-highway-onboarding";
import {
  Panel,
  Field,
  DocumentList,
  button,
  secondary,
  input,
  Badge,
  type Act,
  type Upload,
} from "./workspace-ui";
import { CityField } from "./city-field";
import { EquipmentMultiSelect, EquipmentSelect } from "./equipment-field";

const MISSING_LABELS: Record<string, string> = {
  "Company name": "Company name",
  contact: "Contact name",
  phone: "Phone",
  dot: "USDOT #",
  equipment: "Equipment",
  lanes: "Preferred lanes",
  factoring: "Factoring status",
  "Factoring selection": "Factoring status",
  insurance_expiry: "Insurance expiration",
  "Current insurance expiry": "Insurance expiration",
  contract_ack: "Broker-carrier agreement",
  "Accuracy acknowledgment": "Broker-carrier agreement",
  highway: "Highway verification",
  PACKET: "Carrier packet",
  COI: "Certificate of insurance (COI)",
  W9: "W-9",
  NOA: "Notice of assignment (NOA)",
  "Master packet review": "Dispatch packet review",
};

function formatMissingItem(item: string): string {
  return MISSING_LABELS[item] ?? item;
}

const DOC_CODES = new Set(["PACKET", "COI", "W9", "NOA", "Master packet review"]);

export function ProfileForm({
  profile,
  documents,
  act,
  upload,
  busy,
  readOnlySamples = false,
}: {
  profile: Profile;
  documents: Workspace["documents"];
  highwayUrl: string | null;
  act: Act;
  upload: Upload;
  busy: boolean;
  readOnlySamples?: boolean;
}) {
  const [dirty, setDirty] = useState(false);
  const carrier = profile.role === "carrier";
  const highwayVerified = profile.highway_status === "verified";
  const highwayEmail = highwayOnboardingMailto(profile.company, highwayVerified ? "help" : "setup");
  const d = profile.details;
  const today = centralToday();
  const missing = setupMissing(
    profile,
    documents,
    today,
    carrier ? "submission" : "approval",
  );
  const approvalMissing = carrier ? setupMissing(profile, documents, today, "approval") : missing;
  const packetAwaitingReview = documents.some(
    (doc) => doc.kind === "combined" && !doc.reviewed_at,
  );
  const anyPacketAwaitingReview = documents.some(
    (doc) => ["packet", "combined"].includes(doc.kind || "") && !doc.reviewed_at,
  );

  // Key only by saved form data so uploading documents (which increments
  // profile.version) never remounts the form and wipes unsaved inputs.
  const profileFormKey = JSON.stringify([profile.user_id, profile.company, profile.details]);

  const missingDetails = missing.filter((item) => !DOC_CODES.has(item));
  const missingDocsSubmission = missing.filter((item) => DOC_CODES.has(item));
  const missingDocsApproval = approvalMissing.filter((item) => DOC_CODES.has(item));

  const requiredDocSlots: { kind: "packet" | "coi" | "w9" | "noa"; label: string }[] = [
    { kind: "packet", label: "Carrier packet" },
    { kind: "coi", label: "COI" },
    { kind: "w9", label: "W-9" },
    ...(d.factoring === "yes" ? [{ kind: "noa" as const, label: "NOA" }] : []),
  ];

  const docSlotState = (kind: "packet" | "coi" | "w9" | "noa"): "ready" | "review" | "missing" => {
    const confirmed = documents.some(
      (doc) =>
        doc.kind === kind ||
        (doc.kind === "combined" && !!doc.reviewed_at && doc.included_kinds?.includes(kind)),
    );
    if (confirmed) return "ready";
    if (anyPacketAwaitingReview) return "review";
    return "missing";
  };

  const onboardingSteps = carrier
    ? [
        {
          n: 1,
          title: "Company details",
          done: missingDetails.length === 0,
          status:
            missingDetails.length === 0
              ? "Saved"
              : `${missingDetails.length} field${missingDetails.length === 1 ? "" : "s"} needed`,
        },
        {
          n: 2,
          title: "Compliance documents",
          done: missingDocsApproval.length === 0,
          inProgress: missingDocsApproval.length > 0 && missingDocsSubmission.length === 0,
          status:
            missingDocsApproval.length === 0
              ? "On file"
              : missingDocsSubmission.length === 0
                ? "Awaiting review"
                : `${missingDocsSubmission.length} needed`,
        },
        {
          n: 3,
          title: "Highway verification",
          done: highwayVerified,
          inProgress: profile.highway_status === "invited",
          status: highwayVerified
            ? "Verified"
            : profile.highway_status === "invited"
              ? "Invitation sent"
              : "Action needed",
        },
        {
          n: 4,
          title: "Dispatch approval",
          done: profile.status === "approved" && highwayVerified && approvalMissing.length === 0,
          inProgress: profile.status === "submitted",
          status:
            profile.status === "approved" && highwayVerified && approvalMissing.length === 0
              ? "Approved"
              : profile.status === "submitted"
                ? "In review"
                : profile.status === "changes_requested"
                  ? "Changes requested"
                  : profile.status === "suspended"
                    ? "Suspended"
                    : "Pending",
        },
      ]
    : [];

  const completedSteps = onboardingSteps.filter((step) => step.done).length;

  return (
    <div className="space-y-6">
      {carrier ? (
        <section
          aria-label="Carrier onboarding progress"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-widest text-blue-600">
                Onboarding progress
              </p>
              <h2 className="mt-1 text-base font-semibold text-[#14365b]">
                Complete all four steps to open the carrier load board
              </h2>
            </div>
            <span className="rounded-full bg-slate-100 px-3 py-1 font-mono text-xs font-semibold text-[#14365b]">
              {completedSteps} of 4 complete
            </span>
          </div>
          <ol className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {onboardingSteps.map((step) => (
              <li
                key={step.n}
                className={`flex items-start gap-3 rounded-lg border p-3.5 ${
                  step.done
                    ? "border-emerald-200 bg-emerald-50/50"
                    : step.inProgress
                      ? "border-blue-200 bg-blue-50/50"
                      : "border-slate-200 bg-slate-50/60"
                }`}
              >
                <span
                  className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full font-mono text-xs font-semibold ${
                    step.done
                      ? "bg-emerald-600 text-white"
                      : step.inProgress
                        ? "bg-blue-600 text-white"
                        : "border border-slate-300 bg-white text-slate-600"
                  }`}
                >
                  {step.done ? <Check className="size-3.5" aria-hidden="true" /> : step.n}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#14365b]">{step.title}</p>
                  <p
                    className={`mt-0.5 text-xs ${
                      step.done
                        ? "font-medium text-emerald-800"
                        : step.inProgress
                          ? "font-medium text-blue-800"
                          : "text-slate-500"
                    }`}
                  >
                    {step.status}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      <div className="grid items-start gap-6 lg:grid-cols-[1.5fr_1fr]">
        <Panel
          eyebrow="Your account"
          title={carrier ? "Carrier setup & profile" : "Company profile"}
        >
          <div className="mb-6 flex flex-wrap items-center gap-3">
            <Badge value={profile.status} />
            <p className="text-sm text-slate-500">
              Changes require a new review.
            </p>
            {dirty ? (
              <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-inset ring-amber-200">
                Unsaved changes
              </span>
            ) : null}
          </div>
          {profile.review_note ? (
            <p className="mb-5 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              Dispatch note: {profile.review_note}
            </p>
          ) : null}
          <form
            key={profileFormKey}
            onChange={() => setDirty(true)}
            onSubmit={async (e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              const details = Object.fromEntries(form.entries());
              const submit =
                (e.nativeEvent as SubmitEvent).submitter?.getAttribute(
                  "value",
                ) === "submit";
              const ok = await act({
                action: "save_profile",
                company: form.get("company"),
                details,
                submit,
              });
              if (ok) setDirty(false);
            }}
          >
            <fieldset disabled={busy} className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label="Company legal name"
                  name="company"
                  value={profile.company}
                  required
                  maxLength={200}
                />
                <Field
                  label="Contact name"
                  name="contact"
                  value={d.contact}
                  required
                />
                <Field
                  label="Phone"
                  name="phone"
                  value={d.phone}
                  required
                  type="tel"
                />
                <Field
                  label="Business address"
                  name="address"
                  value={d.address}
                />
              </div>
              {carrier ? (
                <>
                  <h3 className="border-t pt-5 font-semibold">
                    Authority &amp; operations
                  </h3>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="DOT number" name="dot" value={d.dot} required />
                    <Field
                      label="MC number, if applicable"
                      name="mc"
                      value={d.mc}
                    />
                    <EquipmentMultiSelect
                      label="Equipment types"
                      name="equipment"
                      value={d.equipment}
                      required
                    />
                    <Field
                      label="Fleet size"
                      name="fleet_size"
                      value={d.fleet_size}
                    />
                    <Field
                      label="Preferred lanes / service area"
                      name="lanes"
                      value={d.lanes}
                      required
                    />
                    <Field
                      label="Certifications"
                      name="certifications"
                      value={d.certifications}
                    />
                  </div>
                  <h3 className="border-t pt-5 font-semibold">
                    Insurance &amp; payment contact
                  </h3>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field
                      label="Insurance company"
                      name="insurance_company"
                      value={d.insurance_company}
                    />
                    <Field
                      label="Insurance expires"
                      name="insurance_expiry"
                      value={d.insurance_expiry}
                      type="date"
                      required
                    />
                    <label className="text-sm font-medium text-slate-700">
                      Do you use factoring?
                      <select
                        className={input}
                        name="factoring"
                        defaultValue={d.factoring || ""}
                        required
                      >
                        <option value="">Choose one</option>
                        <option value="no">No</option>
                        <option value="yes">Yes — NOA required</option>
                      </select>
                    </label>
                    <Field
                      label="Factoring company, if applicable"
                      name="factor_name"
                      value={d.factor_name}
                    />
                    <Field
                      label="Payment contact email"
                      name="payment_contact"
                      value={d.payment_contact}
                      type="email"
                    />
                  </div>
                  <p className="text-xs leading-5 text-slate-500">
                    Do not enter bank account, routing or tax identification
                    numbers here. Payment verification and contracts are handled
                    through the approved setup process.
                  </p>
                  <Field
                    label="Operating notes / questionnaire"
                    name="questionnaire"
                    value={d.questionnaire}
                  />
                  <Field
                    label="Tracking / integration capabilities"
                    name="integrations"
                    value={d.integrations}
                  />
                  <label className="flex gap-3 text-sm leading-6">
                    <input
                      className="mt-1 size-4"
                      type="checkbox"
                      name="contract_ack"
                      value="yes"
                      defaultChecked={d.contract_ack === "yes"}
                      required
                    />
                    I confirm these details are accurate. This does not replace
                    Highway verification or a signed carrier agreement.
                  </label>
                </>
              ) : null}
              <div className="flex flex-wrap items-center gap-3">
                <button
                  className={secondary}
                  type="submit"
                  value="draft"
                  formNoValidate
                >
                  Save draft
                </button>
                <button className={button} type="submit" value="submit">
                  Submit for review
                </button>
              </div>
            </fieldset>
          </form>
        </Panel>
        <div className="space-y-6">
          {carrier ? (
            <>
              <Panel eyebrow="Setup checklist" title="Your next steps">
                <ol className="space-y-3 text-sm leading-6 text-slate-600">
                  <li>1. Save your business and operating details.</li>
                  <li>
                    2. Upload your packet, COI, W-9 and NOA (if you factor) — individually or as one combined PDF.
                  </li>
                  <li>
                    {highwayVerified ? "3. Highway is verified. Submit your setup for review." : (
                      <>3. Email <a className="font-medium text-blue-700 underline" href={highwayEmail}>{HIGHWAY_ONBOARDING_EMAIL}</a> to complete Highway setup, then submit for review.</>
                    )}
                  </li>
                  <li>
                    4. Dispatch verifies your setup and opens load-board access.
                  </li>
                </ol>
                {missing.length ? (
                  <p className="mt-5 rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm leading-6 text-blue-900">
                    <span className="font-semibold">Still needed:</span>{" "}
                    {missing.map(formatMissingItem).join(", ")}.
                  </p>
                ) : (
                  <p className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
                    Required information is saved. Submit when ready for dispatch
                    review.
                  </p>
                )}
                {packetAwaitingReview ? (
                  <p className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm leading-6 text-slate-600">
                    Combined packet received. Dispatch will check the documents
                    inside before approving access.
                  </p>
                ) : null}
              </Panel>
              <Panel title="Highway verification">
                <Badge value={profile.highway_status} />
                <p className="my-4 text-sm leading-6 text-slate-600">
                  {highwayVerified
                    ? "Your Highway verification is complete. If you need help with your setup, contact our onboarding team."
                    : <>To complete Highway setup, email {HIGHWAY_ONBOARDING_EMAIL} with your company name and DOT/MC number. Our onboarding team will send you the next steps.</>}
                </p>
                <div className="flex flex-wrap gap-3">
                  <a className={button} href={highwayEmail}>
                    {highwayVerified ? "Contact onboarding" : "Email onboarding"}
                  </a>
                </div>
                <p className="mt-4 text-xs leading-5 text-slate-500">
                  Dispatch confirms Highway verification and portal approval after
                  setup is complete. Sending an email does not open load-board access.
                </p>
              </Panel>
              <Panel title="Carrier documents">
                <div className="mb-4 flex flex-wrap gap-2" aria-label="Required document status">
                  {requiredDocSlots.map((slot) => {
                    const state = docSlotState(slot.kind);
                    return (
                      <span
                        key={slot.kind}
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${
                          state === "ready"
                            ? "bg-emerald-50 text-emerald-800 ring-emerald-200"
                            : state === "review"
                              ? "bg-blue-50 text-blue-800 ring-blue-200"
                              : "bg-slate-50 text-slate-600 ring-slate-200"
                        }`}
                      >
                        {state === "ready" ? (
                          <Check className="size-3" aria-hidden="true" />
                        ) : state === "review" ? (
                          <Clock className="size-3" aria-hidden="true" />
                        ) : null}
                        {slot.label}
                      </span>
                    );
                  })}
                </div>
                <p className="mb-4 text-sm text-slate-600">
                  Private files · PDF, JPG or PNG · up to 15 MB each.
                  {dirty ? " Your unsaved form edits stay intact while uploading." : ""}
                </p>
                <UploadForm upload={upload} busy={busy} />
                <div className="mt-5">
                  <DocumentList docs={documents} readOnlySamples={readOnlySamples} />
                </div>
              </Panel>
            </>
          ) : (
            <Panel title="What happens next?">
              <p className="text-sm leading-7 text-slate-600">
                You can access company documents and submit a project request now.
                Dispatch verifies your company and links your account to the
                correct Five Nines customer record before showing shipments or tracking.
              </p>
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}

export function UploadForm({
  upload,
  busy,
  company = false,
  customer = false,
}: {
  upload: Upload;
  busy: boolean;
  company?: boolean;
  customer?: boolean;
}) {
  const [uploadMode, setUploadMode] = useState<"single" | "combined">("single");
  const [kind, setKind] = useState("packet");
  const [combinedHandling, setCombinedHandling] = useState<"split" | "review">("review");

  const isCarrier = !company && !customer;
  const isCombined = isCarrier && uploadMode === "combined";

  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        if (await upload(new FormData(form))) {
          form.reset();
          setUploadMode("single");
          setKind("packet");
          setCombinedHandling("review");
        }
      }}
    >
      <fieldset disabled={busy} className="space-y-3">
        {isCarrier ? (
          <>
            <div className="grid grid-cols-2 gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1" role="group" aria-label="Upload mode">
              <button
                type="button"
                aria-pressed={uploadMode === "single"}
                onClick={() => setUploadMode("single")}
                className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-2 text-xs font-medium transition ${
                  uploadMode === "single"
                    ? "bg-[#14365b] text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <FileText className="size-3.5" aria-hidden="true" />
                Single document
              </button>
              <button
                type="button"
                aria-pressed={uploadMode === "combined"}
                onClick={() => setUploadMode("combined")}
                className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-2 text-xs font-medium transition ${
                  uploadMode === "combined"
                    ? "bg-[#14365b] text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Layers className="size-3.5" aria-hidden="true" />
                Combined PDF
              </button>
            </div>

            {uploadMode === "single" ? (
              <label className="block text-sm font-medium text-slate-700">
                Document type
                <select
                  name="kind"
                  className={input}
                  value={kind}
                  onChange={(event) => setKind(event.target.value)}
                >
                  <option value="packet">Carrier packet</option>
                  <option value="coi">Certificate of insurance (COI)</option>
                  <option value="w9">W-9</option>
                  <option value="noa">Notice of assignment (NOA)</option>
                </select>
              </label>
            ) : (
              <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                <input type="hidden" name="kind" value="combined" />
                {combinedHandling === "split" ? (
                  <input type="hidden" name="split" value="yes" />
                ) : null}
                <p className="text-xs font-medium text-slate-700">
                  How should we process your combined PDF?
                </p>
                <label className="flex cursor-pointer items-start gap-2 rounded-md border border-slate-200 bg-white p-2.5 text-xs leading-5 text-slate-700">
                  <input
                    className="mt-0.5 size-4 shrink-0"
                    type="radio"
                    name="combined_mode"
                    value="review"
                    checked={combinedHandling === "review"}
                    onChange={() => setCombinedHandling("review")}
                  />
                  <span>
                    <strong className="block text-slate-900">Send combined PDF for dispatch review</strong>
                    Keep as one master PDF; dispatch checks the included documents during review.
                  </span>
                </label>
                <label className="flex cursor-pointer items-start gap-2 rounded-md border border-slate-200 bg-white p-2.5 text-xs leading-5 text-slate-700">
                  <input
                    className="mt-0.5 size-4 shrink-0"
                    type="radio"
                    name="combined_mode"
                    value="split"
                    checked={combinedHandling === "split"}
                    onChange={() => setCombinedHandling("split")}
                  />
                  <span>
                    <strong className="block text-slate-900">Auto-split into separate documents</strong>
                    Automatically detects and separates packet, COI, W-9 and NOA pages into individual files.
                  </span>
                </label>
              </div>
            )}
          </>
        ) : company ? (
          <>
            <p className="text-sm leading-6 text-slate-600">
              Add one file at a time. Choose its document title, upload it, then
              repeat for any other files.
            </p>
            <input type="hidden" name="kind" value="company" />
            <Field
              label="Document title"
              name="title"
              required
              maxLength={150}
            />
          </>
        ) : (
          <>
            <p className="text-sm leading-6 text-slate-600">
              Add one file at a time. Choose its document type, upload it, then
              repeat for any other files.
            </p>
            <label className="block text-sm font-medium text-slate-700">
              Document type
              <select name="kind" className={input}>
                <option value="bol">Bill of lading (BOL)</option>
                <option value="po">Purchase order (PO)</option>
                <option value="packing_list">Packing list</option>
                <option value="other">Other document</option>
              </select>
            </label>
          </>
        )}

        <label className="block text-sm font-medium text-slate-700">
          {isCombined ? "Choose combined PDF" : "Choose one file"}
          <input
            className="mt-2 block w-full text-sm font-normal file:mr-3 file:rounded file:border-0 file:bg-blue-50 file:p-2 file:text-blue-800"
            type="file"
            name="file"
            accept={isCombined ? "application/pdf" : "application/pdf,image/jpeg,image/png"}
            required
          />
        </label>
        <button className={secondary}>
          {busy ? "Uploading…" : isCombined && combinedHandling === "split" ? "Upload & auto-split PDF" : "Upload securely"}
        </button>
      </fieldset>
    </form>
  );
}

export function LoadRequestForm({ act, busy }: { act: Act; busy: boolean }) {
  const [sent, setSent] = useState(false);
  const [formKey, setFormKey] = useState(0);
  return (
    <Panel eyebrow="Start a project" title="Enter a load in our system">
      <p className="mb-6 text-sm leading-6 text-slate-600">
        Tell us what needs to move. Your request goes to our team to review
        capacity, pricing and scheduling — it is not a confirmed booking yet.
      </p>
      {sent ? (
        <p
          role="status"
          className="mb-4 rounded-lg bg-emerald-50 p-4 text-sm text-emerald-800"
        >
          Your load request is saved. A dispatch notification is queued for
          delivery.
        </p>
      ) : null}
      <form
        key={formKey}
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          if (
            await act({
              action: "customer_request",
              kind: "load",
              details: Object.fromEntries(new FormData(form).entries()),
            })
          ) {
            setFormKey((k) => k + 1);
            setSent(true);
          }
        }}
      >
        <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
          <CityField label="Origin city, state" name="origin" required />
          <CityField label="Destination city, state" name="destination" required />
          <Field label="Pickup date" name="pickup_date" type="date" required />
          <Field
            label="Delivery date, if known"
            name="delivery_date"
            type="date"
          />
          <EquipmentSelect label="Equipment type" name="equipment" required />
          <Field label="Weight (lb)" name="weight" />
          <Field label="Dimensions, if known" name="dimensions" />
          <Field label="Instructions / project details" name="notes" />
          <div className="sm:col-span-2">
            <button className={button}>Send load request</button>
          </div>
        </fieldset>
      </form>
    </Panel>
  );
}
