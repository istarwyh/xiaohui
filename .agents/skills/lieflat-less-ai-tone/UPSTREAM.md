---
created: 2026-12-13
modified: 2026-12-13
---

# 第三方来源与本地集成说明

## 来源、固定版本与许可

- 名称：Lieflat Less AI Tone / lieflat-less-ai-tone。
- Source URL：https://github.com/larashero3-dotcom/lieflat-less-ai-tone
- 固定 commit：`fe77df00a27cf94428632ad449a4aecdcb83db41`。
- 固定版本页面：https://github.com/larashero3-dotcom/lieflat-less-ai-tone/tree/fe77df00a27cf94428632ad449a4aecdcb83db41
- 许可证：**Creative Commons Attribution-NonCommercial 4.0 International（CC BY-NC 4.0）**。随附上游原始 [LICENSE](LICENSE)；许可全文：https://creativecommons.org/licenses/by-nc/4.0/ 。
- 原始版权声明：**Copyright (c) 2026 shiujan**。
- 本次收录已由用户确认**仅作非商业使用**。保留署名、许可证及修改说明；不暗示作者认可本地集成。非商业不是“只要不收费就可以”：商业写作、客户交付、商业产品集成等应先核实并取得作者适用的独立授权，不能据本次确认扩大许可范围。商业许可入口：https://lieflat.work/skills/less-ai-tone/#pricing 。

## 收录范围与修改

完整收录该 commit 的全部 **25 个 Git tracked 文件**，包括隐藏的 `.gitignore`、许可证、说明、研究记录、图片、参考资料、案例与脚本；不包含 `.git`，不采用 submodule，不追随远端分支。

唯一的上游文件适配是在 `SKILL.md` 开头的 YAML frontmatter 内增加：

```yaml
created: 2026-12-13
modified: 2026-12-13
```

原 `SKILL.md` 其余字节不变，其余 **24 个上游文件与固定 commit 字节一致**。没有修改上游检测器或报告脚本；本文件 `UPSTREAM.md` 为本地新增说明，不属于上游。没有额外安装依赖、修改客户端配置或将该技能注册到 Minis 全局技能目录。

已阅读 Minis `/var/minis/skills/skill-creator/SKILL.md`，本次优先保留固定上游包及既有工作流，不因本地创作风格偏好重排第三方文档。

## 安全调用约定

1. 使用 Python 3；本次调用的 `detect.py`、`report.py` 只用标准库，不需要 pip 安装。
2. 先把明确选定、已 tracked 的文章复制到 workspace，再检测副本；不要直接对整个 Obsidian vault 批量扫描。目录扫描仅按 `.md`/`.txt` 后缀递归，不读取仓库发布排除规则，可能包含私密笔记、模板或非正文文件。
3. 用 `python3 -B` 及 `PYTHONDONTWRITEBYTECODE=1` 避免报告脚本导入检测器时生成 `scripts/__pycache__`。
4. 工作目录放在 workspace；检测 JSON 用 stdout 重定向到 workspace，候选与报告始终显式使用 workspace 的绝对 `--out` 路径。`detect.py --out` **只用于 `--candidates`**，不是普通 `--json` 输出参数。
5. `report.py` 未传 `--out` 会在当前工作目录写 `去AI味报告.md` 或 `.html`；它不是只读命令，也不自动检查输出路径，调用者须保证路径边界。目录及输入文件须已存在。
6. 保持上游“先检测和建议、等待用户回复、再最小改写、复测”的顺序。脚本命中不是修改许可，不直接覆盖原稿；未经过语义判读的候选不能冒充有效命中。

## 已执行的 smoke test（2026-12-13）

输出根目录：`/var/minis/workspace/third-party-review/lieflat-vendor-smoke/`。

真实样本均从用户库中已 tracked、当时与 `HEAD` 字节相同的文章复制：

- `technical`：`content/program/bot/Claude Code Skill 不过是一个文件夹？.md`（1276 汉字）。
- `essay`：`content/aboutme/My Graduation Note Leaving Alibaba.md`（1566 汉字，含 `[[Code-or-Design-Pattern|SRP]]`）。

每篇的 `before.md` / `after.md` 是**同一原文的两个未改写副本**，用来验证无变化基线，不代表完成润色或文风质量提升。

复现本次核心命令（工作副本已经准备好）：

