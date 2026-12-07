import { NextResponse } from "next/server"
import { prisma } from "@/lib/db"
import { refreshCompanyMetrics } from "@/lib/metrics/refresh"
import { syncStripeCompany } from "@/lib/stripe/sync"

async function handle(request: Request) {
  const secret = process.env.CRON_SECRET
  const header = request.headers.get("authorization")
  if (!secret || header !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const companies = await prisma.company.findMany({ include: { stripe: true } })
  let synced = 0
  for (const company of companies) {
    const connection = company.stripe
    const stale =
      !connection?.lastSyncAt || Date.now() - connection.lastSyncAt.getTime() > 15 * 60 * 1000
    if (!company.isDemo && connection?.encryptedKey && connection.mode === "restricted_key" && stale) {
      const result = await syncStripeCompany(company.id)
      if (result.ok) synced += 1
    }
    await refreshCompanyMetrics(company.id)
  }

  return NextResponse.json({ synced, recomputed: companies.length })
}

export function GET(request: Request) {
  return handle(request)
}

export function POST(request: Request) {
  return handle(request)
}
