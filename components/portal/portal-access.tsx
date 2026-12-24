"use client"

import { useState, type FormEvent } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  CircleAlert,
  FileText,
  MailCheck,
  ShieldCheck,
} from "lucide-react"
import { FiveNinesMark } from "@/components/five-nines-mark"
import { FiveNinesFlatbedMark } from "@/components/five-nines-flatbed-mark"
import { createClient } from "@/lib/supabase/client"
import { RequestCapacityTrigger } from "@/components/request-capacity-trigger"
import { isAgentDeskEmail } from "@/lib/portal-access-policy"
import { portalLoginEmail } from "@/lib/portal-username"
import { SMS_CONSENT_TEXT, normalizeUsPhone } from "@/lib/sms-consent"

type Role = "customer" | "carrier" | "staff"
type Mode = "signin" | "register"
type Status = "idle" | "submitting" | "confirm" | "recovered" | "linkSent" | "error"

const roleCopy = {
  staff: {
    eyebrow: "Five Nines team access",
    title: "Your operations desk.",
    description: "Create or sign in to your verified Five Nines work account to review portal submissions and coordinate operations.",
    steps: [
      "Use an approved Five Nines team email.",
      "Your email must be verified before access opens.",
      "Sign in to continue directly to the agent desk.",
    ],
    emailPlaceholder: "you@fivenineslogistics.com",
    companyPlaceholder: "Five Nines Logistics",
  },
  customer: {
    eyebrow: "Shipper & customer access",
    title: "A direct line to your freight team.",
    description:
      "Create an account to reach the team coordinating your freight. Confirm your email once, then sign in anytime with your password.",
    steps: [
      "Create an account with your work email and a password.",
      "Confirm your email to activate access.",
      "Sign in anytime — your session stays active.",
    ],
    emailPlaceholder: "ops@yourcompany.com",
    companyPlaceholder: "Your company",
  },
  carrier: {
    eyebrow: "Carrier access",
    title: "Built around trusted carrier relationships.",
    description:
      "Create your account, submit your carrier packet, and complete Highway verification. Dispatch approval opens access to lanes, bids and carrier offers.",
    steps: [
      "Create an account with your dispatch email and a password.",
      "Confirm your email to activate access.",
      "Complete setup for approval, then view loads and submit bids.",
    ],
    emailPlaceholder: "dispatch@yourauthority.com",
    companyPlaceholder: "Legal carrier name",
  },
} as const

function messageForSignIn(raw: string): string {
  if (/email not confirmed|not confirmed/i.test(raw)) {
    return "Confirm your email first — check your inbox for the link we sent when you registered."
  }
  if (/rate|too many/i.test(raw)) {
    return "Too many attempts. Wait a minute and try again."
  }
  if (/invalid login|invalid credentials|invalid/i.test(raw)) {
    return "Invalid email or password."
  }
  return "We couldn't sign you in. Try again."
}

