import { redirect } from "next/navigation"
import { OnboardingForm } from "@/components/account-forms"
import { AuthShell } from "@/components/auth-shell"
import { requireUser } from "@/lib/auth/current"

export const dynamic = "force-dynamic"

export default async function OnboardingPage() {
  const user = await requireUser()
  if (user.companies[0]) redirect("/dashboard")

  return (
    <AuthShell title="Name the company" lede="A name, one line on what it does, and a logo. You can change all three later.">
      <OnboardingForm />
    </AuthShell>
  )
}
