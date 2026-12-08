import { ImageResponse } from "next/og"
import { prisma } from "@/lib/db"
import { formatMetricValue } from "@/lib/format"
import { METRIC_CATALOG } from "@/lib/metrics/catalog"
import { PRODUCT_NAME } from "@/lib/brand"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const alt = "Company traction"
export const size = { width: 1200, height: 630 }
export const contentType = "image/png"

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const company = await prisma.company.findUnique({
    where: { slug },
    include: { metrics: true },
  })
  const name = company?.name ?? PRODUCT_NAME
  const pitch = company?.pitch ?? "Verified traction from the source."
  const highlights = METRIC_CATALOG.flatMap((definition) => {
    const metric = company?.metrics.find((item) => item.key === definition.key)
    if (!metric?.isPublic || !metric.syncedAt) return []
    if (!["mrr", "paying_customers", "churn_rate", "revenue_30d"].includes(metric.key)) return []
    return [
      {
        label: metric.label,
        value: formatMetricValue(metric.unit, metric.value),
      },
    ]
  }).slice(0, 4)

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#14120f",
          color: "#f4efe6",
          padding: "64px 72px",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 22, letterSpacing: 3 }}>
          <span>{PRODUCT_NAME}</span>
          <span style={{ color: "#c4b8a5" }}>{highlights.length > 0 ? "VERIFIED TRACTION" : "NO PUBLIC METRICS"}</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ fontSize: 72, lineHeight: 1.05, maxWidth: 980 }}>{name}</div>
          <div style={{ fontSize: 28, color: "#c4b8a5", maxWidth: 900 }}>{pitch}</div>
        </div>
        <div style={{ display: "flex", gap: 28 }}>
          {highlights.length === 0 ? (
            <div style={{ fontSize: 26, color: "#c4b8a5" }}>Metrics appear after the founder publishes them.</div>
          ) : (
            highlights.map((metric) => (
              <div key={metric.label} style={{ display: "flex", flexDirection: "column", minWidth: 180 }}>
                <div style={{ fontSize: 18, color: "#c4b8a5" }}>{metric.label}</div>
                <div style={{ fontSize: 42 }}>{metric.value}</div>
              </div>
            ))
          )}
        </div>
      </div>
    ),
    { ...size },
  )
}