export function PortalSignIn({ role, trackingId }: { role: Role; trackingId?: string }) {
  const copy = roleCopy[role]
  const router = useRouter()

  const [mode, setMode] = useState<Mode>("signin")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [fullName, setFullName] = useState("")
  const [company, setCompany] = useState("")
  const [phone, setPhone] = useState("")
  const [smsOptIn, setSmsOptIn] = useState(false)
  const [status, setStatus] = useState<Status>("idle")
  const [error, setError] = useState("")

  function switchMode(next: Mode) {
    setMode(next)
    setStatus("idle")
    setPassword("")
    setError("")
  }

  async function handleSignIn() {
    const supabase = createClient()
    const { error: signInErr } = await supabase.auth.signInWithPassword({
      email: portalLoginEmail(email),
      password,
    })
    if (signInErr) {
      setStatus("error")
      setError(messageForSignIn(signInErr.message))
      return
    }
    router.replace(role !== "staff" && trackingId && /^\d{1,18}$/.test(trackingId)
      ? "/portal/" + role + "/track/" + trackingId : role === "staff" ? "/agent-desk" : "/portal/home")
    router.refresh()
  }

  async function handleRegister() {
    if (smsOptIn && !normalizeUsPhone(phone)) {
      setStatus("error")
      setError("Enter a valid US mobile number to receive text messages, or uncheck the box.")
      return
    }
    const response = await fetch("/api/portal/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password, role, fullName, company, phone, smsOptIn }),
    })
    const data = (await response.json()) as { outcome?: string; error?: string }
    if (!response.ok) {
      setStatus("error")
      setError(data.error ?? "We couldn't create your account. Try again.")
      return
    }
    setStatus("confirm")
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (status === "submitting") return
    setStatus("submitting")
    setError("")
    if (role === "staff" && !isAgentDeskEmail(email.trim())) {
      setStatus("error")
      setError("Use an approved team email for the agent desk.")
      return
    }
    try {
      if (mode === "signin") {
        await handleSignIn()
      } else {
        await handleRegister()
      }
    } catch {
      setStatus("error")
      setError("We couldn't reach the portal. Check your connection and try again.")
    }
  }

  async function handleForgotPassword() {
    if (!email) {
      setStatus("error")
      setError("Enter your email above, then tap reset again.")
      return
    }
    setStatus("submitting")
    setError("")
    try {
      await fetch("/api/portal/recover", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email }),
      })
      setStatus("recovered")
    } catch {
      setStatus("error")
      setError("We couldn't send the reset email. Try again.")
    }
  }

  async function handleEmailLink() {
    if (role === "staff") return
    if (!email) {
      setStatus("error")
      setError("Enter your email above, then tap the link button again.")
      return
    }
    setStatus("submitting")
    setError("")
    try {
      const response = await fetch("/api/portal/access", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, role, trackingId }),
      })
      const data = (await response.json()) as { error?: string }
      if (!response.ok) {
        setStatus("error")
        setError(data.error ?? "We couldn't send your link. Try again.")
        return
      }
      setStatus("linkSent")
    } catch {
      setStatus("error")
      setError("We couldn't reach the portal. Check your connection and try again.")
    }
  }

  const showConfirmPanel = status === "confirm"
  const showRecoveredPanel = status === "recovered" || status === "linkSent"

  return (
    <div className="grid overflow-hidden rounded-xl border border-border shadow-xs lg:grid-cols-2">
      <div className="order-last flex flex-col justify-between gap-7 bg-navy p-5 text-navy-foreground sm:p-7 lg:order-first">
        <div className="flex items-center gap-3">
          {role === "carrier" ? (
            <FiveNinesFlatbedMark className="h-8 w-8 shrink-0 text-navy-foreground" animated />
          ) : (
            <FiveNinesMark className="h-7 w-7 shrink-0 text-navy-foreground" animated />
          )}
          <div className="flex flex-col">
            <span className="text-sm font-semibold tracking-tight">FIVE NINES</span>
            <span className="font-mono text-[10px] uppercase tracking-widest text-navy-foreground/60">
              {role === "carrier"
                ? "Carrier Control Tower"
                : role === "staff"
                  ? "Operations Desk"
                  : "Shipper Control Tower"}
            </span>
          </div>
        </div>

        <div>
          <p className="font-mono text-[11px] uppercase tracking-wider text-[color:var(--status-ok-dark)]">
            {copy.eyebrow}
          </p>
          <h2 className="mt-2.5 max-w-md text-balance text-2xl font-semibold leading-tight tracking-tight sm:text-3xl">
            {copy.title}
          </h2>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-navy-foreground/70">{copy.description}</p>

          <ol className="mt-5 flex flex-col gap-2.5" aria-label="Portal access process">
            {copy.steps.map((step, index) => (
              <li key={step} className="flex items-start gap-3">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full border border-navy-foreground/20 font-mono text-[10px] text-[color:var(--status-ok-dark)]">
                  {index + 1}
                </span>
                <span className="pt-0.5 text-[13px] leading-relaxed text-navy-foreground/75">{step}</span>
              </li>
            ))}
          </ol>
        </div>

        <p className="font-mono text-[10px] uppercase tracking-wider text-navy-foreground/50">
          Email-verified · encrypted passwords · secure sessions
        </p>
      </div>

      <div className="order-first bg-card p-5 sm:p-7 lg:order-last">
        {showConfirmPanel ? (
          <div className="flex flex-col gap-4" aria-live="polite">
            <div className="flex items-center gap-2.5">
              <MailCheck className="size-5 shrink-0 text-[color:var(--status-ok)]" aria-hidden="true" />
              <h2 className="text-xl font-semibold tracking-tight text-foreground">Confirm your email</h2>
            </div>
            <p className="text-[13px] leading-relaxed text-muted-foreground">
              We sent a confirmation link to{" "}
              <span className="font-medium text-foreground">{email}</span>. Click it to activate your account —
              then you can sign in with your email and password anytime.
            </p>
            <button
              type="button"
              onClick={() => switchMode("signin")}
              className="min-h-11 self-start font-mono text-[11px] uppercase tracking-wider text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Back to sign in
            </button>
          </div>
        ) : showRecoveredPanel ? (
          <div className="flex flex-col gap-4" aria-live="polite">
            <div className="flex items-center gap-2.5">
              <MailCheck className="size-5 shrink-0 text-[color:var(--status-ok)]" aria-hidden="true" />
              <h2 className="text-xl font-semibold tracking-tight text-foreground">Check your email</h2>
            </div>
            <p className="text-[13px] leading-relaxed text-muted-foreground">
              {status === "linkSent" ? (
                <>
                  If <span className="font-medium text-foreground">{email}</span> is approved for the portal, we
                  sent a one-tap sign-in link. It expires in about an hour.
                </>
              ) : (
                <>
                  If an account exists for <span className="font-medium text-foreground">{email}</span>, we sent a
                  link to reset your password. It expires in about an hour.
                </>
              )}
            </p>
            <button
              type="button"
              onClick={() => switchMode("signin")}
              className="min-h-11 self-start font-mono text-[11px] uppercase tracking-wider text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Back to sign in
            </button>
          </div>
        ) : (
          <>
            <div className="flex gap-1 rounded-lg border border-border bg-background p-1" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={mode === "signin"}
                onClick={() => switchMode("signin")}
                className={`min-h-9 flex-1 rounded-md py-2 font-mono text-[11px] uppercase tracking-wider transition-colors ${
                  mode === "signin"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Sign in
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "register"}
                onClick={() => switchMode("register")}
                className={`min-h-9 flex-1 rounded-md py-2 font-mono text-[11px] uppercase tracking-wider transition-colors ${
                  mode === "register"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Create account
              </button>
            </div>

            <h2 className="mt-5 text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
              {role === "staff"
                ? mode === "signin"
                  ? "Sign in with your work account"
                  : "Create your work account"
                : mode === "signin"
                  ? role === "carrier"
                    ? "Carrier portal sign in"
                    : "Shipper portal sign in"
                  : role === "carrier"
                    ? "Create carrier account"
                    : "Create shipper account"}
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
              {role === "staff"
                ? mode === "signin"
                  ? "Enter your verified team email and password."
                  : "Use an approved team email. You must confirm it before the agent desk opens."
                : mode === "signin"
                  ? "Enter your email and password to reach your portal."
                  : "Set up your account. We'll email a link to confirm it before your first sign in."}
            </p>

            <form className="mt-5 flex flex-col gap-3.5" onSubmit={handleSubmit}>
              <label className="flex flex-col gap-1.5">
                <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                  {mode === "signin" && role === "customer" ? "Username or work email" : "Work email"}
                </span>
                <input
                  type={mode === "signin" && role === "customer" ? "text" : "email"}
                  required
                  autoCapitalize="none"
                  autoComplete={mode === "signin" ? "username" : "email"}
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder={copy.emailPlaceholder}
                  className="min-h-11 rounded-lg border border-input bg-background px-3 py-2 text-base text-foreground outline-none placeholder:text-muted-foreground/60 focus:border-ring focus:ring-2 focus:ring-ring/30 sm:text-sm"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                  Password
                </span>
                <input
                  type="password"
                  required
                  autoComplete={mode === "signin" ? "current-password" : "new-password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder={mode === "signin" ? "Your password" : "At least 8 characters"}
                  className="min-h-11 rounded-lg border border-input bg-background px-3 py-2 text-base text-foreground outline-none placeholder:text-muted-foreground/60 focus:border-ring focus:ring-2 focus:ring-ring/30 sm:text-sm"
                />
              </label>

              {mode === "register" && (
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <label className="flex flex-col gap-1.5">
                    <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                      Name <span className="text-muted-foreground/50">· optional</span>
                    </span>
                    <input
                      type="text"
                      autoComplete="name"
                      value={fullName}
                      onChange={(event) => setFullName(event.target.value)}
                      placeholder="Full name"
                      className="min-h-11 rounded-lg border border-input bg-background px-3 py-2 text-base text-foreground outline-none placeholder:text-muted-foreground/60 focus:border-ring focus:ring-2 focus:ring-ring/30 sm:text-sm"
                    />
                  </label>
                  {role !== "staff" && (
                    <label className="flex flex-col gap-1.5">
                      <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                        Company <span className="text-muted-foreground/50">· optional</span>
                      </span>
                      <input
                        type="text"
                        autoComplete="organization"
                        value={company}
                        onChange={(event) => setCompany(event.target.value)}
                        placeholder={copy.companyPlaceholder}
                        className="min-h-11 rounded-lg border border-input bg-background px-3 py-2 text-base text-foreground outline-none placeholder:text-muted-foreground/60 focus:border-ring focus:ring-2 focus:ring-ring/30 sm:text-sm"
                      />
                    </label>
                  )}
                </div>
              )}

              {mode === "register" && (
                <div className="flex flex-col gap-3 rounded-lg border border-border bg-background p-3">
                  <label className="flex flex-col gap-1.5">
                    <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                      Mobile number{" "}
                      <span className="text-muted-foreground/50">{smsOptIn ? "· required for texts" : "· optional"}</span>
                    </span>
                    <input
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel-national"
                      required={smsOptIn}
                      value={phone}
                      onChange={(event) => setPhone(event.target.value)}
                      placeholder="(205) 555-0123"
                      className="min-h-11 rounded-lg border border-input bg-background px-3 py-2 text-base text-foreground outline-none placeholder:text-muted-foreground/60 focus:border-ring focus:ring-2 focus:ring-ring/30 sm:text-sm"
                    />
                  </label>
                  <label className="flex items-start gap-2.5">
                    <input
                      type="checkbox"
                      checked={smsOptIn}
                      onChange={(event) => setSmsOptIn(event.target.checked)}
                      className="mt-0.5 size-4 shrink-0 accent-[color:var(--primary)]"
                    />
                    <span className="text-xs leading-relaxed text-muted-foreground">
                      {SMS_CONSENT_TEXT} See our{" "}
                      <Link href="/privacy" target="_blank" className="text-primary underline underline-offset-2">
                        Privacy Policy
                      </Link>{" "}
                      and{" "}
                      <Link href="/terms" target="_blank" className="text-primary underline underline-offset-2">
                        Terms of Use
                      </Link>
                      .
                    </span>
                  </label>
                </div>
              )}

              {status === "error" && (
                <p role="alert" className="flex items-center gap-2 text-[13px] text-[color:var(--destructive)]">
                  <CircleAlert className="size-4 shrink-0" aria-hidden="true" />
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={status === "submitting"}
                className="mt-0.5 flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary py-2.5 font-mono text-xs uppercase tracking-wider text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-60"
              >
                {status === "submitting"
                  ? mode === "signin"
                    ? "Signing in"
                    : "Creating account"
                  : mode === "signin"
                    ? "Sign in"
                    : "Create account"}
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </button>

              {mode === "signin" && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={handleForgotPassword}
                    disabled={status === "submitting"}
                    className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
                  >
                    Forgot password?
                  </button>
                  {role !== "staff" && (
                    <button
                      type="button"
                      onClick={handleEmailLink}
                      disabled={status === "submitting"}
                      className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-border px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
                    >
                      <MailCheck className="size-3.5" aria-hidden="true" />
                      Email me a sign-in link
                    </button>
                  )}
                </div>
              )}
            </form>
          </>
        )}

        <div className="mt-5 flex items-start gap-2 rounded-lg border border-border bg-background p-3">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
          <p className="text-xs leading-relaxed text-muted-foreground">
            Passwords are encrypted by Supabase Auth and never stored in plain text. Confirmation links are
            single-use and expire automatically.
          </p>
        </div>

        {role === "customer" ? (
          <div className="mt-5 border-t border-border pt-4">
            <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
              Not yet working with Five Nines?
            </p>
            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <RequestCapacityTrigger className="flex min-h-10 items-center justify-center gap-2 rounded-lg border border-border py-2 text-sm font-medium text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <Building2 className="size-4 text-primary" aria-hidden="true" />
                Request capacity
              </RequestCapacityTrigger>
              <Link
                href="/request-documents"
                className="flex min-h-10 items-center justify-center gap-2 rounded-lg border border-border py-2 text-sm font-medium text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <FileText className="size-4 text-primary" aria-hidden="true" />
                Compliance docs
              </Link>
            </div>
          </div>
        ) : role === "carrier" ? (
          <div className="mt-5 border-t border-border pt-4">
            <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
              New carrier looking to haul with us?
            </p>
            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Link
                href="/carriers"
                className="flex min-h-10 items-center justify-center gap-2 rounded-lg border border-border py-2 text-sm font-medium text-primary transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <CheckCircle2 className="size-4" aria-hidden="true" />
                Haul for us
              </Link>
              <Link
                href="/carrier-vetting"
                className="flex min-h-10 items-center justify-center gap-2 rounded-lg border border-border py-2 text-sm font-medium text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
                Carrier requirements
              </Link>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}
