import Link from "next/link"
import { redirect } from "next/navigation"
import { AuthShell } from "@/components/auth-shell"
import { LoginForm } from "@/components/account-forms"
import { getCurrentUser } from "@/lib/auth/current"

export const dynamic = "force-dynamic"

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const user = await getCurrentUser()
  if (user) redirect(user.companies[0] ? "/dashboard" : "/onboarding")
  const { next } = await searchParams

  return (
    <AuthShell
      title="Log in"
      lede="Your page, the inbox, and who has been reading it."
      footer={
        <>
          No account?{" "}
          <Link href="/signup" className="text-foreground underline">
            Create one
          </Link>
        </>
      }
    >
      <LoginForm next={next} />
      <p className="mt-8 text-sm text-muted-foreground">
        Looking for the public demo? Open{" "}
        <Link href="/p/harbor" className="text-foreground underline">
          /p/harbor
        </Link>
        .
      </p>
    </AuthShell>
  )
}
