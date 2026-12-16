import path from "path"
import { FilePath } from "./path"
import { globby, isGitIgnored } from "globby"

export function toPosixPath(fp: string): string {
  return fp.split(path.sep).join("/")
}

export async function glob(
  pattern: string,
  cwd: string,
  ignorePatterns: string[],
): Promise<FilePath[]> {
  const fps = (
    await globby(pattern, {
      cwd,
      ignore: ignorePatterns,
      gitignore: true,
    })
  ).map(toPosixPath)
  return fps as FilePath[]
}

export async function watchGitIgnore(vault: string, cwd = process.cwd()) {
  const vaultRoot = path.resolve(cwd, vault)
  const ignored = await isGitIgnored({ cwd })
  // Chokidar reports vault-relative paths, not paths relative to the matcher.
  return (file: string) => ignored(path.resolve(vaultRoot, file))
}
