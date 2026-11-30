import assert from "node:assert/strict"
import { test } from "node:test"
import { findBodyTitleLines, isArticleMarkdown } from "./article-title.js"

test("flags both the Quartz filename fallback case and explicit duplicate titles", () => {
  assert.deepEqual(findBodyTitleLines("---\ncreated: 2026-06-17\n---\n\n# 文章全名\n"), [5])
  assert.deepEqual(findBodyTitleLines("---\ntitle: 某篇文章\n---\n\n# 某篇文章\n"), [5])
})

test("flags alternate Markdown H1 syntax, including quoted headings", () => {
  assert.deepEqual(findBodyTitleLines("段落\n\n标题\n====\n\n> # 引文里的一级标题\n"), [3, 6])
})

test("allows normal sections, YAML comments and literal heading examples", () => {
  const source =
    "---\ntitle: '文章：完整标题'\n# YAML comment\n---\n\n" +
    "## 正文\n\n段落标题\n----\n\n```md\n# 示例\n```\n\n    # 字面量\n"
  assert.deepEqual(findBodyTitleLines(source), [])
})

test("limits the rule to article Markdown", () => {
  assert.equal(isArticleMarkdown("content/society/judge/拒绝身份本质主义.md"), true)
  assert.equal(isArticleMarkdown("content/aboutme/文章.md"), true)
  for (const file of [
    "content/AGENTS.md",
    "content/society/CLAUDE.md",
    "content/index.md",
    "content/en.md",
    "content/en/index.md",
    "content/slide-deck/example.md",
    "content/templates/example.md",
    "content/private/example.md",
    "docs/example.md",
  ]) {
    assert.equal(isArticleMarkdown(file), false, file)
  }
})
