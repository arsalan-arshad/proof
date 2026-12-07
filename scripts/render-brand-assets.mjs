import { access, mkdir, readFile, writeFile } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { Resvg } from "@resvg/resvg-js"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")

const outputs = [
  { svg: "assets/brand/og.svg", png: "assets/social/og.png", width: 1200 },
  { svg: "assets/brand/og.svg", png: "public/og.png", width: 1200 },
  { svg: "assets/brand/linkedin.svg", png: "assets/social/linkedin.png", width: 1200 },
  { svg: "assets/brand/mark.svg", png: "assets/icons/icon-512.png", width: 512 },
  { svg: "assets/brand/mark.svg", png: "assets/icons/icon-192.png", width: 192 },
  { svg: "assets/brand/mark.svg", png: "public/icon-512.png", width: 512 },
  { svg: "assets/brand/mark.svg", png: "public/icon-192.png", width: 192 },
  { svg: "assets/brand/mark.svg", png: "src/app/icon.png", width: 512 },
  { svg: "assets/brand/mark.svg", png: "src/app/apple-icon.png", width: 180 },
  { svg: "assets/brand/mark.svg", png: "public/apple-icon.png", width: 180 },
]

const icoSizes = [16, 32, 48]

async function render(svgPath, width) {
  const svg = await readFile(path.join(root, svgPath))
  const resvg = new Resvg(svg, {
    fitTo: { mode: "width", value: width },
    font: {
      fontDirs: ["/usr/share/fonts"],
      loadSystemFonts: true,
      defaultFontFamily: "Liberation Sans",
    },
  })
  return resvg.render().asPng()
}

function pngToIco(images) {
  const count = images.length
  const header = Buffer.alloc(6)
  header.writeUInt16LE(0, 0)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(count, 4)
  const entries = Buffer.alloc(16 * count)
  let offset = 6 + 16 * count
  for (let i = 0; i < count; i += 1) {
    const image = images[i]
    const at = i * 16
    entries[at] = image.size >= 256 ? 0 : image.size
    entries[at + 1] = image.size >= 256 ? 0 : image.size
    entries.writeUInt16LE(1, at + 4)
    entries.writeUInt16LE(32, at + 6)
    entries.writeUInt32LE(image.png.length, at + 8)
    entries.writeUInt32LE(offset, at + 12)
    offset += image.png.length
  }
  return Buffer.concat([header, entries, ...images.map((image) => image.png)])
}

await mkdir(path.join(root, "assets/social"), { recursive: true })
await mkdir(path.join(root, "assets/icons"), { recursive: true })
await mkdir(path.join(root, "public"), { recursive: true })

for (const output of outputs) {
  const png = await render(output.svg, output.width)
  const destination = path.join(root, output.png)
  await mkdir(path.dirname(destination), { recursive: true })
  await writeFile(destination, png)
  console.log(output.png, png.length)
}

const icoImages = []
for (const size of icoSizes) {
  icoImages.push({ size, png: await render("assets/brand/mark.svg", size) })
}
const ico = pngToIco(icoImages)
for (const relative of ["src/app/favicon.ico", "public/favicon.ico"]) {
  await writeFile(path.join(root, relative), ico)
  console.log(relative, ico.length)
}

await access(path.join(root, "public/og.png"))
