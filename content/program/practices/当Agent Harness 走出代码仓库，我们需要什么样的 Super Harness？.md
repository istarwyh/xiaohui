---
shareSlug: super-harness
created: 2026-12-13
modified: 2026-12-13
published: 2026-12-13
---

在过去的 Harness Engineering 实践中，社区经历了从单次工具调用（Function Calling）到 Agent Runtime （如 LangGraph 、AutoGen ） 、再到 Agent Harness （如 Codex、Claude Code 等执行App）的演进。我们团队继而站在 Agent Harness 的基础上，尝试 [[如何放心 100% AI 交付需求(3) -- 为 AI 打造可持续迭代的环境|为 AI 打造可持续迭代环境]] ，比如 HelixVerify 把评测、badcase 诊断和实验记录接起来，让下一轮迭代有据可循；[[Harness Engineering - C 端 AIGC 实时生成系统|《C 端 AIGC 内容生产自优化实践》]] 再把 Loop 真正应用于内容生产，当时也搞了半自动的 RSI。

传统的 Agent harness 解决了模型在本地代码仓库或隔离沙箱中的执行问题。然而，当 Agent 试图走出代码仓库，真正融入企业一线的业务生产链条时，我们很快就会遇到两个问题：
- 个人单点提效的局限：个人在本地 IDE 或对话框里用 Agent 确实提高了自己的生产效率，但跨越了多角色协作、长周期任务与线上运维之后，这些效率的单点提升很难沉淀为整个团队的业务产出。
- 孤岛效应：Agent 单次跑通了某个脚本或修复，但由于缺乏可观测和可实验的能力，前一步的尝试不能顺畅作为后一步的迭代上下文，修复是否真的作用于线上的业务效果也很难说。

这促使我们追问，当 Agent 走出代码仓库，如何使整个组织的生产流程都真正加速？

## 1. Super Harness 应运而生 

如果说 Agent Harness 关注的是“模型在某个工作区内如何运行与调用工具”，那么 Super Harness 关注的就是“Agent 如何在企业多角色、多领域、长周期的业务循环中持续迭代”。其中 Harness 设计包括领域知识提供业务语义与判断标准，也包括发现、观测、实验和评测能力连接实际业务环境；还包括持久任务与证据让前一步的产物成为后一步可利用的上下文。

