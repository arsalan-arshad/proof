import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { cache } from "react"
import { GATE_COOKIE, readGateGrants, readSessionToken, SESSION_COOKIE } from "@/lib/auth/session"
import { prisma } from "@/lib/db"

export const getCurrentUser = cache(async () => {
  const jar = await cookies()
  const token = jar.get(SESSION_COOKIE)?.value
  if (!token) return null
  const userId = await readSessionToken(token)
  if (!userId) return null
  return prisma.user.findUnique({
    where: { id: userId },
    include: { companies: { orderBy: { createdAt: "asc" } } },
  })
})

export async function requireUser() {
  const user = await getCurrentUser()
  if (!user) redirect("/login")
  return user
}

export async function requireCompany() {
  const user = await requireUser()
  const company = user.companies[0]
  if (!company) redirect("/onboarding")
  return { user, company }
}

export async function gateEmailFor(slug: string): Promise<string | null> {
  const jar = await cookies()
  const token = jar.get(GATE_COOKIE)?.value
  if (!token) return null
  const grants = await readGateGrants(token)
  return grants[slug] ?? null
}
