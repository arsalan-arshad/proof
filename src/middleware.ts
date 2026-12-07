import { NextResponse, type NextRequest } from "next/server"
import { readSessionToken, SESSION_COOKIE, VISITOR_COOKIE } from "@/lib/auth/session"

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  if (pathname.startsWith("/p/")) {
    const response = NextResponse.next()
    if (!request.cookies.get(VISITOR_COOKIE)?.value) {
      response.cookies.set(VISITOR_COOKIE, crypto.randomUUID(), {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 24 * 365,
      })
    }
    return response
  }

  if (pathname.startsWith("/dashboard") || pathname === "/onboarding") {
    const token = request.cookies.get(SESSION_COOKIE)?.value
    const userId = token ? await readSessionToken(token) : null
    if (!userId) {
      const url = request.nextUrl.clone()
      url.pathname = "/login"
      url.searchParams.set("next", pathname)
      return NextResponse.redirect(url)
    }
  }

  return NextResponse.next()
}

export const config = {
  matcher: ["/dashboard/:path*", "/onboarding", "/p/:path*"],
}
