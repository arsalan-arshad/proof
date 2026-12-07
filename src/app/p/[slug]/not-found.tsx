import Link from "next/link"
import { PRODUCT_NAME } from "@/lib/brand"

export default function ProofNotFound() {
  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-6">
      <p className="font-heading text-2xl">{PRODUCT_NAME}</p>
      <h1 className="mt-4 font-heading text-4xl">This page doesn&apos;t exist.</h1>
      <p className="mt-3 text-sm text-muted-foreground">Check the link with the founder.</p>
      <Link href="/" className="mt-6 text-sm underline">
        Back home
      </Link>
    </main>
  )
}
