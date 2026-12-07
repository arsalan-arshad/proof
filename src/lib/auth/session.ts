import { SignJWT, jwtVerify } from "jose"

export const SESSION_COOKIE = "proof_session"
export const VISITOR_COOKIE = "proof_sid"
export const GATE_COOKIE = "proof_gate"

function secretKey(): Uint8Array | null {
  const value = process.env.SESSION_SECRET
  if (!value) return null
  return new TextEncoder().encode(value)
}

export async function signSession(userId: string): Promise<string> {
  const key = secretKey()
  if (!key) throw new Error("SESSION_SECRET is not set")
  return new SignJWT({ purpose: "session" })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(key)
}

export async function readSessionToken(token: string): Promise<string | null> {
  const key = secretKey()
  if (!key) return null
  try {
    const { payload } = await jwtVerify(token, key)
    if (payload.purpose !== "session") return null
    return typeof payload.sub === "string" ? payload.sub : null
  } catch {
    return null
  }
}

export async function signGateGrants(grants: Record<string, string>): Promise<string> {
  const key = secretKey()
  if (!key) throw new Error("SESSION_SECRET is not set")
  return new SignJWT({ purpose: "gate", grants })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(key)
}

export async function readGateGrants(token: string): Promise<Record<string, string>> {
  const key = secretKey()
  if (!key) return {}
  try {
    const { payload } = await jwtVerify(token, key)
    if (payload.purpose !== "gate" || !payload.grants || typeof payload.grants !== "object") return {}
    const grants: Record<string, string> = {}
    for (const [slug, email] of Object.entries(payload.grants as Record<string, unknown>)) {
      if (typeof email === "string") grants[slug] = email
    }
    return grants
  } catch {
    return {}
  }
}

export const sessionCookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: 60 * 60 * 24 * 30,
}
