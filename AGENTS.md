<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Five Nines Logistics — Site Guide & Agent Guardrails

Read this file before editing code or opening a PR. (`CLAUDE.md` imports this file via `@AGENTS.md`, so all agents—v0, Claude Code, Codex, Cursor, T3 Code—share these rules.)

## 1. How the site works

- **Stack & hosting:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4. Deployed on **Vercel**. Merging to `main` automatically deploys to production.
- **Public marketing site:** `/` (homepage + freight lane map), `/capabilities`, `/who-we-serve`, `/carriers`, `/carrier-vetting`, `/request-capacity`, `/request-documents`, `/company`, `/company/crew`, `/consulting`, `/growth`, `/rate-intel`, `/work-with-us`, `/privacy`, `/terms`.
- **Customer & carrier portal:** `/portal`, `/portal/customer`, `/portal/carrier`, `/portal/home`, `/portal/reset-password`, backed by `/api/portal/*` and `lib/portal-*.ts`.
- **Staff Agent Desk & TMS bridge:** `/agent-desk`, `/api/tms/loads`, `/api/tms/portal-inbox`. Connects to the separate operations dashboard repo (`Csturma12/primary-freight-dashboard`, hosted on Fly.io).
- **Branding:** Use `FiveNinesForged` (`components/five-nines-forged.tsx`) for the Five Nines logo lockup and keep styles on the existing tokens in `app/globals.css` and `app/redesign.css`.

## 2. Two separate Supabase projects (do not mix)

| Project | Ref | Env vars | Used for |
| --- | --- | --- | --- |
| Website Supabase | `pzupanvsfrgudoghpjpq` | `SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Portal Auth, `fn_profiles`, `fn_loads`, `fn_bids`, `fn_bookings`, `fn_notifications`, `fn_requests`, `fn_load_documents`, `fn_company_documents`, private document storage |
| Operations Supabase | `nonqwidfqrklksjluloz` | `LOADS_SUPABASE_URL`, `LOADS_SUPABASE_SERVICE_ROLE_KEY` | Website runtime reads TAI-synced `shipments` and carrier records. The maintenance script `scripts/backfill-carrier-contacts.mjs` can update carrier records with `--apply`. |

- Never run website migrations on `nonqwidfqrklksjluloz`, and never run operations migrations on `pzupanvsfrgudoghpjpq`.
- Preserve the legacy source database `gkerqkqrivrnlkoysupu` while migration is incomplete. Do not delete it.
- Do not deploy `Csturma12/primary-freight-dashboard` to Vercel or copy its code into this repo without explicit approval.

## 3. Hard rules (never break these)

- **Auth & approval:** Signing up is not approval. Portal users only see data when `fn_profiles.status = 'approved'`. A `suspended` account stays blocked.
- **Customer isolation:** Scope customer data only by a staff-verified `fn_profiles.customer_account_id`. Never match customers by email domain or fuzzy company name.
- **Carrier isolation:** Carrier load board access requires `status = 'approved'`, `highway_status = 'verified'`, and an empty `setupMissing(...)` result.
- **Strict field allowlists (never use `select *` for portal responses):**
  - **Carriers must NEVER see:** customer names, `customer_account_id`, customer `sell` rates, `margin`, internal notes, TAI IDs, or driver details. Always project through `carrierLoad()` in `lib/portal-contract.ts`.
  - **Customers must NEVER see:** carrier `buy` rates, `margin`, carrier names on uncovered loads, other customers' loads, or internal notes.
- **Private documents:** Always verify ownership server-side and serve via short-lived signed URLs with `Cache-Control: private, no-store` and `Referrer-Policy: no-referrer`.
- **No fake data or live writes:** Keep sample data out of ordinary signed-in portal sessions. The verified owner can access the sample workspace at `/portal/test` from `/agent-desk`. Obtain explicit owner approval for each action that provisions, resets, or copies real accounts (including `scripts/create-customer-logins.mjs`), sends real email, or writes to TAI. Outbound email uses the Gmail API through `lib/mailer.ts` with `GOOGLE_SA_JSON` and `MAIL_IMPERSONATE`. Treat the legacy `RESEND_API_KEY` as a secret.
- **Secrets:** Never read, print, commit, probe, or rotate `.env*` files or live keys (`TAI_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `LOADS_SUPABASE_SERVICE_ROLE_KEY`, `TMS_INGEST_TOKEN`, `RESEND_API_KEY`, `GOOGLE_SA_JSON`).

## 4. Merging to `main` — do and do not

**DO:**
1. Branch off the latest `main` (`git fetch origin main && git checkout -b <agent>/<short-task> origin/main`) and open a Pull Request into `main`.
2. Keep the diff small and focused on the requested task only.
3. Run required checks locally before opening or merging a PR:
   - `npm run check` (`tsc --noEmit`)
   - `npm test` (portal contract, access policy, routing, and upload tests)
   - `npm run build` whenever routes, Next.js config, or server/client imports change
4. Verify no `.env*` files, secrets, `console.log` debug statements, or unrelated files are in `git diff`.
5. Confirm Vercel preview build and GitHub PR checks are green and review comments are resolved before merging.

**DO NOT:**
- Never push directly to `main` or force-push `main`.
- Never merge a PR with failing checks, unresolved review comments, or merge conflicts.
- Never merge database schema migrations, auth/access-control changes, or production env-var changes without explicit owner approval for that specific change.
- Never bundle unrelated refactors, dependency upgrades, or stale commits from old branches into a PR.

---

# Codex operating mode

Optimize for the smallest correct change and the smallest useful context.

## Default workflow
1. Start from the files, route, component, error, or feature named in the task.
2. Read only direct dependencies needed to understand or implement the change.
3. Reuse existing patterns instead of redesigning architecture.
4. Make the smallest change that satisfies the stated requirements.
5. Run targeted validation for the changed area.
6. Summarize what changed, what was verified, and any remaining blocker.

## Do not do by default
- Do not perform a repository-wide audit or scan.
- Do not enumerate every branch or pull request unless the task specifically depends on prior work.
- Do not trace unrelated data paths.
- Do not investigate unrelated warnings, lint findings, or failing tests.
- Do not refactor unrelated code.
- Do not repeatedly rerun checks that already passed.
- Do not inspect CI or PR history unless local targeted validation fails or the task explicitly requires it.
- Do not expand scope merely because another issue is discovered.

## Verification
Prefer the narrowest relevant test, typecheck, or build target first.
Escalate to a broader check only when the changed area has no targeted validation, a failure suggests wider impact, or the task explicitly requires it.
Do not run the same successful verification more than once unless code changed afterward.

## Stop conditions
Stop and report instead of expanding scope if:
- a production configuration or deployment change outside the authorized task scope is required;
- an unexpected database/schema migration is required;
- authentication/authorization architecture must change outside the authorized task scope;
- completing the task requires a substantial unrelated refactor;
- an existing active branch or PR appears to already implement the same change;
- a blocker cannot be resolved within the files directly related to the task.

Explicitly authorized work within the task scope should proceed under the existing safety and verification requirements.

## Git and deployment safety
The owner authorizes Vercel/v0 to create and update pull requests for requested work in this repository and merge them when required checks and reviews pass, review comments are resolved, and there are no merge conflicts. No additional confirmation is required once these conditions are verified. This includes any automatic deployment triggered by the authorized merge.
Do not otherwise merge, deploy, or change production configuration unless the current task explicitly authorizes it.
Keep unrelated changes out of the working branch.
