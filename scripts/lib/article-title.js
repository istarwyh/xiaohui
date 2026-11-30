import remarkParse from "remark-parse"
import remarkFrontmatter from "remark-frontmatter"
import { unified } from "unified"
import { visit } from "unist-util-visit"

const parser = unified().use(remarkParse).use(remarkFrontmatter, ["yaml", "toml"])

export function isArticleMarkdown(file) {
  if (!file.startsWith("content/") || !file.endsWith(".md")) return false
  const segments = file.split("/").slice(1)
  return (
    !["AGENTS.md", "CLAUDE.md", "index.md", "en.md"].includes(segments.at(-1)) &&
    segments[0] !== "slide-deck" &&
    !segments.some((segment) => ["private", "templates", ".obsidian"].includes(segment))
  )
}

export function findBodyTitleLines(source) {
  const lines = []
  visit(parser.parse(source), "heading", (node) => {
    if (node.depth === 1) lines.push(node.position.start.line)
  })
  return lines
}
