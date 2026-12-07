import { NextResponse } from "next/server"
import { prisma } from "@/lib/db"

export async function POST(request: Request) {
  const header = request.headers.get("authorization") ?? ""
  const token = /^bearer\s+/i.test(header) ? header.replace(/^bearer\s+/i, "").trim() : ""
  if (!token) {
    return NextResponse.json({ error: "Send the company API key as a Bearer token." }, { status: 401 })
  }

  const company = await prisma.company.findUnique({
    where: { eventApiKey: token },
    select: { id: true },
  })
  if (!company) {
    return NextResponse.json({ error: "Unknown API key." }, { status: 401 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Expected a JSON body." }, { status: 400 })
  }

  const record = body && typeof body === "object" ? (body as Record<string, unknown>) : {}
  const type = record.type
  const userId = record.userId
  if (type !== "signup" && type !== "active") {
    return NextResponse.json({ error: 'type must be "signup" or "active".' }, { status: 400 })
  }
  if (typeof userId !== "string" || userId.trim().length < 1 || userId.length > 200) {
    return NextResponse.json({ error: "userId is required." }, { status: 400 })
  }

  let occurredAt = new Date()
  if (record.occurredAt !== undefined) {
    if (typeof record.occurredAt !== "string") {
      return NextResponse.json({ error: "occurredAt must be an ISO timestamp." }, { status: 400 })
    }
    occurredAt = new Date(record.occurredAt)
    if (Number.isNaN(occurredAt.getTime())) {
      return NextResponse.json({ error: "occurredAt must be an ISO timestamp." }, { status: 400 })
    }
    if (occurredAt.getTime() > Date.now() + 5 * 60 * 1000) {
      return NextResponse.json({ error: "occurredAt cannot be in the future." }, { status: 400 })
    }
  }

  await prisma.usageEvent.create({
    data: {
      companyId: company.id,
      type,
      userId: userId.trim(),
      occurredAt,
      source: "events",
    },
  })

  return NextResponse.json({ ok: true }, { status: 201 })
}
