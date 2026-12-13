#!/usr/bin/env python3
"""Check canonical agent paths and skill integration without rewriting or staging files.

Run from any cwd: python3 scripts/check-agent-layout.py
"""
from pathlib import Path
import json
import re
import subprocess
import unittest

ROOT = Path(__file__).resolve().parents[1]
VAULT = ROOT / 'content'
SKILL = ROOT / '.agents/skills/lieflat-less-ai-tone'
PIN = 'fe77df00a27cf94428632ad449a4aecdcb83db41'


class AgentLayoutTests(unittest.TestCase):
    def test_vault_compatibility_link(self):
        link = VAULT / '.claude'
        self.assertTrue(link.is_symlink(), 'content/.claude must be an actual symlink, not a text placeholder')
        self.assertEqual(link.readlink().as_posix(), '.agents')
        self.assertFalse((VAULT / '.agents').is_symlink())
        self.assertEqual(link.resolve(), (VAULT / '.agents').resolve())
        for name in ('settings.json', 'claudian-settings.json'):
            self.assertEqual((link / name).read_bytes(), (VAULT / '.agents' / name).read_bytes())
            json.loads((link / name).read_text())

    def test_existing_skills_resolve(self):
        for name in ('absorb', 'article-image-oss', 'curate-quotes'):
            with self.subTest(name=name):
                path = ROOT / '.agents/skills' / name
                self.assertTrue(path.is_symlink(), f'{path} is not a usable skill alias')
                self.assertTrue((path / 'SKILL.md').is_file())
        self.assertEqual((ROOT / '.agents/skills/absorb').resolve(), (VAULT / '.agents/skills/absorb').resolve())

    def test_unified_entrypoints(self):
        for path in (ROOT / 'AGENTS.md', VAULT / 'AGENTS.md'):
            text = path.read_text()
            self.assertIn('# AGENTS.md', text)
            self.assertNotIn('`content/CLAUDE.md`', text)
            self.assertNotIn('repository-root `CLAUDE.md`', text)
            self.assertIn('.agents/skills/lieflat-less-ai-tone/SKILL.md', text)
        self.assertFalse((ROOT / 'CLAUDE.md').exists())
        self.assertFalse((VAULT / 'CLAUDE.md').exists())
        content = (VAULT / 'AGENTS.md').read_text()
        self.assertNotIn('## Expression Rules', content)
        self.assertNotIn('### Write boldly and accept epistemic risk', content)

    def test_skill_snapshot_and_notice(self):
        for rel in ('SKILL.md', 'DETECT.md', 'LICENSE', 'UPSTREAM.md', 'references/semantic-criteria.md', 'scripts/detect.py', 'scripts/report.py'):
            self.assertTrue((SKILL / rel).is_file(), rel)
        self.assertFalse((SKILL / '.git').exists())
        notice = (SKILL / 'UPSTREAM.md').read_text()
        self.assertIn(PIN, notice)
        self.assertIn('https://github.com/larashero3-dotcom/lieflat-less-ai-tone', notice)
        self.assertIn('CC BY-NC 4.0', notice)
        self.assertIn('shiujan', notice)
        metadata = (SKILL / 'SKILL.md').read_text().split('---', 2)[1]
        self.assertRegex(metadata, r'(?m)^name: .+')
        self.assertRegex(metadata, r'(?m)^created: \d{4}-\d{2}-\d{2}$')
        self.assertRegex(metadata, r'(?m)^modified: \d{4}-\d{2}-\d{2}$')

    def test_upstream_hidden_file_is_trackable(self):
        path = '.agents/skills/lieflat-less-ai-tone/.gitignore'
        self.assertTrue((ROOT / path).is_file())
        result = subprocess.run(['git', 'check-ignore', '--no-index', '-q', path], cwd=ROOT)
        self.assertEqual(result.returncode, 1, 'The upstream .gitignore must not be silently omitted from the snapshot')

    def test_local_skill_metadata(self):
        # Unmodified upstream reference documents remain verbatim; local skills keep dates.
        for path in (VAULT / '.agents').rglob('*.md'):
            with self.subTest(path=path):
                text = path.read_text()
                self.assertTrue(text.startswith('---\n'))
                metadata = text.split('---', 2)[1]
                self.assertRegex(metadata, r'(?m)^created: \d{4}-\d{2}-\d{2}$')
                self.assertRegex(metadata, r'(?m)^modified: \d{4}-\d{2}-\d{2}$')

    def test_review_runner_delegates_without_old_blacklists(self):
        text = (VAULT / '.agents/agents/prose-style-editor.md').read_text()
        self.assertIn('.agents/skills/lieflat-less-ai-tone/SKILL.md', text)
        self.assertIn('user reply', text)
        self.assertIn('Do not change the article before', text)
        self.assertIn('Bash', text.split('---', 2)[1])
        for old in ('## Main Checks', 'Remove smoothness glue.', 'Prefer direct deletion over ornamental rewriting.'):
            self.assertNotIn(old, text)
        absorb = (VAULT / '.agents/skills/absorb/SKILL.md').read_text()
        writing = (VAULT / '.agents/skills/absorb/rules/writing-rules.md').read_text()
        for text in (absorb, writing):
            self.assertIn('.agents/skills/lieflat-less-ai-tone/SKILL.md', text)
        self.assertNotIn('## 删除是在完成判断', writing)
        self.assertNotIn('## 留白不是缺少内容', writing)

    def test_publication_and_format_guards(self):
        config = (ROOT / 'quartz.config.ts').read_text()
        patterns = re.search(r'ignorePatterns:\s*\[([\s\S]*?)\]', config).group(1)
        for name in ('.agents', '.claude', 'AGENTS.md'):
            self.assertIn(json.dumps(name), patterns)
        self.assertIn('.agents/skills/lieflat-less-ai-tone/', (ROOT / '.prettierignore').read_text())


if __name__ == '__main__':
    unittest.main(verbosity=2)
