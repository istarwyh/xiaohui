#!/usr/bin/env node
import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { findBodyTitleLines, isArticleMarkdown } from "./lib/article-title.js"

function git(args) {
  return execFileSync("git", args, { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 })
}

function check(args) {
  const staged = args.length === 0
  const diffArgs = ["diff", "--name-only", "-z", "--diff-filter=ACMR"]
  let files
  if (staged) {
    files = git([...diffArgs, "--cached", "--", "content/"]).split("\0")
  } else if (args[0] === "--base") {
    if (args.length !== 2 || !/^[a-f0-9]{40}$/i.test(args[1])) {
      throw new Error("--base requires a full commit SHA")
    }
    files = git([...diffArgs, args[1], "HEAD", "--", "content/"]).split("\0")
  } else {
    files = args
    if (files.some((file) => !isArticleMarkdown(file))) {
      throw new Error(
        "Pass article paths starting with content/, or run without paths for staged files",
      )
    }
  }

  let failures = 0
  for (const file of files.filter(isArticleMarkdown)) {
    const source = staged
      ? git(["show", `:${file}`])
      : args[0] === "--base"
        ? git(["show", `HEAD:${file}`])
        : readFileSync(file, "utf8")
    for (const line of findBodyTitleLines(source)) {
      console.error(
        `${file}:${line}: Quartz already renders the page H1. Put the article title in YAML title: and use ## or lower for body sections.`,
      )
      failures++
    }
  }
  return failures === 0 ? 0 : 1
}

try {
  process.exitCode = check(process.argv.slice(2))
} catch (error) {
  console.error(`Article title check could not run: ${error.message}`)
  process.exitCode = 1
}
