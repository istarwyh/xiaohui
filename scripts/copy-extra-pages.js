import { cp, readdir, rm } from "node:fs/promises"
import { join } from "node:path"
import { pathToFileURL } from "node:url"

export async function copyExtraPages(source, output, enableBooking) {
  // Only generated files are removed, including stale content left by an enabled build.
  if (!enableBooking) await rm(join(output, "intro"), { recursive: true, force: true })
  for (const entry of await readdir(source)) {
    if (entry.startsWith(".") || (entry === "intro" && !enableBooking)) continue
    await cp(join(source, entry), join(output, entry), { recursive: true })
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await copyExtraPages("extra-pages", "public", process.env.QUARTZ_ENABLE_INTRO_BOOKING === "1")
}
