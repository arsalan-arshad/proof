import { cookies } from "next/headers"
import { NextResponse } from "next/server"
import { VISITOR_COOKIE } from "@/lib/auth/session"
import { prisma } from "@/lib/db"
import { listThread } from "@/lib/qa/ask"

export async function GET(request: Request) {
  const slug = new URL(request.url).searchParams.get("slug") ?? ""
  const company = await prisma.company.findUnique({ where: { slug }, select: { id: true } })
  if (!company) return NextResponse.json({ error: "Not found." }, { status: 404 })

  const jar = await cookies()
  const sessionId = jar.get(VISITOR_COOKIE)?.value
  if (!sessionId) return NextResponse.json({ messages: [] })

  const messages = await listThread(company.id, sessionId)
  return NextResponse.json({ messages })
}
