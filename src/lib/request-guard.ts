import { headers } from "next/headers"

/** Block cross-site form posts; allow same-origin and clients that omit the header. */
export async function assertSameOriginMutation(): Promise<{ ok: true } | { ok: false; reason: string }> {
  const site = (await headers()).get("sec-fetch-site")
  if (site && site !== "same-origin" && site !== "none") {
    return { ok: false, reason: "Cross-site requests are not allowed." }
  }
  return { ok: true }
}
