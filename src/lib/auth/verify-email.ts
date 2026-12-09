import { randomBytes } from "crypto"
import { prisma } from "@/lib/db"
import { sendVerificationEmail } from "@/lib/email"

export function newEmailVerifyToken(): string {
  return randomBytes(32).toString("hex")
}

function publicOrigin(): string {
  return (process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://127.0.0.1:3457").replace(/\/$/, "")
}

export async function issueEmailVerification(userId: string): Promise<{ ok: true } | { ok: false; reason: string }> {
  const user = await prisma.user.findUnique({ where: { id: userId } })
  if (!user) return { ok: false, reason: "Account not found." }
  if (user.emailVerifiedAt) return { ok: true }

  const token = newEmailVerifyToken()
  await prisma.user.update({
    where: { id: user.id },
    data: { emailVerifyToken: token, emailVerifySentAt: new Date() },
  })

  const verifyUrl = `${publicOrigin()}/verify-email?token=${encodeURIComponent(token)}`
  const sent = await sendVerificationEmail({ to: user.email, name: user.name, verifyUrl })
  if (!sent.sent) return { ok: false, reason: sent.reason }
  return { ok: true }
}

export async function verifyEmailToken(token: string): Promise<{ ok: true; userId: string } | { ok: false; reason: string }> {
  const clean = token.trim()
  if (!clean) return { ok: false, reason: "Missing verification token." }
  const user = await prisma.user.findFirst({ where: { emailVerifyToken: clean } })
  if (!user) return { ok: false, reason: "That verification link is invalid or already used." }
  await prisma.user.update({
    where: { id: user.id },
    data: {
      emailVerifiedAt: new Date(),
      emailVerifyToken: null,
    },
  })
  return { ok: true, userId: user.id }
}
