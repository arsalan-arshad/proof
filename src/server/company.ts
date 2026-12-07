"use server"

import { cookies } from "next/headers"
import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { requireCompany, requireUser } from "@/lib/auth/current"
import { GATE_COOKIE, readGateGrants, sessionCookieOptions, signGateGrants, VISITOR_COOKIE } from "@/lib/auth/session"
import { createEventApiKey, encryptSecret } from "@/lib/crypto"
import { replaceCompanyWithDemo } from "@/lib/demo/load"
import { sanitizeLogoUrl } from "@/lib/logo"
import { metricDefinition } from "@/lib/metrics/catalog"
import { refreshCompanyMetrics } from "@/lib/metrics/refresh"
import { prisma } from "@/lib/db"
import { uniqueSlug } from "@/lib/slug"
import { isStripeSecretKey, syncStripeCompany } from "@/lib/stripe/sync"
import { isEmail, normalizeEmail } from "@/lib/validators"
import { touchView } from "@/lib/views"

export type FormState = { error: string; saved?: boolean }

export async function createCompany(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser()
  if (user.companies.length > 0) redirect("/dashboard")

  const name = String(formData.get("name") ?? "").trim()
  const pitch = String(formData.get("pitch") ?? "").trim()
  const rawLogo = String(formData.get("logoUrl") ?? "").trim()
  const logoUrl = sanitizeLogoUrl(rawLogo)

  if (name.length < 1 || name.length > 80) return { error: "Company name needs 1–80 characters." }
  if (pitch.length < 1 || pitch.length > 160) return { error: "Keep the pitch to one line, under 160 characters." }
  if (rawLogo && !logoUrl) return { error: "Logo must be an https URL or a small image." }

  const company = await prisma.company.create({
    data: {
      ownerId: user.id,
      slug: await uniqueSlug(name),
      name,
      pitch,
      logoUrl,
      eventApiKey: createEventApiKey(),
    },
  })
  await refreshCompanyMetrics(company.id)
  redirect("/dashboard/connections")
}

export async function updateProfile(_prev: FormState, formData: FormData): Promise<FormState> {
  const { company } = await requireCompany()
  const name = String(formData.get("name") ?? "").trim()
  const pitch = String(formData.get("pitch") ?? "").trim()
  const founderNote = String(formData.get("founderNote") ?? "").trim()
  const rawLogo = String(formData.get("logoUrl") ?? "").trim()
  const logoUrl = sanitizeLogoUrl(rawLogo)
  const emailGate = formData.get("emailGate") === "on"

  if (name.length < 1 || name.length > 80) return { error: "Company name needs 1–80 characters." }
  if (pitch.length < 1 || pitch.length > 160) return { error: "Keep the pitch to one line, under 160 characters." }
  if (founderNote.length > 600) return { error: "Keep the founder note under 600 characters." }
  if (rawLogo && !logoUrl) return { error: "Logo must be an https URL or a small image." }

  await prisma.company.update({
    where: { id: company.id },
    data: {
      name,
      pitch,
      founderNote: founderNote || null,
      logoUrl,
      emailGate,
    },
  })
  revalidatePath("/dashboard")
  revalidatePath(`/p/${company.slug}`)
  return { error: "", saved: true }
}

export async function setMetricPublic(key: string, isPublic: boolean) {
  const { company } = await requireCompany()
  if (!metricDefinition(key)) return
  await prisma.metric.update({
    where: { companyId_key: { companyId: company.id, key } },
    data: { isPublic },
  })
  revalidatePath("/dashboard/metrics")
  revalidatePath(`/p/${company.slug}`)
}

export async function connectStripe(_prev: FormState, formData: FormData): Promise<FormState> {
  const { company } = await requireCompany()
  const key = String(formData.get("key") ?? "").trim()
  if (!isStripeSecretKey(key)) {
    return { error: "Paste a restricted key (rk_test_ or rk_live_) or a secret key (sk_)." }
  }

  await prisma.stripeConnection.upsert({
    where: { companyId: company.id },
    create: {
      companyId: company.id,
      mode: "restricted_key",
      encryptedKey: encryptSecret(key),
      keyLast4: key.slice(-4),
    },
    update: {
      mode: "restricted_key",
      encryptedKey: encryptSecret(key),
      keyLast4: key.slice(-4),
      lastError: null,
    },
  })

  const synced = await syncStripeCompany(company.id)
  await refreshCompanyMetrics(company.id)
  revalidatePath("/dashboard/connections")
  revalidatePath("/dashboard/metrics")
  revalidatePath(`/p/${company.slug}`)
  if (!synced.ok) return { error: synced.error }
  return { error: "", saved: true }
}

export async function syncNow(): Promise<void> {
  const { company } = await requireCompany()
  const synced = await syncStripeCompany(company.id)
  await refreshCompanyMetrics(company.id)
  revalidatePath("/dashboard/connections")
  revalidatePath("/dashboard/metrics")
  revalidatePath(`/p/${company.slug}`)
  if (!synced.ok) {
    redirect(`/dashboard/connections?error=${encodeURIComponent(synced.error)}`)
  }
  redirect("/dashboard/connections")
}

export async function loadDemo(): Promise<void> {
  const { company } = await requireCompany()
  await replaceCompanyWithDemo(company.id)
  revalidatePath("/dashboard")
  revalidatePath(`/p/${company.slug}`)
  redirect("/dashboard")
}

export async function unlockProof(slug: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const email = normalizeEmail(String(formData.get("email") ?? ""))
  if (!isEmail(email)) return { error: "Enter the email where a reply should be sent." }

  const company = await prisma.company.findUnique({ where: { slug }, select: { id: true, emailGate: true } })
  if (!company) redirect("/")
  if (!company.emailGate) redirect(`/p/${slug}`)

  const jar = await cookies()
  const existing = jar.get(GATE_COOKIE)?.value
  const grants = existing ? await readGateGrants(existing) : {}
  grants[slug] = email
  jar.set(GATE_COOKIE, await signGateGrants(grants), sessionCookieOptions)

  const sessionId = jar.get(VISITOR_COOKIE)?.value
  if (sessionId) {
    await touchView({ companyId: company.id, sessionId, email })
  }
  redirect(`/p/${slug}`)
}