```bash
S=/var/minis/mounts/xiaohui.cool/.agents/skills/lieflat-less-ai-tone
W=/var/minis/workspace/third-party-review/lieflat-vendor-smoke
export PYTHONDONTWRITEBYTECODE=1
cd "$W"
python3 -B "$S/scripts/detect.py" --help
python3 -B "$S/scripts/report.py" --help
for sample in technical essay; do
  D="$W/$sample"
  python3 -B "$S/scripts/detect.py" "$D/before.md" --json > "$D/before.json"
  python3 -B "$S/scripts/detect.py" "$D/after.md" --json > "$D/after.json"
  python3 -B "$S/scripts/detect.py" "$D/before.md" --max-hits 2 > "$D/detection.txt"
  python3 -B "$S/scripts/detect.py" "$D/before.md" --candidates --out "$D/candidates.json"
  python3 -B "$S/scripts/report.py" "$D/before.md" "$D/after.md" "$D/before.json" "$D/after.json" --out "$D/report.md"
  python3 -B "$S/scripts/report.py" "$D/before.md" "$D/after.md" "$D/before.json" "$D/after.json" --format html --out "$D/report.html"
done
```

结果：以上 **14 次 CLI 调用全部退出 0，stderr 为空**；两篇普通检测、JSON、语义候选抽取及 Markdown/HTML 报告均成功。

| 样本 | 检测段数 / 小标题数 | 原始正则命中 | 候选总数 | rename / cohesion / colon / iso3 |
|---|---|---|---|---|
| 技术文章 | 24 / 5 | 14 | 41 | 16 / 18 / 7 / 0 |
| 个人随笔 | 11 / 8 | 3 | 22 | 9 / 8 / 4 / 1 |

两篇候选均未触发截断；前后指标及命中内容一致（JSON 的 `file` 字段分别为 `before.md`、`after.md`，比较时只归一化文件名）。两份 Markdown 报告的正文对照区没有插入修改标记；随笔报告保留了原始 wikilink 字符串。测试前后该第三方目录的文件哈希相同，没有生成 `__pycache__`，测试生成物均使用 workspace 路径。原始两篇文章未被改动。

原始命令、退出状态、检测/候选/报告和字节清单保存在上述 workspace 的 `commands.json`、`summary.json`、各样本子目录及 `vendor-byte-manifest.json`。workspace 数据可能包含原文，不应直接发布。

测试期间共享用户库中另有 12 个非目标文件偏离最初哈希基线，已记录于 workspace 的 `concurrent-user-changes.json`；本次实现没有向那些路径写入，未覆盖或还原这些外部变化。因此不把共享仓库整体无变化当作测试结论。

本次未执行：语义候选逐条打标、`--semantic` 报告路径、改写效果或检出准确率实验、上游两轮研究复算、Obsidian/Quartz 内实际预览、客户端自动发现验收。上游研究及其数字只作为上游声明保留，不宣称本地复现。

## Obsidian、frontmatter 与兼容性边界

- 检测器不是 Markdown AST 或 Obsidian 解析器，不专门剥离 YAML frontmatter。补充的小型解析探针已观察到：中文元数据中的“不是正文而是属性”会被计为“翻案腔”，元数据块会增加段数。真实检测时保留这一限制；若另做正文投影，只在 workspace 操作并保存原文行号映射，不能把投影行号冒充原文行号。
- 代码排除不统一：围栏识别仅匹配行首三个反引号；部分正则扫描跳过该围栏内容，但汉字总数和标点密度仍统计全文。探针中的代码围栏内破折号进入了密度统计。不要声称所有代码、引用、表格或元数据均被完全排除。
- wikilink 只当文本处理，不解析目标、别名、嵌入、块引用或附件。语义候选清洗中的噪声正则包含 `|` 和 Markdown 链接标记，可能跳过带别名 wikilink 的整段，导致漏候选；报告保留一个 wikilink 字符串不等于已验证其链接解析或完整渲染。
- Markdown 报告包含说明、指标表及 `<del>/<ins>`；报告文件开头不是原稿 frontmatter，差异算法按空行重组段落，不保证原始空白或 YAML 可直接作为新笔记属性使用。HTML 报告的对照区也不是 Obsidian 富文本渲染。不要把整份报告覆盖原文或未经人工核对回写 vault。
- 这些结果只用于辅助文风审阅，不是 **AI 来源鉴定**、模型归属判定或单篇统计显著性证明；不声称 Obsidian、Quartz 或所有 Markdown 扩展全量兼容。

## 更新方式：必须再次人工固定 commit

不得自动 `git pull`、跟随 `main`/tag、运行跟随最新版的安装器或把本目录变为可自动更新的 Git checkout。更新时：

1. 在 workspace 单独获取上游，选择并记录完整 40 位 commit SHA。
2. 重新审查 `LICENSE`、`SKILL.md`、脚本写入行为、依赖和许可适用范围；若用途变化，重新确认授权。
3. 比较旧固定 commit 与新固定 commit，明确用户批准的更新范围。
4. 从选定 commit 的 Git tracked 清单完整导出，不复制 `.git`；保留本地元数据适配并更新本说明的版本与修改记录。
5. 再用真实文章副本执行检测/报告 smoke test，核对字节差异、输出路径和必要的人工预览。未经执行的实验不写成已通过。

本地日期用于记录本次收录/适配，不改写上游版权、研究结论或发布日期。
