import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import test from "node:test"
import { glob, watchGitIgnore } from "./glob"

test("watch paths respect the same repository ignore rules as a cold build", async (t) => {
  const cwd = await mkdtemp(path.join(tmpdir(), "quartz-watch-ignore-"))
  t.after(() => rm(cwd, { recursive: true, force: true }))
  execFileSync("git", ["init", "--quiet"], { cwd })
  await writeFile(path.join(cwd, ".gitignore"), "content/slide-deck/\ncontent/**/_v_images/\n")
  const vault = path.join(cwd, "content")
  const names = ["published.md", "slide-deck/example.md", "nested/_v_images/example.svg"]
  for (const name of names) {
    const file = path.join(vault, name)
    await mkdir(path.dirname(file), { recursive: true })
    await writeFile(file, "synthetic fixture")
  }

  const clean = await glob("**/*.*", vault, [])
  assert.deepEqual(clean, ["published.md"])
  for (const directory of ["content", vault]) {
    const ignored = await watchGitIgnore(directory, cwd)
    assert.deepEqual(
      names.filter((name) => !ignored(name)),
      clean,
    )
  }
})
