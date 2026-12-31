import { createRequire } from "node:module"
import { readFileSync, promises as fs } from "node:fs"
import { dirname, join } from "node:path"
import { FilePath, joinSegments } from "../util/path"
import { StaticResources } from "../util/resources"

function katexPackage() {
  // Resolve from the transformer that renders math, not an unrelated top-level
  // installation. Keep the stylesheet, fonts and copy helper on the exact same version.
  const require = createRequire(import.meta.url)
  const renderRequire = createRequire(require.resolve("rehype-katex"))
  const manifest = renderRequire.resolve("katex/package.json")
  const { version } = JSON.parse(readFileSync(manifest, "utf8")) as { version: string }
  return { root: dirname(manifest), prefix: `static/katex/${version}` }
}

export function katexResources(): Partial<StaticResources> {
  const { prefix } = katexPackage()
  return {
    // Rebase this relative stylesheet on SPA navigation. Keeping the old
    // relative href would point poster resource reads at the new page's depth.
    css: [{ content: `${prefix}/katex.min.css`, relativeToRoot: true, spaPreserve: false }],
    js: [
      {
        src: `${prefix}/contrib/copy-tex.min.js`,
        relativeToRoot: true,
        loadTime: "afterDOMReady",
        contentType: "external",
      },
    ],
  }
}

export async function* copyKatexAssets(output: string, resources: StaticResources) {
  const { root, prefix } = katexPackage()
  if (!resources.css.some((r) => r.relativeToRoot && r.content === `${prefix}/katex.min.css`)) {
    return
  }

  const files = ["katex.min.css", "contrib/copy-tex.min.js"]
  for (const entry of await fs.readdir(join(root, "dist/fonts"), { withFileTypes: true })) {
    if (entry.isFile() && /\.(?:woff2?|ttf)$/.test(entry.name)) files.push(`fonts/${entry.name}`)
  }
  for (const file of [...files, "LICENSE"]) {
    const from = file === "LICENSE" ? join(root, file) : join(root, "dist", file)
    const dest = joinSegments(output, prefix, file) as FilePath
    await fs.mkdir(dirname(dest), { recursive: true })
    await fs.copyFile(from, dest)
    yield dest
  }
}
