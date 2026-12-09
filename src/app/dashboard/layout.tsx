import Link from "next/link"
import { PRODUCT_NAME } from "@/lib/brand"
import { requireCompany } from "@/lib/auth/current"
import { DashboardNav } from "@/components/dashboard-nav"
import { Button } from "@/components/ui/button"
import { prisma } from "@/lib/db"
import { logout } from "@/server/auth"

export const dynamic = "force-dynamic"

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, company } = await requireCompany()
  const pending = await prisma.investorQuestion.count({
    where: { companyId: company.id, status: "pending" },
  })

  return (
    <div className="min-h-screen overflow-x-hidden md:grid md:grid-cols-[220px_minmax(0,1fr)]">
      <aside className="min-w-0 border-b border-border bg-card md:min-h-screen md:border-r md:border-b-0">
        <div className="flex items-center justify-between px-4 py-4">
          <Link href="/dashboard" className="font-heading text-2xl tracking-tight">
            {PRODUCT_NAME}
          </Link>
          <form action={logout} className="md:hidden">
            <button type="submit" className="text-sm text-muted-foreground">
              Log out
            </button>
          </form>
        </div>
        <DashboardNav pending={pending} />
        <div className="hidden px-4 py-6 md:block">
          <p className="truncate text-xs text-muted-foreground">{user.email}</p>
          <form action={logout} className="mt-2">
            <button type="submit" className="text-sm text-muted-foreground hover:text-foreground">
              Log out
            </button>
          </form>
        </div>
      </aside>
      <div className="min-w-0">
        <header className="flex items-center justify-between gap-4 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <p className="truncate font-medium">{company.name}</p>
            <p className="truncate text-sm text-muted-foreground">/p/{company.slug}</p>
          </div>
          <Button asChild variant="outline" className="h-9 shrink-0 px-3">
            <Link href={`/p/${company.slug}`}>View page</Link>
          </Button>
        </header>
        <div className="min-w-0 px-5 py-6">{children}</div>
      </div>
    </div>
  )
}
