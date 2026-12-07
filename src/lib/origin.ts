import { headers } from "next/headers"

export async function appOrigin(): Promise<string> {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim()
  if (configured) return configured.replace(/\/$/, "")
  const headerList = await headers()
  const host = headerList.get("x-forwarded-host") ?? headerList.get("host") ?? "127.0.0.1:3457"
  const proto = headerList.get("x-forwarded-proto") ?? "http"
  return `${proto}://${host}`
}
