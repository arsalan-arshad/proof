import Link from "next/link"
import { AuthShell } from "@/components/auth-shell"
import { Button } from "@/components/ui/button"
import { verifyEmailToken } from "@/lib/auth/verify-email"

export const dynamic = "force-dynamic"

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>
}) {
  const { token } = await searchParams
  const result = token ? await verifyEmailToken(token) : { ok: false as const, reason: "Missing verification token." }

  return (
    <AuthShell
      title={result.ok ? "Email verified" : "Could not verify"}
      lede={
        result.ok
          ? "Your email is confirmed. Founder replies can now be emailed when an investor left an address."
          : result.reason
      }
      footer={
        <Link href="/dashboard" className="text-foreground underline">
          Continue to the dashboard
        </Link>
      }
    >
      <Button asChild className="w-full">
        <Link href={result.ok ? "/dashboard" : "/login"}>{result.ok ? "Open dashboard" : "Log in"}</Link>
      </Button>
    </AuthShell>
  )
}
