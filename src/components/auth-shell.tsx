import Link from "next/link"
import { PRODUCT_NAME } from "@/lib/brand"

export function AuthShell({
  title,
  lede,
  children,
  footer,
}: {
  title: string
  lede?: string
  children: React.ReactNode
  footer?: React.ReactNode
}) {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-16">
      <Link href="/" className="font-heading text-2xl tracking-tight">
        {PRODUCT_NAME}
      </Link>
      <h1 className="mt-8 font-heading text-4xl tracking-tight">{title}</h1>
      {lede ? <p className="mt-3 text-sm leading-6 text-muted-foreground">{lede}</p> : null}
      <div className="mt-8">{children}</div>
      {footer ? <div className="mt-6 text-sm text-muted-foreground">{footer}</div> : null}
    </main>
  )
}
