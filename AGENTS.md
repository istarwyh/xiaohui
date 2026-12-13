# AGENTS.md

This file governs repository-wide work. More specific `AGENTS.md` files supplement it and take precedence within their directories; in particular, use `content/AGENTS.md` for writing, metadata, review, and version-control rules under `content/`.

## Project overview

This is a customized Quartz v4 static-site generator for the `xiaohui.cool` digital garden/blog. The repository combines the Quartz TypeScript/Preact build system with a human-authored Obsidian-style Markdown vault in `content/`.

- `content/` is the canonical writing vault. Follow `content/AGENTS.md` before editing notes or essays there.
- `quartz/` contains the Quartz CLI, build pipeline, plugins, components, styles, and browser-side scripts.
- `quartz.config.ts` defines site metadata, locale, theme, ignored content patterns, and active plugin lists.
- `quartz.layout.ts` wires page layouts and sidebar/header/footer components for content and list pages.
- `scripts/` contains repository-specific automation for homepage cards, frontmatter dates, and git hooks.
- `public/` is generated output. Do not edit it directly; change source content/components/scripts instead.
- `extra-pages/` contains handcrafted pages copied into `public/` by the production build.
- `docs/` is the bundled Quartz documentation and can be served as an alternate content directory.

## Agent configuration and writing skills

`AGENTS.md` is the unified instruction entrypoint; `content/AGENTS.md` adds vault-specific rules. Canonical vault agent configuration lives in `content/.agents/`; `content/.claude` is a compatibility symlink to `.agents`, not a second copy. Repository-level skills are discovered under `.agents/skills/`; the `absorb` alias points to `content/.agents/skills/absorb`.

For Chinese article tone review, read `.agents/skills/lieflat-less-ai-tone/SKILL.md` and follow its detection, semantic review, pre-edit report, user-confirmation, rewrite, and retest workflow. This skill is the single source of anti-AI-tone rules; do not recreate word blacklists or conflicting style heuristics in other instruction files. The thin review agent is `content/.agents/agents/prose-style-editor.md`.

The vendored skill is CC BY-NC 4.0 and is integrated for personal noncommercial use only. Retain its LICENSE and UPSTREAM.md; commercial use requires applicable authorization. Read UPSTREAM.md for the pinned version and local integration limitations. Do not reformat third-party source files.

## Common commands

Use npm; the repo has `package-lock.json`, `.npmrc` has `engine-strict=true`, and `package.json` requires npm `>=9.3.1` with Node `>=22.22.0`. Use the tested Node `22.23.4` pin in `.node-version` / `.nvmrc`; CI reads that same pin.

```bash
npm install
```

Installs dependencies and runs `postinstall`, which checks the native git dependency and installs local git hooks.

```bash
npx quartz build --serve
```

Local development preview for `content/` at `http://localhost:8080`. `--serve` enables watch mode and WebSocket reloads.

```bash
npm run docs
```

Serves `docs/` through Quartz with `npx quartz build --serve -d docs`.

```bash
npx quartz build
```

Builds the current content directory into `public/` without running the repository-specific homepage update step.

```bash
npm run build
```

Production build: fetches git history/tags if needed, builds Quartz, then copies `extra-pages/*` into `public/`. Editorial homepage data is derived at build time; this command no longer invokes the legacy CardFeed generator.

```bash
npm run build:cf
./build.sh
```

Cloudflare/deployment-oriented builds. `build.sh` performs a verbose install with legacy peer deps before `npm run build`.

```bash
npm run check
```

Runs `tsc --noEmit` and `npx prettier . --check`. Root Prettier ignores generated output, Obsidian internals, handcrafted extra pages, and human-authored content Markdown/HTML.

```bash
npm run format
```

Runs Prettier over the non-ignored code/config files.

```bash
npm test
```

Runs the tests currently wired into `package.json`: `quartz/util/path.test.ts` and `quartz/depgraph.test.ts`.

```bash
python3 -B scripts/check-agent-layout.py
```

Checks the canonical agent directories, real compatibility symlinks, skill entrypoints, metadata, and publication/format guards without changing files or the Git index. Run it after moving agent configuration or updating the vendored skill. Checkouts must support actual symlinks; a text file containing a link target is not a working compatibility link.

Run a single test file with `tsx` or Node's test runner:

```bash
npx tsx ./quartz/util/path.test.ts
npx tsx ./quartz/depgraph.test.ts
npx tsx ./quartz/util/fileTrie.test.ts
node --test ./scripts/update-homepage.test.js
```

Additional content maintenance commands:

```bash
npm run check:frontmatter
npm run backfill:dates
node scripts/backfill-frontmatter-dates.js --write
npm run update-homepage
FORCE_UPDATE_INDEX=1 npm run update-homepage
```

`check:frontmatter` scans all Markdown under `content/`. `backfill:dates` is dry-run by default; add `--write` to modify files. `update-homepage` regenerates homepage/card data and only overwrites `content/index.md` when it contains the auto-generated marker or `FORCE_UPDATE_INDEX=1` is set.

Avoid `npm run sync` unless the user explicitly asks for it: it runs `update-homepage` and then Quartz sync, whose CLI defaults include committing and pushing.

## Architecture

