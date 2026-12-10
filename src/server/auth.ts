"use server"

import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { requireUser } from "@/lib/auth/current"
import { isProtectedHarborAccount } from "@/lib/auth/harbor"
import { hashPassword, verifyPassword } from "@/lib/auth/password"
import { issueEmailVerification } from "@/lib/auth/verify-email"
import { SESSION_COOKIE, sessionCookieOptions, signSession } from "@/lib/auth/session"
import { prisma } from "@/lib/db"
import { assertSameOriginMutation } from "@/lib/request-guard"
import { isEmail, normalizeEmail, safeNextPath } from "@/lib/validators"

export type AuthState = { error: string }

export async function signup(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const name = String(formData.get("name") ?? "").trim()
  const email = normalizeEmail(String(formData.get("email") ?? ""))
  const password = String(formData.get("password") ?? "")

  if (name.length < 1 || name.length > 80) return { error: "Enter your name." }
  if (!isEmail(email)) return { error: "Enter a valid email." }
  if (password.length < 8) return { error: "Use at least 8 characters." }

  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } })
  if (existing) return { error: "An account with that email already exists." }

  const user = await prisma.user.create({
    data: { name, email, passwordHash: await hashPassword(password) },
  })
  const verification = await issueEmailVerification(user.id)
  const jar = await cookies()
  jar.set(SESSION_COOKIE, await signSession(user.id), sessionCookieOptions)
  if (!verification.ok) {
    redirect(`/onboarding?verifyError=${encodeURIComponent(verification.reason)}`)
  }
  redirect("/onboarding?verify=sent")
}

export async function login(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = normalizeEmail(String(formData.get("email") ?? ""))
  const password = String(formData.get("password") ?? "")
  const user = await prisma.user.findUnique({ where: { email } })
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    return { error: "Email or password is wrong." }
  }
  const jar = await cookies()
  jar.set(SESSION_COOKIE, await signSession(user.id), sessionCookieOptions)
  redirect(safeNextPath(formData.get("next")))
}

export async function logout() {
  const jar = await cookies()
  jar.delete(SESSION_COOKIE)
  redirect("/")
}

export async function resendVerification(): Promise<void> {
  const jar = await cookies()
  const token = jar.get(SESSION_COOKIE)?.value
  if (!token) redirect("/login")
  const { readSessionToken } = await import("@/lib/auth/session")
  const userId = await readSessionToken(token)
  if (!userId) redirect("/login")
  const result = await issueEmailVerification(userId)
  if (!result.ok) redirect(`/dashboard/inbox?error=${encodeURIComponent(result.reason)}`)
  redirect("/dashboard/inbox?verify=sent")
}

export async function deleteAccount(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const origin = await assertSameOriginMutation()
  if (!origin.ok) return { error: origin.reason }

  const user = await requireUser()
  if (isProtectedHarborAccount(user)) {
    return { error: "The Harbor demo account cannot be deleted." }
  }

  const confirmation = String(formData.get("confirmation") ?? "").trim()
  if (confirmation !== "DELETE") {
    return { error: 'Type DELETE to confirm permanently removing this account.' }
  }

  await prisma.user.delete({ where: { id: user.id } })
  const jar = await cookies()
  jar.delete(SESSION_COOKIE)
  redirect("/")
}
