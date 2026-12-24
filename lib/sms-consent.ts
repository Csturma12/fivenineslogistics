export const SMS_CONSENT_VERSION = "2026-12-23"

export const SMS_CONSENT_TEXT =
  "I agree to receive text messages from Five Nines Logistics about my shipments, loads, and account at the mobile number provided. Message frequency varies. Message and data rates may apply. Reply STOP to opt out or HELP for help. Consent is not a condition of signing up."

export function normalizeUsPhone(raw: unknown): string | null {
  if (typeof raw !== "string") return null
  const digits = raw.replace(/\D/g, "")
  if (digits.length === 10 && /^[2-9]/.test(digits)) return `+1${digits}`
  if (digits.length === 11 && digits.startsWith("1") && /^[2-9]/.test(digits[1])) return `+${digits}`
  return null
}
