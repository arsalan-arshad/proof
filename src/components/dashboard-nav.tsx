"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "cn"

const links = [
  { href: "/dashboard", label: "Overview" },
  { href: "/dashboard/metrics", label: "Metrics" },
  { href: "/dashboard/connections", label: "Connections" },
  { href: "/dashboard/inbox", label: "Inbox" },
  { href: "/dashboard/viewers", label: "Viewers" },
]

export function DashboardNav({ pending }: { pending: number }) {
  const pathname = usePathname()

  return (
    <nav className="flex max-w-full flex-wrap gap-1 px-3 pb-3 md:flex-col md:flex-nowrap md:px-3 md:pb-0">
      {links.map((link) => {
        const active = pathname === link.href
        return (
          <Link
            key={link.href}
            href={link.href}
            className={cn(
              "flex items-center justify-between rounded-lg px-2.5 py-2 text-sm whitespace-nowrap sm:px-3",
              active ? "bg-secondary text-foreground" : "text-muted-foreground hover:bg-secondary/70 hover:text-foreground",
            )}
          >
            <span>{link.label}</span>
            {link.href === "/dashboard/inbox" && pending > 0 ? (
              <span className="ml-3 rounded-full bg-[#9a3412] px-1.5 text-xs text-[#fff7ed]">{pending}</span>
            ) : null}
          </Link>
        )
      })}
    </nav>
  )
}
