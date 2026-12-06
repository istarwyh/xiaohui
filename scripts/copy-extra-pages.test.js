import assert from "node:assert/strict"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { copyExtraPages } from "./copy-extra-pages.js"

test("booking assets are opt-in and removed from a reused default output", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "quartz-extra-pages-"))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const source = join(dir, "extra-pages")
  const output = join(dir, "public")
  await mkdir(join(source, "intro"), { recursive: true })
  for (const file of ["index.html", "booking.js", "booking.css"]) {
    await writeFile(join(source, "intro", file), file)
  }
  await writeFile(join(source, "unrelated.html"), "unrelated")
  await writeFile(join(source, ".excluded"), "dotfile not copied")
  await mkdir(output)
  const intro = join(output, "intro")
  await copyExtraPages(source, output, false)
  await assert.rejects(readFile(join(intro, "index.html")), { code: "ENOENT" })
  assert.equal(await readFile(join(output, "unrelated.html"), "utf8"), "unrelated")
  await assert.rejects(readFile(join(output, ".excluded")), { code: "ENOENT" })
  await copyExtraPages(source, output, true)
  for (const file of ["index.html", "booking.js", "booking.css"]) {
    assert.equal(await readFile(join(intro, file), "utf8"), file)
  }
  await copyExtraPages(source, output, false)
  await assert.rejects(readFile(join(intro, "booking.js")), { code: "ENOENT" })
  assert.equal(await readFile(join(output, "unrelated.html"), "utf8"), "unrelated")
})
