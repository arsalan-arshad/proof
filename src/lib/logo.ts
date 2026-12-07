export function sanitizeLogoUrl(value: string | null | undefined): string | null {
  if (!value) return null
  const trimmed = value.trim()
  if (!trimmed) return null
  if (/^https:\/\/\S{3,2000}$/i.test(trimmed)) return trimmed
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(trimmed)) {
    return trimmed.length > 400_000 ? null : trimmed
  }
  if (/^data:image\/svg\+xml,/i.test(trimmed)) {
    if (trimmed.length > 100_000) return null
    try {
      const decoded = decodeURIComponent(trimmed.slice("data:image/svg+xml,".length))
      if (/<script/i.test(decoded)) return null
    } catch {
      return null
    }
    return trimmed
  }
  return null
}
