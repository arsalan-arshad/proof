/** Harbor is the public sample and must never be deleted through account cleanup. */
export const HARBOR_SLUG = "harbor"
export const HARBOR_OWNER_EMAIL = "maya@harbor.test"

export function isProtectedHarborAccount(input: {
  email: string
  companies: { slug: string }[]
}): boolean {
  if (input.email.trim().toLowerCase() === HARBOR_OWNER_EMAIL) return true
  return input.companies.some((company) => company.slug === HARBOR_SLUG)
}
