import { cookies } from "next/headers"
import { NextResponse } from "next/server"
import { gateEmailFor, getCurrentUser } from "@/lib/auth/current"
import { VISITOR_COOKIE } from "@/lib/auth/session"
import { prisma } from "@/lib/db"
import { touchView } from "@/lib/views"

export async function POST(request: Request) {
  let slug = ""
  try {
    const body = (await request.json()) as { slug?: unknown }
    slug = typeof body.slug === "string" ? body.slug : ""
  } catch {
    return NextResponse.json({ error: "Expected JSON." }, { status: 400 })
  }

  const company = await prisma.company.findUnique({
    where: { slug },
    select: { id: true, ownerId: true },
  })
  if (!company) return NextResponse.json({ error: "Not found." }, { status: 404 })

  const user = await getCurrentUser()
  if (user?.id === company.ownerId) return NextResponse.json({ ignored: true })

  const jar = await cookies()
  const sessionId = jar.get(VISITOR_COOKIE)?.value
  if (!sessionId) return NextResponse.json({ error: "Missing session." }, { status: 400 })

  await touchView({
    companyId: company.id,
    sessionId,
    email: await gateEmailFor(slug),
  })
  return NextResponse.json({ ok: true })
}
