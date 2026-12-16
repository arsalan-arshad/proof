import Link from "next/link"
import { redirect } from "next/navigation"
import { SignupForm } from "@/components/account-forms"
import { AuthShell } from "@/components/auth-shell"
import { getCurrentUser } from "@/lib/auth/current"

export const dynamic = "force-dynamic"

export default async function SignupPage() {
  const user = await getCurrentUser()
  if (user) redirect(user.companies[0] ? "/dashboard" : "/onboarding")

  return (
    <AuthShell
      title="Create your page"
      lede="You'll name the company next, then connect Stripe or load demo data."
      footer={
        <>
          Already have an account?{" "}
          <Link href="/login" className="text-foreground underline">
            Log in
          </Link>
        </>
      }
    >
      <p className="mb-4 text-sm text-muted-foreground">Free during beta. No credit card needed.</p>
      <SignupForm />
    </AuthShell>
  )
}