### Build and CLI flow

The Quartz CLI starts at `quartz/bootstrap-cli.mjs`, which registers `create`, `update`, `restore`, `sync`, and `build` commands. The build command is handled in `quartz/cli/handlers.js`: it bundles `quartz/build.ts` with esbuild into `.quartz-cache/transpiled-build.mjs`, then imports that bundle to run the actual site build.

`quartz/build.ts` orchestrates the static-site pipeline:

1. Build context is created from CLI args plus `quartz.config.ts`.
2. The output directory is cleaned.
3. Input files are globbed from the content directory, respecting `configuration.ignorePatterns`.
4. Markdown files are parsed by `parseMarkdown()`.
5. Parsed content is filtered by configured filter plugins.
6. Emitter plugins write HTML, indexes, assets, RSS, sitemap, and other outputs.

In watch mode, content changes use incremental parsing and emitter `partialEmit` hooks where available. Source changes under Quartz code, styles, component scripts, or package config trigger a hard rebuild.

### Plugin model

Quartz behavior is driven by three plugin arrays in `quartz.config.ts`:

- Transformers perform text transforms, remark Markdown AST transforms, rehype HTML AST transforms, and can contribute external resources.
- Filters decide whether processed content should publish.
- Emitters write output files and can expose the components they render so shared CSS/JS resources can be optimized.

The type contracts are in `quartz/plugins/types.ts`. `quartz/plugins/index.ts` collects external resources from transformers and emitters and adds live-reload JavaScript when serving locally.

### Rendering model

`quartz.layout.ts` defines shared page components and the default layouts for content pages and folder/tag list pages. Emitters such as `quartz/plugins/emitters/contentPage.tsx` merge those layouts with page bodies and call `renderPage()` from `quartz/components/renderPage.tsx`.

Components are Preact function components under `quartz/components/`. Component-specific SCSS lives in `quartz/components/styles/`, and browser-side behavior is usually in `quartz/components/scripts/*.inline.ts`, which the esbuild inline loader bundles as text. Global styles are under `quartz/styles/`.

The homepage requires `pageType: home` and a reserved `index`, `en`, or `en/index` slug. `HomePage` and `HomeHeader` use a dedicated layout without article sidebars; docs indexes remain ordinary documentation. `QUARTZ_HOME_LAYOUT=legacy` restores the retained TerminalHome layout. `scripts/update-homepage.js` still looks for a `Component.CardFeed(...)` block when syncing card data, so verify homepage assumptions when changing the layout.

### Content integration

`quartz.config.ts` currently publishes with `locale: "zh-CN"`, `baseUrl: "xiaohui.cool"`, Plausible analytics, Obsidian-flavored Markdown, GFM, KaTeX LaTeX, syntax highlighting, RSS/sitemap, and a custom `AgentIndex` emitter. Ignored content patterns include `private`, `templates`, `.obsidian`, `.agents`, `.claude`, `*.canvas`, `claude-code-*.html`, `CLAUDE.md`, and `AGENTS.md`.

Keep authoring rules in `content/AGENTS.md` rather than duplicating them here. Repository-level tooling behaves as follows:

- `scripts/fill-staged-frontmatter-dates.js` fills missing canonical `created`, `modified`, and `published` fields in staged content Markdown using today's Asia/Shanghai date. It preserves existing alias fields.
- `node scripts/backfill-frontmatter-dates.js` is dry-run by default and derives dates from git history; use `--write` only when the user explicitly asks to update files.
- Root Prettier excludes `content/**/*.md` and `content/**/*.html` so authorial formatting is preserved.

## Hooks and generated files

`scripts/install-hooks.sh` installs:

- `pre-commit`: fills missing staged content frontmatter dates, validates staged content frontmatter, runs `tsc --noEmit` when TypeScript files are staged, and runs Prettier on staged code/config files.
- `pre-push`: runs full `tsc --noEmit` and `npm test`.

Generated or derived files/directories include `public/`, `.quartz-cache/`, `tsconfig.tsbuildinfo`, and `scripts/cards-data.json`. `extra-pages/` is source for additional published HTML, not generated output.

## Visual design and AI contributions

Read `design/README.md` before changing the site UI. `quartz/design/tokens.ts` is the single source for brand values; use semantic CSS variables rather than hardcoded colors or a separate dark-mode cascade. Preserve the compact feed contract and keep design documentation outside `content/`. Run `npm run check:design` for visual-system changes and report browser checks plus any existing repository check failures separately.

## Research and reuse before custom implementation

- Before selecting an implementation, research existing open-source SDKs and solutions suited to the problem. Verify capabilities and limitations against official documentation and source code; compare maintenance activity, license compatibility, integration fit, and relevant runtime or platform constraints. Prefer a suitable existing solution over rebuilding it.
- Before choosing custom implementation, record concrete evidence explaining why the available options do not meet the requirements and define the smallest necessary custom scope. Reuse suitable parts where possible; this does not prohibit justified custom work or mandate a particular library.
- Validate the choice with a small proof of concept and tests using representative content, data, and flows from this project. Evaluate the actual user experience and failure cases, not just project names or star counts. Synthetic examples can supplement coverage, but their success does not establish that real project content works well.