![](https://xiaohui-zhangjiakou.oss-cn-zhangjiakou.aliyuncs.com/images/super-harness/illustration-01-a79d55fdaecfd655.png)

*图 1｜执行内核连接企业能力，任务与证据承接后续工作。*


在 Super Harness 视角下，系统由五层逻辑架构构成：
![业务目标、业务迭代、Agent 执行、业务能力与既有基础设施构成五层逻辑架构](https://xiaohui-zhangjiakou.oss-cn-zhangjiakou.aliyuncs.com/images/super-harness/chalkboard-02-365eaad60ecae5a2.png)

*图 2｜五层职责围绕业务目标协作，业务循环承接多轮 Agent 执行，线上 A/B 接入保留为扩展路径。*

### 双端分工原则：CLI 是Agent 的手脚，Web 是人眼仪表盘
在 Super Harness 的交互设计中，必须严格区分**机读**与**人读**的边界：
- CLI 面向Agent： 能力层导出结构化、原子化、可组合的 CLI（或MCP 服务）。Agent 参考 skill 调度 CLI，传入明确参数，读取 JSON、文本和之前积累的上下文。
- Web 面向人类：人类通过 Web 查看全局分布、Agent 运行轨迹、指标趋势与评测对比等页面。

比如在我们的 Super Harness 产品中，Codex 等 Agent Harness 依据 Skill 调用 `harness-cli`，用明确参数组合能力；人通过 Web 查看问题分布、执行轨迹和实验评测结果，如下：
![](https://xiaohui-zhangjiakou.oss-cn-zhangjiakou.aliyuncs.com/images/super-harness/four-capabilities-white-0b76ec1631e13f11.png)

*图 3｜CLI 面向 Agent，Web 面向人类，分别展示问题与需求治理、运行观测、实验执行与评测覆盖。*

## 2. 领域服务矩阵与端到端闭环

为了让 Agent 在真实企业环境中实际行动，Super Harness 需要把业务世界变成 Agent 可以读取、操作与获得反馈的环境。比如 Agent 使用 Shell、文件和上下文能力，再通过业务 CLI 访问业务 API 查询日志、创建 Issue 等。
许多垂直域的团队可能会陷入一个误区，以为 Harness 需要的是自己域的某些能力，比如通常来说是发现、观测、实验、评测“四件套”。但是，Super Harness 并不应该预设固定不变的能力清单。不同的业务域可以组装自己的领域能力积木，且随着 Super Harness 的能力越来越强的时候，应该能支持更多域的混合使用。

![常驻宿主、模型运行时、业务 CLI 与领域后端](https://xiaohui-zhangjiakou.oss-cn-zhangjiakou.aliyuncs.com/images/super-harness/chalkboard-04-4d0dfb1aaf0534cf.png)

*图 4｜常驻宿主、Agent 运行时与业务 CLI 如何连接领域后端。*

在我们的实践中，围绕业务问题治理这一典型场景，核心能力沿着严格的自驱闭环向前流动：

$$\text{可发现} \longrightarrow \text{可分析} \longrightarrow \text{可修复} \longrightarrow \text{可实验} \longrightarrow \text{可评测} \longrightarrow \text{可发现（反哺）}$$

![](https://xiaohui-zhangjiakou.oss-cn-zhangjiakou.aliyuncs.com/images/super-harness/chalkboard-05-c56ca3f60e0d921e.png)

| **领域能力**                  | **要解决的核心问题**                      | **留给 Agent 与后续步骤的“证据/产物”**        |
| ------------------------- | --------------------------------- | --------------------------------- |
| **可发现** (Discovery)       | 从监控告警、用户反馈、异常日志与活水抽样中捕获问题与机会      | 来源上下文、现场快照与样本引用                   |
| **可分析** (Analysis)        | 区分偶然失败与结构机制漏洞，定位根因与责任归属           | 机制归并报告、归因责任人、候选修复方向               |
| **可修复** (Remediation)     | 将分析得出的方案转化为确定性变更并推进落地             | 修复方案 Plan、代码/Prompt 变更、提交记录       |
| **可实验** (Experimentation) | 降低尝试成本，让本地改动无缝进入隔离沙箱运行            | 实验工作区 ID、候选版本号、沙箱运行结果             |
| **可评测** (Evaluation)      | 不止于静态回归，更能基于线上活水 Case 主动捕获新问题与增长点 | 活水判定快照、评分报告、覆盖缺口与反哺样本             |
| **可观测** (Observability)   | 贯穿整个闭环，穿透模型决策、工具调用与底层系统           | Trace/Span ID、结构化 Trajectory、耗时分布 |


### 2.1 可发现与可分析：多管齐下发现与定位问题

“可发现”不仅是从评测中找出 badcase，也不只是捕获告警，而是把评测发现、人工反馈、监控巡检等来源的问题与需求接入统一的治理流程：保留来源与证据，归并重复项，识别 Issue 与 Feature，明确责任和优先级，并跟踪处理、验证与验收状态。

发现的第一步，是把业务活动中的信号保存为可核查的线索。
- 监控与机器巡检反映时间窗内的变化；
- 人工反馈补充具体情境、预期与新需求；
- 评测使用 LLM-as-Judge 或相对固定的判据检查行为，暴露失败模式和覆盖缺口。

例如，治理面板可以展示“近一周新增 100 个 Issue、5 个 Feature；解决 200 个 Issue、交付 5 个 Feature；本期已验收完成项中，AI 端到端完成占比为 50%”。本周解决的 Issue 可以来自历史积压，因此不能用 200 / 100 直接解释为本周新增问题的解决率；要衡量新增项的解决率，应跟踪同一批次的状态变化。

AI 端到端完成占比也需预先定义：例如，以本期已验收的 Issue 和 Feature 完成项为分母，以 AI 在约定权限与验收规则下、不依赖人工实质接管而完成的项为分子；人工审批是否允许，应单独说明。Issue 与 Feature 的数量和 AI 完成占比宜分别展示，合并时明确分母、去重规则与重开处理。由此，“可发现”既回答哪里出现了问题与需求，也让人看清治理进度、积压变化及 AI 的实际交付贡献。

#### Fast Path 与 Slow Path 分流
如果把每一条用户弹窗、监控小波动或低分回答都直接启动一次 LLM 去修复，成本和噪声会迅速抹平收益。

在发现阶段引入分流机制：

- Fast Path（快路）：用规则和硬断言（如日志频度阈值、确定性错误码）快速处理常规事件。

- Slow Path（慢路）：将复杂、非结构化的证据交给 Agent 进行深度关联与下钻。

不过 Fast Path 虽能省算力，但被误过滤的异常慢路将再无机会捕获，实际设计中需对快路的拦截阈值做定期回溯。

#### 可分析下钻与根因定位
发现线索或 badcase 之后，接着需要定位根因，并指派责任人。
而多来源反馈首先需要解决“什么算同一个问题”，必须避免按简单的“产品名+模糊报错”归并工单，防止将不同的首错机制混入同一个大桶。甲的转换逻辑漏字段，与另一个请求的后端未生成结果，可能都被描述为“页面空白”，却需要不同修复。而像一次宕机造成几百条失败请求，也不应逐条建 Issue。

确认归属后，还要明确由谁推进，即“分锅”。具体实现中， 可以先分页拉取正式、未关闭的问题池，再筛选同产品的紧凑索引并落成文件。索引保留 ID、标题、描述和分类；初始提示给模型文件入口，由模型搜索候选，再读取详情和证据。因此，服务端查询范围确实覆盖这个问题池，但全部正文、日志和实验记录并未一次塞进模型请求。虽然并不一定有一个后台的语义搜索服务；但是基于  Agent Harness 的 Agentic Search 能力可以实现。

Agent 调度分析能力时，通过 CLI 执行下钻，拉取机器可读的 Manifest 证据包（评测判断、日志、trajectory等）。

与此同时，人类在 Web 界面查看整体样本分布与问题大盘，实现人机协同的视角对齐。
### 2.2 可修复与可实验：从方案生成到沙箱迭代
分析得出机制根因后，继而通过可修复与可实验能力快速推进变更验证。
可修复本身就是 Codex 这种 Agent Harness 自带的能力，适配自身应用加上一些 skill 即可。
#### 沙箱隔离实验
为了跟上 Agent 一天几十次变更的节奏，不能每次改动都走长链路的完整构建与正式发布。实验能力允许 Agent 在远端沙箱快速挂载分支代码或新 Prompt，发起隔离验证并回读运行结果。并且可以同时发起多个实验做对比验证。

![固定样本、成功判据与运行环境，比较基线和候选重新生成的结果](https://xiaohui-zhangjiakou.oss-cn-zhangjiakou.aliyuncs.com/images/super-harness/chalkboard-14-c634697176a3f495.png)

_图 6｜内容改进的离线对照固定比较条件，线上收益另行观察。_
#### 差异化的验证手段：确定性 vs 概率性
一类确定性问题，比如页面因为字段缺失，展示有无，修复后重放 case  就可以。

一类问题则是 LLM 带来的概率性问题。比如用户正在处理航班取消后的理赔材料， 后续问题推荐却是“了解保障”“申请理赔”“办理续保”。这种在修改 Prompt、Skill 或实现后，还不能纯重放 case，而必须需要对照实验，且需要明确目标 Pass@1 和 Pass@k。

![页面修复与内容改进承接有效证据，分别采用相应的成功判据](https://xiaohui-zhangjiakou.oss-cn-zhangjiakou.aliyuncs.com/images/super-harness/chalkboard-11-e1cf3218ccca185f.png)

*图 7｜两轮教学推演沿用有效证据，目标与判据的变化需要单独记录。*

### 2.3 可评测：从活水 case 到下一轮发现的反哺引擎
在 Super Harness 的架构中，可评测绝非简单的后端单步测试或端到端 CI 回归，而是连接线上真实流量与下一轮迭代的核心引擎。

#### 活水数据挖掘与机会捕获
活水数据即线上真实的用户交互数据，评测模块会对生产环境的真实 trace 、交互记录与用户反馈进行抽样和实时 Scoring。这一过程不仅检查老功能是否回归，**更重要的是从真实的活水数据中自动识别出此前测试未覆盖的死角、异常模式以及潜在的业务增长点。**

#### 多层评测断言
在具体评测执行时，按粒度分为三个层次：

- 单步评测 (Run/Span)：还原决策前瞬间的环境上下文，检查特定一步工具选择或参数拼写是否正确。

- 单轮评测 (Trace)：给定完整请求，检查本轮执行是否获取了必要证据、结论是否有依有据。

- 多轮评测 (Thread)：连续按序注入多轮交互，验证上下文承接是否会把旧假设带偏，新证据能否正确修正历史笔记。

一般情况下，**先用单轮评测覆盖核心任务，再把真实失败点沉淀为单步回归，对依赖记忆的场景补多轮评测。** 工具参数、对象身份和文件写入可用代码断言；开放式回答用明确的 Rubrics、模型评分或人工评审。评测时检查关键约束即可，不必把一条偶然成功的工具顺序固定成唯一答案。多轮测试也要逐轮检查状态，上一轮已经走偏，就应标记失败或按预设分支继续，避免机械发送下一句掩盖问题。

#### 闭环收尾：沉淀为下一轮“可发现”的输入
活水评测中发现的低分 Badcase 或新场景缺口，经过结构化打包后，会自动沉淀为新的数据集（Dataset）与评测方案（Scheme），直接反哺为下一轮“可发现”阶段的新线索。至此，整个治理飞轮实现完全闭合。

⚠️ 评测过程往往需要实际调用工具（甚至触发写操作）。样本数据的读取身份与执行写入身份必须解耦，且必须配合数据库 Fork、临时沙箱或写入重定向，**防止评测逻辑污染线上真实的业务状态**。

### 2.4 可观测：贯穿全链路的系统运行轨迹
在上述闭环中，可观测性（Observability）应该如同 X 光机穿透全链路。和传统应用系统不一样，Agent 工具调用可能全部成功，结果却依然错了--少加载某个 skill 、提示词的误导乃至模型的概率执行都可能导致问题，因此排查时务必要知道它当时读到了什么、选择了什么动作，以及哪一步开始偏离目标。我们需要整合类似[LangSmith 的观测模型](https://docs.langchain.com/langsmith/observability-concepts) （Run、Thread）以及 [OpenTelemetry（OTel） 的追踪模型](https://opentelemetry.io/docs/concepts/signals/traces/) （Span、Trace）：

| 概念与范围 | 记录什么 | 用来回答什么 |
| --- | --- | --- |
| Run | LangSmith 中的一项执行工作，如模型调用、工具调用或子流程，也可以包含子 Run | 这一步拿到什么输入，选了什么动作，得到什么结果 |
| Span | OTel 中有起止时间的工作单元，携带身份、父关联、属性和状态；上述 Run 可映射为 Span | 这一步由谁调用，持续多久，与其他步骤是什么关系 |
| Trace | 同一条调用链的一组 Span；Agent 的一轮请求通常包含模型、工具及下游服务等多个步骤 | 本轮怎样走到最终结果，首次偏离发生在哪里 |
| Thread | 应用层的一段多轮会话，将多条 Trace 按会话身份关联 | 前轮留下的上下文和状态，怎样影响后续行为 |

Run / Span 记录工作单元，Trace 串起调用关系，Thread 关联多轮会话。跨服务调用时，上游传播 Trace 与父 Span 的上下文，下游建立自己的 Span；日志关联同一组身份。
![](https://xiaohui-zhangjiakou.oss-cn-zhangjiakou.aliyuncs.com/images/super-harness/observability-generic-0a7792254b60aa0f.png)

[上下文传播](https://opentelemetry.io/docs/concepts/context-propagation/)负责接通这些关系，Agent 埋点还要补上决策所依赖的业务语义。参考 [OpenTelemetry GenAI 语义约定](https://github.com/open-telemetry/semantic-conventions-genai)，可以按三层组织埋点；标准字段以采用的规范版本为准，运行时和企业业务字段则明确标注为应用自定义：

1. 通用语义：`gen_ai.operation.name`、`gen_ai.tool.name`。

2. Agent 运行时语义（自定义示例）：`agentic.turn.number`、`agentic.tool.count`。

3. 企业业务语义（自定义示例）：`biz.scene`、`exp.group`。

当记录包含完整 Prompt、上下文和工具输出时，大文本可能占据主要体积，部分执行记录可达数 MB 甚至数十 MB。为了降低查询压力，应区分“定位记录”与“读取内容”：身份、时间、状态字段进入索引，大段正文外置存储，Agent 按需读取。例如，业务 CLI 可提供 `harness-cli trace trajectory` 这样的示例命令，取得原始日志与轨迹文件，再从 `runs.jsonl` 中选出模型和工具节点。如果耗时主要集中在工具路径，下一步应展开该节点的输入输出和下游记录，而不是仅凭总耗时归因。前端展示可以参考 DeepSeek Harness（dsh）的可观测设计，提供运行概览、节点时间轴和输入输出下钻。

![CLI 发起的同一次沙箱请求在 Web 中的运行概览和时间轴](https://xiaohui-zhangjiakou.oss-cn-zhangjiakou.aliyuncs.com/images/super-harness/observability-demo-becd230bfd0128d5.png)

*图 9｜运行概览、节点时间轴与输入输出下钻的通用演示。合成示例总耗时为 12 秒，其中工具占 9 秒、模型占 1.2 秒、其他阶段占 1.8 秒；模型输入输出合计 1,500 Token。图中数据仅用于解释观测口径和证据访问方式，不代表真实产品性能。*



## 3. 多轮异步协作：解决“断片”与上下文膨胀

在真实的协作场景里，信息的来源是异步且混杂的：用户在群里发出询问、定时任务触发了巡检、其他 Agent 通过 API 提交了新的任务。同时一般群聊消息会按群并发；私聊消息按人并发。
为了防止“多个任务串台”或“由于模型执行长任务导致前台响应卡死”，Super Harness 需要从以下几个方面组织交互与上下文：

### 3.1 消息接收、工作延续与对外发言分离

Super Harness 群聊交互可借鉴[Raft](https://raft.build/zh-cn/) 的协作方式。Raft 让人和 Agent 在频道、私信与话题中共同工作，用任务承接需要持续推进的请求。我们将这一启发落实到消息接收、工作延续与对外发言的分工中，让对话留下可以查询、引用和继续处理的记录。

对会话入口，还需要把**消息接收、工作延续和对外发言分开组织**：

* **消息接收**：钉钉适配层先给每条输入保留目标会话、来源消息 ID、时间、发送者和可信的 @ 标记，引用与附件跟随所属消息。普通群主要通过 @ 回调接收，可读的协作群还通过轮询补入其他成员的发言；这些上下文不因被读到就需要回复。
* **通知与内容分离**：如果用户在 Agent 调查执行期间进行补充，正文先进入队列，宿主尝试给当前执行 Worker 发送一条不含正文的轻量通知。模型可以自主决定停止还是继续；完整消息留给后续轮次。队列合并连续、同一会话范围的消息以减少执行轮次，而语义上是否属于同一任务模型自己结合上下文判断。
* **对外发言**：模型通过 `message_read` 和 `search` 按需补读历史，回复则显式调用 `message_send`，指定原消息携带的精确目标。普通成功轮次的最终文本不会自动贴回群里，Agent 可以先确认接手、再报告进展，也可以对无须回复的上下文保持沉默。

### 3.2 链式召回与局部性原则
当群聊上下文无限增长时，将整段历史一次性塞给模型不仅浪费 Token，更会导致严重的注意力分散。
比如甲的页面调查尚未结束，乙插入一个指标问题，丙随后补充“昨天正常”。如果整群共用一份无限增长的上下文，几个任务容易混杂；每条消息独立执行，又会把丙当成新调查。保持**工作身份与证据关联**，才能让乙得到独立回答，让丙的补充接回甲的调查。

Super Harness 利用局部性（Locality） **链式召回（Chain of Recall）**： 每轮默认只装入当前步骤高概率用到的极简材料，其余全部保留为结构化引用，按需沿着链条展开：
$$\text{当前消息} \longrightarrow \text{关联原消息} \longrightarrow \text{调查笔记 (Note)} \longrightarrow \text{治理工单 (Issue)} \longrightarrow \text{候选验证与运行证据}$$

索引承担定位，笔记保留调查进度，原始记录提供可复核的依据。


![宿主保留消息与来源，模型沿引用、任务索引和调查笔记接回已有工作](https://xiaohui-zhangjiakou.oss-cn-zhangjiakou.aliyuncs.com/images/super-harness/chalkboard-19-0a31de2ee0846e85.png)

*图 10｜宿主组织消息，模型核对工作归属；丙接回甲的调查，乙的询问独立回答。*

### 3.3 加载领域能力：按领域聚合的 Meta-Skill 路由机制
Agent 要在复杂企业环境中调用领域能力，面临着“知道有什么可用”与“如何精准调取”的矛盾。如果将所有工具与 Skill 的说明全量装载，尚未用到的知识就会迅速挤爆工作集上下文。为了解决这一问题，Super Harness 引入了按领域聚合的 Meta-Skill（元技能路由）机制，将能力发现与具体调取的过程分为三层：

![](https://oss-ata.alibaba.com/article/2026/12/858ceba7-0df3-4fc2-b22d-aeef76f8e4f7.png)

1. Meta-Skill（领域路由导航）
模型初始只加载全局的 Meta-Skill 路由。Meta-Skill 并不直接罗列庞杂的原子命令，而是按业务领域（Domain）进行二阶聚合（如 trace-investigation、issue-remediation、eval-management）。它只提供领域识别判据与下一步的入口指引，避免了“罗列所有 Skill 导致上下文膨胀”的问题。

2. Domain Skill / References（按需加载具体技能）
当 Meta-Skill 命中具体业务领域后，Agent 才按需拉取该领域完整的 reference 指引。例如，在确定进入 Issue 调查场景后，才加载 intake（排查取证方法）和 interactive-closure（写回边界与关闭规范）等细节材料，获取具体的操作 SOP 与证据要求。

3. CLI Command Tree
在领域 SOP 指导下，模型根据任务目标查询具体的 CLI 命令帮助（如 harness-cli trace issue --help），获取精准的参数结构并执行。能力说明由静态的全局提示词，变成了按需展开的动态阶梯。

通过这种分层装载设计，Super Harness 既保证了 Agent 拥有扩展至上百种企业能力的能力空间，又将当轮占用的上下文保持在极高的利用效率（Locality）上。

### 3.4 上下文开销管理：Inline / Spill 机制
工具调用的输出往往带有大段 JSON 或日志。Harness 层需设定明确的阈值（例如 16 KiB）：

- Inline（内联）：小于阈值的结构化输出，直接保留在当前上下文对话中。

- Spill（外置落盘）：超过阈值的输出，完整外置写入临时存储，当前上下文仅保留包含 status、error_summary、reference_path、preview 的轻量占位符。

这种设计既限制了单轮上下文膨胀，又确保了后续步骤如果需要详细证据，可以随时通过 CLI 重新读回原始文件。

## 4. 持续业务治理：把多轮执行转化为业务资产

当 Agent 的执行能够稳定产出证据后，接下来的工程重点就是如何把零散的执行，组织成持续推进的业务资产。

在实践中，我们将一次治理闭环拆解为三个明确抽象：

- Run：记录 Agent 进行的某一次具体调查或验证行动（物理层执行）。

- Plan：由一次或多次 Run 的结论沉淀出的修复方案（逻辑层方案）。

- Task：方案满足执行条件后派发出的落地任务（变更执行）。

下图是我们实践中的完整流程，可以先沿“发现 → 责任与方案 → 候选和验证 → 发布观察”看主线，再看日志与两类指标。用户还可以按需组合能力，直接获得报告或独立实验结果。

![三类发现入口、Issue 治理主循环及两类指标](https://xiaohui-zhangjiakou.oss-cn-zhangjiakou.aliyuncs.com/images/super-harness/chalkboard-21-9145cc6e868017a1.png)

*图 12｜三类发现入口、Issue 治理主循环，以及分别观察的治理进度与产品效果。*

## 5. 持续运行：分布式任务与异步算力解耦
提交任务的用户、执行任务的模型 Worker、以及消费结果的系统，三者的生命周期完全不同。

Super Harness 在基础设施层将三者解耦：人或 Agent 通过 CLI 提交异步任务，获取唯一的 command_id 即可离开当前终端。远端 Worker 按需认领并执行，执行回执与结果独立写回。

具体来说，人、脚本或其他 Agent 可以通过 CLI 提交带类型和参数的任务，随后按命令 ID 查询状态。提交调用结束后，远端仍可继续处理；后续程序也能读取结果。命令 ID 追踪本次远端执行，Run、Issue 等业务身份衔接持续工作，二者通过引用关联。

```bash
# 示例接口：具体命令类型和参数由实现定义
# 提交远程 Agent 执行任务
harness-cli remote-command submit \
  --instance-id '<INSTANCE_ID>' --command-type bridge.run \
  --runtime codex --message '只读查看当前有哪些实验' \
  --return-mode final
harness-cli remote-command get --command-id '<RETURNED_COMMAND_ID>'
# 响应返回异步 command_id,客户端无需原地等待
```

例如，甲提交一批评测调查，乙的电脑临时分担待处理项。乙机器上的宿主准备输入、启动 Agent，调查结果写回原 Run 与 Issue，执行回执另存于命令通道。普通远程命令指定目标实例，分析机（Investigator）可临时认领指定评测集中的 Run，由服务端选择和转派；修复机（Resolver）按角色绑定领取。这些方式同时支持我们自己电脑与专用机器共同承接工作。

![可编程提交、跨节点承接与两类结果回写](https://xiaohui-zhangjiakou.oss-cn-zhangjiakou.aliyuncs.com/images/super-harness/distributed-public-9b34224b973c5d0b.png)

*图 13｜可编程提交与跨机器承接：command_id 追踪远端执行，Run / Issue 衔接持续业务；执行回执与业务结果分别写回。图中为一种公开合成架构示例，节点角色与领取规则由具体实现定义。*


通过将前台交互协调与后台长任务计算彻底分离，交互层可以维持高并发的响应，而后台计算资源（包括本地开发机与专用 Server 节点）可以通过任务池自由扩缩容。


## 6. Super Harness 的业界坐标与未来演进

从“LLM”到“Harness”，再到“Agent Harness”，最终走向“Super Harness”，本质上是 AI 逐步与企业既有业务系统深度交融的过程。

放眼当前的技术社区与产业界，不同方向的产品正在从各个切面践行 Super Harness 的理念：

![](https://xiaohui-zhangjiakou.oss-cn-zhangjiakou.aliyuncs.com/images/super-harness/chalkboard-25-ea1264118e8813dd.png)

*图 14｜按工作对象理解四类实践，共同关注任务、证据与反馈，分类允许交叉。*

| 方向 | 代表产品 | 主要承接对象 | 闭环重点 |
| --- | --- | --- | --- |
| 团队协作与企业工作 | [Raft](https://raft.build/zh-cn/)、[Claude Tag](https://www.anthropic.com/news/introducing-claude-tag)、[Microsoft Autopilot](https://blogs.microsoft.com/blog/2026/09/25/introducing-the-new-copilot-with-home-code-and-autopilot/)、[specialist dots](https://openai.com/index/introducing-dots/)、[Glean Agents](https://www.glean.com/ai-agents) | 消息、共享上下文与持续职责 | 让人和 Agent 接续工作，保留任务、交接与协作记录 |
| 研发交付与软件工厂 | [Devin](https://docs.devin.ai/get-started/devin-intro)、[Factory](https://www.factory.ai/)、[Jira Coding Agent](https://www.atlassian.com/software/jira/dev) | 工作项、代码版本与 PR | 将实现、测试和评审组织成可交付的软件变更 |
| 生产运维与 AI SRE | [AWS DevOps Agent](https://docs.aws.amazon.com/devopsagent/latest/userguide/production-operations-autonomous-incident-response.html)、[Resolve AI](https://resolve.ai/product/incidents)、[Cleric](https://cleric.ai/)、[Traversal](https://www.traversal.com/) | 告警、事故与生产变更 | 从异常取证走向根因与处置，部分产品继续跟踪部署后的恢复 |
| 业务优化与实验 | [Amplitude Wave](https://amplitude.com/blog/wave) | 用户行为、业务机会与实验 | 决定什么值得改，并用上线后的测量决定下一轮工作 |

驾驭 Agent Harness 为业务所用的实践，核心是每一次都站在前一次的肩膀上越做越好，并且真正的 Agent Friendly。

![大模型提供理解与生成，Harness 连接外部环境，Agent Harness 组织执行循环，Super Harness 承接业务迭代；Agent 原生协作为未来设想](https://xiaohui-zhangjiakou.oss-cn-zhangjiakou.aliyuncs.com/images/super-harness/chalkboard-26-bbac2b4d2a5f74c1.png)

Super-Harness 并不追求建立一个无所不包的“超级 Agent”，而是通过定义“发现 $\rightarrow$ 分析 $\rightarrow$ 修复 $\rightarrow$ 实验 $\rightarrow$ 评测 $\rightarrow$ 发现”的自驱闭环、保持 CLI 优先的机读能力接口、建立 Inline/Spill 与活水抽样的工程纪律，把 Agent 真正编织进企业生产力的飞轮之中。

Super-Harness 诞生为数字员工的出现打下了坚实的基础。无论是基于什么 Agent Harness 数字员工，加上 Super-Harness 之后都可以很快融入到企业真实生产流程，基于可发现、可实验与可分析等能力列装上岗。可以预见，未来的企业架构中将诞生越来越多的 Agent 原生协作网络——在那里，人类开发者与数字 Agent 将通过 Super Harness，共同引导业务与生产系统的持续演进。