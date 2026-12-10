import { randomBytes } from "crypto"
import { prisma } from "@/lib/db"
import { sendVerificationEmail } from "@/lib/email"

export const EMAIL_VERIFY_TTL_MS = 24 * 60 * 60 * 1000
export const EMAIL_VERIFY_RESEND_COOLDOWN_MS = 60 * 1000
export const EMAIL_VERIFY_DAILY_RESEND_CAP = 10

export function newEmailVerifyToken(): string {
  return randomBytes(32).toString("hex")
}

function publicOrigin(): string {
  return (process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://127.0.0.1:3457").replace(/\/$/, "")
}

export function tokenExpiresAt(sentAt: Date): Date {
  return new Date(sentAt.getTime() + EMAIL_VERIFY_TTL_MS)
}

export function isTokenExpired(sentAt: Date | null | undefined, now = new Date()): boolean {
  if (!sentAt) return true
  return now.getTime() > tokenExpiresAt(sentAt).getTime()
}

function sameUtcDay(a: Date, b: Date): boolean {
  return (
    a.getUTCFullYear() === b.getUTCFullYear() &&
    a.getUTCMonth() === b.getUTCMonth() &&
    a.getUTCDate() === b.getUTCDate()
  )
}

export function nextResendState(input: {
  lastResendAt: Date | null
  resendCount: number
  now?: Date
}): { ok: true; count: number } | { ok: false; reason: string } {
  const now = input.now ?? new Date()
  if (input.lastResendAt) {
    const waitMs = EMAIL_VERIFY_RESEND_COOLDOWN_MS - (now.getTime() - input.lastResendAt.getTime())
    if (waitMs > 0) {
      const seconds = Math.max(1, Math.ceil(waitMs / 1000))
      return { ok: false, reason: `Wait ${seconds}s before requesting another verification email.` }
    }
  }
  const count =
    input.lastResendAt && sameUtcDay(input.lastResendAt, now) ? input.resendCount : 0
  if (count >= EMAIL_VERIFY_DAILY_RESEND_CAP) {
    return {
      ok: false,
      reason: `Verification email limit reached (${EMAIL_VERIFY_DAILY_RESEND_CAP} per day).`,
    }
  }
  return { ok: true, count: count + 1 }
}

export async function issueEmailVerification(
  userId: string,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const user = await prisma.user.findUnique({ where: { id: userId } })
  if (!user) return { ok: false, reason: "Account not found." }
  if (user.emailVerifiedAt) return { ok: true }

  const now = new Date()
  const resendGate = nextResendState({
    lastResendAt: user.emailVerifyLastResendAt,
    resendCount: user.emailVerifyResendCount,
    now,
  })
  if (!resendGate.ok) return resendGate

  const expired = isTokenExpired(user.emailVerifySentAt, now)
  const reuseExisting = Boolean(user.emailVerifyToken) && !expired
  const token = reuseExisting ? user.emailVerifyToken! : newEmailVerifyToken()
  const sentAt = reuseExisting && user.emailVerifySentAt ? user.emailVerifySentAt : now

  await prisma.user.update({
    where: { id: user.id },
    data: {
      emailVerifyToken: token,
      emailVerifySentAt: sentAt,
      emailVerifyLastResendAt: now,
      emailVerifyResendCount: resendGate.count,
    },
  })

  const verifyUrl = `${publicOrigin()}/verify-email?token=${encodeURIComponent(token)}`
  const sent = await sendVerificationEmail({ to: user.email, name: user.name, verifyUrl })
  if (!sent.sent) return { ok: false, reason: sent.reason }
  return { ok: true }
}

export async function verifyEmailToken(
  token: string,
  now = new Date(),
): Promise<{ ok: true; userId: string } | { ok: false; reason: string }> {
  const clean = token.trim()
  if (!clean) return { ok: false, reason: "Missing verification token." }
  const user = await prisma.user.findFirst({ where: { emailVerifyToken: clean } })
  if (!user) return { ok: false, reason: "That verification link is invalid or already used." }
  if (isTokenExpired(user.emailVerifySentAt, now)) {
    return { ok: false, reason: "That verification link has expired. Request a new one." }
  }
  await prisma.user.update({
    where: { id: user.id },
    data: {
      emailVerifiedAt: now,
      emailVerifyToken: null,
      emailVerifySentAt: null,
      emailVerifyLastResendAt: null,
      emailVerifyResendCount: 0,
    },
  })
  return { ok: true, userId: user.id }
}
