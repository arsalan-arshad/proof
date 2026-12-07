import { prisma } from "@/lib/db"

export function slugify(input: string): string {
  const slug = input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
  return slug || "company"
}

export async function uniqueSlug(name: string): Promise<string> {
  const base = slugify(name)
  let slug = base
  let n = 2
  while (await prisma.company.findUnique({ where: { slug }, select: { id: true } })) {
    slug = `${base.slice(0, 40)}-${n}`
    n += 1
  }
  return slug
}
