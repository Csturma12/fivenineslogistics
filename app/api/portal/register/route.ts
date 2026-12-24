import { type NextRequest, NextResponse } from "next/server"
import { publicOrigin } from "@/lib/public-origin"
import { createAdminClient } from "@/lib/supabase/admin"
import { sendPortalEmail, verifyEmailHtml } from "@/lib/portal-mail"
import { isAgentDeskEmail } from "@/lib/portal-access-policy"
import { SMS_CONSENT_TEXT, SMS_CONSENT_VERSION, normalizeUsPhone } from "@/lib/sms-consent"

type Role = "customer" | "carrier" | "staff"

function isEmail(v: unknown): v is string {
  return typeof v === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)
}

function clean(v: unknown): string | null {
  if (typeof v !== "string") return null
  const t = v.trim().slice(0, 120)
  return t.length ? t : null
}

export async function POST(req: NextRequest) {
  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 })
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : ""
  const password = typeof body.password === "string" ? body.password : ""
  const requestedRole = body.role
  const fullName = clean(body.fullName)
  const company = clean(body.company)
  const smsOptIn = body.smsOptIn === true
  const phone = normalizeUsPhone(body.phone)

  if (smsOptIn && !phone) {
    return NextResponse.json(
      { error: "Enter a valid US mobile number to receive text messages, or uncheck the box." },
      { status: 400 },
    )
  }

  if (!isEmail(email)) {
    return NextResponse.json({ error: "Enter a valid work email." }, { status: 400 })
  }
  if (password.length < 8) {
    return NextResponse.json({ error: "Password must be at least 8 characters." }, { status: 400 })
  }
  if (requestedRole !== "customer" && requestedRole !== "carrier" && requestedRole !== "staff") {
    return NextResponse.json({ error: "Choose a valid portal." }, { status: 400 })
  }
  if (requestedRole === "staff" && !isAgentDeskEmail(email)) {
    return NextResponse.json({ error: "Use an approved team email for the agent desk." }, { status: 400 })
  }

  const role: Role = requestedRole
  const supabase = createAdminClient()

  // generateLink(type:signup) creates the (unconfirmed) user AND returns a
  // confirmation token we email ourselves via the Gmail mailer — the built-in Supabase
  // mailer only reaches org addresses and is heavily rate-limited.
  const { data: linkData, error: linkErr } = await supabase.auth.admin.generateLink({
    type: "signup",
    email,
    password,
    options: {
      data: { full_name: fullName },
      redirectTo: `${publicOrigin(req)}/auth/confirm`,
    },
  })

  if (linkErr) {
    if (/registered|already|exists/i.test(linkErr.message)) {
      return NextResponse.json(
        { error: "An account with this email already exists. Sign in or reset your password." },
        { status: 409 },
      )
    }
    if (/password/i.test(linkErr.message)) {
      return NextResponse.json({ error: linkErr.message }, { status: 400 })
    }
    console.error("[v0] register generateLink error:", linkErr.message)
    return NextResponse.json({ error: "Could not create your account. Try again." }, { status: 500 })
  }

  const userId = linkData.user?.id
  const hashedToken = linkData.properties?.hashed_token
  if (!userId || !hashedToken) {
    return NextResponse.json({ error: "Could not create your account. Try again." }, { status: 500 })
  }

  // Role/company only pick the portal view. Staff access is always derived
  // from the verified Auth email; this metadata does not grant access.
  const { error: metaErr } = await supabase.auth.admin.updateUserById(userId, {
    app_metadata: {
      role,
      company: company ?? (role === "staff" ? "Five Nines Logistics" : role === "carrier" ? "Your authority" : "Your account"),
      phone,
      sms_consent: smsOptIn
        ? {
            opted_in: true,
            phone,
            consented_at: new Date().toISOString(),
            text_version: SMS_CONSENT_VERSION,
            text: SMS_CONSENT_TEXT,
            source: "portal_signup",
            ip: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
            user_agent: req.headers.get("user-agent")?.slice(0, 300) ?? null,
          }
        : { opted_in: false },
    },
  })
  if (metaErr) {
    console.error("[v0] register metadata error:", metaErr.message)
    return NextResponse.json({ error: "Could not finish setting up your account. Try again." }, { status: 500 })
  }

  const confirmUrl = `${publicOrigin(req)}/auth/confirm?token_hash=${hashedToken}&type=signup&next=${encodeURIComponent(
    role === "staff" ? "/agent-desk" : "/portal/home",
  )}`

  const { error: mailErr } = await sendPortalEmail({
    to: [email],
    subject: "Confirm your Five Nines portal account",
    html: verifyEmailHtml(confirmUrl),
    idempotencyKey: `portal-verify/${userId}/${Math.floor(Date.now() / 60000)}`,
  })

  if (mailErr) {
    console.error("[v0] register mail error:", mailErr.message)
    return NextResponse.json(
      { error: "Account created, but we could not send the confirmation email. Try again shortly." },
      { status: 500 },
    )
  }

  return NextResponse.json({ outcome: "confirm" })
}
