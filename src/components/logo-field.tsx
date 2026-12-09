"use client"

import { useState } from "react"

export function LogoField({ defaultUrl }: { defaultUrl?: string | null }) {
  const [url, setUrl] = useState(defaultUrl ?? "")
  const [error, setError] = useState("")

  function onFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    if (file.size > 250_000) {
      setError("Use an image under 250 KB.")
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      setError("")
      setUrl(String(reader.result ?? ""))
    }
    reader.readAsDataURL(file)
  }

  return (
    <div className="min-w-0 max-w-full space-y-2">
      <input type="hidden" name="logoUrl" value={url} />
      <div className="flex min-w-0 items-start gap-3">
        {url ? (
          // User-supplied logos are data URLs or remote https images. next/image cannot accept both.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="" className="size-12 shrink-0 rounded-lg bg-secondary object-cover" />
        ) : (
          <div className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-secondary text-xs text-muted-foreground">
            Logo
          </div>
        )}
        <label className="min-w-0 flex-1 text-sm">
          <span className="font-medium">Logo</span>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
            onChange={onFile}
            className="mt-1 block w-full max-w-full text-xs text-muted-foreground file:mr-2 file:rounded-md file:border file:border-border file:bg-card file:px-2 file:py-1 file:text-xs file:text-foreground"
          />
        </label>
      </div>
      <input
        value={url.startsWith("data:") ? "" : url}
        onChange={(event) => {
          setError("")
          setUrl(event.target.value)
        }}
        placeholder="or paste an https image URL"
        className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
      />
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </div>
  )
}
