import "server-only"
import { createAdminClient } from "@/lib/supabase/admin"

export type WebRequestInput = {
  reference: string
  source: "quote-drawer" | "request-capacity"
  mode: string
  contactName?: string
  contactEmail?: string
  contactPhone?: string
  company?: string
  details: Record<string, string | string[]>
}

const clip = (value: string | undefined, max: number) => (value ? value.slice(0, max) : null)

function clipDetails(details: WebRequestInput["details"]) {
  const out: Record<string, string | string[]> = {}
  for (const [key, value] of Object.entries(details)) {
    out[key.slice(0, 60)] = Array.isArray(value)
      ? value.slice(0, 20).map((v) => v.slice(0, 200))
      : value.slice(0, 4000)
  }
  return out
}

/** Records a website visitor's request. Never throws: the dispatch email is the fallback. */
export async function saveWebRequest(input: WebRequestInput): Promise<boolean> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return false
  try {
    const { error } = await createAdminClient()
      .from("fn_web_requests")
      .insert({
        reference: input.reference.slice(0, 40),
        source: input.source,
        mode: input.mode.slice(0, 40),
        contact_name: clip(input.contactName, 200),
        contact_email: clip(input.contactEmail, 254),
        contact_phone: clip(input.contactPhone, 40),
        company: clip(input.company, 200),
        details: clipDetails(input.details),
      })
    if (error) {
      console.error("[web-requests] insert failed:", error.message, { reference: input.reference })
      return false
    }
    return true
  } catch (error) {
    console.error("[web-requests] insert threw:", error instanceof Error ? error.message : error)
    return false
  }
}
