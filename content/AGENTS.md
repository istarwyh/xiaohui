---
published: 2026-06-30
created: 2026-05-08
modified: 2026-12-20
---

# AGENTS.md

This file governs work under `content/`. It supplements the repository-root `AGENTS.md`; when the two differ for a file in this directory, this file takes precedence. Root-level build, deployment, and code rules still apply when a task crosses outside `content/`.

## What This Is

A personal knowledge base and blog managed with Obsidian, published to [xiaohui.cool](https://xiaohui.cool) via [Quartz](https://github.com/jackyzha0/quartz). This `content/` directory is the canonical Obsidian vault — edit directly here, no external sync needed. Content-only changes normally need no application tests or build; use the root instructions when validating publication behavior.

## Repository Structure

- `program/` — Software engineering notes (architecture, databases, LLM, networking, OS, full-stream dev, etc.)
- `learning/` — Reading notes, prompts, wisdom, self-management
- `java/` — Java-specific technical notes
- `the road to algorithm/` — Algorithm problem solving
- `society/` — Social observations and commentary
- `story/` — Narrative essays
- `life/` — Personal life reflections
- `aboutme/` — Personal profile and resume
- `show/` — Presentation templates, interview docs, public articles
- `whiteboard/` — Scratch notes and working drafts
- `store/` — Reference material

## Conventions

- **File format**: Markdown with YAML frontmatter (used by Quartz for metadata like `title`, `aliases`)
- **Article titles**: Put the complete title in YAML `title:` (quote values containing YAML punctuation such as `: `). Quartz already renders this as the page's H1 and uses the filename if `title` is missing. Do not repeat the title as a body `# Heading` or Setext H1 (`===`); start sections at `##`. Keep an existing filename unchanged to preserve its URL. Before submitting, run `npm run check:article-titles -- 'content/path/to/article.md'`. Local pre-commit and PR CI also check staged or changed articles; they do not scan untouched legacy notes.
- **Dates**: Require a created field (`created` or `date`) and a modified field (`modified`, `lastmod`, `updated`, or `last-modified`) using ISO-style dates. A published field (`published`, `publishDate`, or `date`) is optional but preferred.
- **Share links**: Every new public article should set a stable root-level `shareSlug` in its frontmatter. Use lowercase English words joined by single hyphens, keep the value unchanged after publication, and check that it does not conflict with an existing page or share link. This is the link used by the share panel, QR codes, and copied URLs. Drafts, private notes, and articles that should retain only their canonical URL may omit it.
- **Internal links**: Use Obsidian `[[wikilink]]` syntax for cross-references
- **Images**: Host published images on Alibaba Cloud OSS (`xiaohui-zhangjiakou.oss-cn-zhangjiakou.aliyuncs.com`)
- **Formatting**: Preserve authorial Markdown formatting. Root Prettier excludes `content/**/*.md` and `content/**/*.html`; do not run it over prose unless explicitly requested. For code or structured snippets, follow the surrounding style.
- **Language**: Primarily Chinese with English technical terms; wrap English technical terms in backticks
- **Skill metadata**: Repository-local skill Markdown must retain `created` and `modified` frontmatter. When updating a skill or one of its rule files, preserve `created` and set `modified` to the current date. This repository convention takes precedence over generic skill validators that reject those fields.

## Review and Version Control

- Do not stage, commit, or push unless the user explicitly asks. When asked, include only task-related files and generate the commit message from the actual changes.
- Before finalizing, check mixed Chinese/English punctuation, typos, grammar, and unwrapped English technical terms.
- When the task is a review, provide at least 3 constructive suggestions.

## Writing Style

- Preserve the author's voice, perspective, and stance without imposing stock imagery, first-person narration, or a fixed paragraph rhythm.
- Uses Obsidian double-links (`[[...]]`) to connect related concepts
- Technical content: AI, TDD, functional programming
- Humanistic content: literature, history, social observation
- For technical essays, prefer business-practice writing over concept-explanation writing: start from a real use case, implementation constraint, or production judgment before naming the abstraction.
- For technical absorption, follow `.agents/skills/absorb/rules/technical-lineage.md` for mechanism mapping, source attribution, and evidence boundaries; keep the detailed rules there.

## Article tone review

- The single source for Chinese anti-AI-tone editing is the repository-root `.agents/skills/lieflat-less-ai-tone/SKILL.md` (from this vault's `content/` cwd, use `../.agents/skills/lieflat-less-ai-tone/SKILL.md`). Read the skill and its referenced detection/semantic criteria before reviewing or changing tone. Do not maintain a second set of anti-AI word lists, mandatory deletions, or sentence/paragraph-shape rules here or in `absorb`.
- After drafting or substantially editing article-level Chinese prose, run the skill's detection and semantic review through `.agents/agents/prose-style-editor.md` (path relative to `content/`). If the runtime cannot load named agents, read that file as the prompt for a separate review pass.
- Follow the upstream workflow, including a concrete pre-edit report and an explicit user reply before tone rewrites. The request to draft an article is not a silent waiver of that confirmation step. Review-only requests stop before rewriting; after approved changes, retest and deliver the comparison separately from the clean article.
- Keep facts, figures, quotations, attributions, causal relations, and meaningful uncertainty intact. Do not invent experiences, scenes, data, or evidence to make a passage sound human. Preserve the author's stance; distinguish observation, interpretation, and hypothesis.
- Preserve frontmatter, article titles/URLs, `[[wikilinks]]`, embeds, callouts, code, math, tables, and source links. Detection is a source of candidates, not an instruction to edit protected syntax or an AI-authorship verdict. Read the vendored `UPSTREAM.md` for script limitations.
- Canonical vault configuration lives in `.agents/`; `.claude` is only a compatibility symlink. The third-party skill is licensed CC BY-NC 4.0 and is integrated here for personal noncommercial use.
