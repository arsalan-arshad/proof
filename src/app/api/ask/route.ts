import { cookies } from "next/headers"
import { NextResponse } from "next/server"
import { gateEmailFor, getCurrentUser } from "@/lib/auth/current"
import { VISITOR_COOKIE } from "@/lib/auth/session"
import { prisma } from "@/lib/db"
import { askCompany } from "@/lib/qa/ask"

export async function POST(request: Request) {
  let slug = ""
  let question = ""
  try {
    const body = (await request.json()) as { slug?: unknown; question?: unknown }
    slug = typeof body.slug === "string" ? body.slug : ""
    question = typeof body.question === "string" ? body.question.trim() : ""
  } catch {
    return NextResponse.json({ error: "Expected JSON." }, { status: 400 })
  }

  if (!slug || question.length < 1 || question.length > 1000) {
    return NextResponse.json({ error: "Ask a question in 1,000 characters or fewer." }, { status: 400 })
  }

  const company = await prisma.company.findUnique({ where: { slug } })
  if (!company) return NextResponse.json({ error: "Not found." }, { status: 404 })

  const jar = await cookies()
  const sessionId = jar.get(VISITOR_COOKIE)?.value
  if (!sessionId) {
    return NextResponse.json({ error: "Refresh the page and try again." }, { status: 400 })
  }

  const user = await getCurrentUser()
  const email = await gateEmailFor(slug)
  if (company.emailGate && !email && user?.id !== company.ownerId) {
    return NextResponse.json({ error: "Enter your email to ask a question." }, { status: 401 })
  }

  const messages = await askCompany({
    companyId: company.id,
    sessionId,
    email,
    question,
  })
  return NextResponse.json({ messages })
}
