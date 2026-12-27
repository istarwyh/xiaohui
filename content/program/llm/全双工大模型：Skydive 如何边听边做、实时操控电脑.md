---
title: 全双工大模型：Skydive 如何边听边做、实时操控电脑
shareSlug: full-duplex-model-skydive
created: 2026-12-20
modified: 2026-12-27T19:07:29+08:00
published: 2026-12-27
description: 以 Skydive 为切口拆解全双工大模型：哪些是 OpenAI 公开的事实，哪些是通用实时系统的做法，哪些仍是未公开的推测。
tags:
  - 全双工模型
  - Skydive
  - OpenAI
  - 语音交互
  - AI Agent
  - 多模态
aliases:
  - 全双工模型
  - Skydive 全双工
---

对着电脑说一句「把上周的截图按项目整理进新文件夹」，话还没说完，屏幕上的光标已经动起来，按你说的往下做。你在旁边看着，随时插一句「等等，按周分组」，它就在当前这一步停下，换个方向接着来。这是 Skydive 上手后的第一感受：它不再是你问一句、它答一句，而是你和它同时在场，边听边做。

![全双工交互：同时听取与执行](https://xiaohui-zhangjiakou.oss-cn-zhangjiakou.aliyuncs.com/image/20261227-full-duplex-skydive-01-full-duplex-loop.png)

![Skydive 实时操作演示：边说边做、可中途打断](https://xiaohui-zhangjiakou.oss-cn-zhangjiakou.aliyuncs.com/image/20261220-full-duplex-skydive-skydive-operation.gif)

OpenAI 在 2026 年 12 月发布 Skydive，官方把它描述成「a new interface for your computer」——一个把语言变成电脑操作的新界面，跑在 ChatGPT 桌面端，底层是 GPT-6-Terra。它能看屏幕、点鼠标、敲键盘、滚动导航，还能在屏幕上叠加文字、画图、标注。它最让人意外的地方，不在「能操作电脑」本身（这件事之前的 Computer Use 已经能做），而在操作的速度和手感：官方报告，在「看到新画面并据此点击」的响应速度上，Default 档比旧方案快 17 倍、Fastest 档快 26 倍；在 OSWorld 2.1 基准上，单任务从约 11 分钟降到约 2 分钟（快 5 倍以上），而准确率与同一模型（GPT-6.1 Terra）的旧方案相近。[^skydive]

技术圈把这种「边听边做、随时打断」的手感用一个词概括：全双工（`full-duplex`）。

## OpenAI 公开了什么，没公开什么
OpenAI 分享了一部分技术细节：

- 持续发送整个桌面的实时视频流，而不是旧方案那样「请求截图 → 分析 → 再请求截图」；
- 语音直接作为一串音频 `token` 进入模型；
- 用户说话时它就可以开始动手，也支持中途打断、改变方向；
- 能做点击、输入、滚动、导航，也能把文字、绘图、标注叠加在屏幕上；
- 对敏感动作有实时安全检查，可以阻止或暂停；
- 官方称这来自 GPT-6 系列在 computer use 速度、准确率、对齐上的进展，并重建了推理栈和连接电脑的软件。

不过还有大量没讲的：

- 模型内部结构、训练数据、损失函数，以及是否原生输出音频 `token`；
- 具体帧率、音频帧大小、时间戳协议、动作命令 `schema`；
- 音视频如何对齐、如何做跨模态融合；
- 架构上怎么做的，是否采用 Thinker 输出文本、Talker 发声的结构。

## 从截屏循环到持续视频流

旧 Computer Use 的骨架是一个循环：请求截图 → 模型看图 → 输出一个点击 → 执行 → 再截图看结果。每一步都要等上一步完成，往返延迟累起来，就成了「AI 操作电脑慢」的直观来源。

Skydive 拆掉了这个循环。过去的实现需要不断请求截图，Skydive 改为持续发送整个桌面的实时视频流，让模型在动作执行的同时也一直看得到屏幕；语音则直接作为连续的音频 `token` 流进模型。[^skydive] 官方还点了一句关键收益：这些改动除了提速，还让模型「理解时间的流逝」。

![从截屏循环到持续流](https://xiaohui-zhangjiakou.oss-cn-zhangjiakou.aliyuncs.com/image/20261227-full-duplex-skydive-02-stream-vs-screenshot.png)

这句值得停下来。截图循环里的模型看到的是离散画面，不知道两次点击之间过了多久、光标是不是还在动。输入一旦变成带时间顺序的视频和音频流，模型才可能感知「这个动作做完之后，屏幕发生了这些变化，中间隔了多久」。全双工的「边听边做、随时打断」，就建立在这种持续的时间感之上。

## 全双工是一套系统，不是一个开关

注意不是把多模态模型接到 WebRTC 上，就自动有了全双工。全双工能力来自一个系统：

```text
连续音频 / 视频输入的模型
+ 实时推理服务
+ 流式传输
+ 状态维护
+ 打断与取消机制
+ 动作执行器
+ 实时安全系统
```

单拎出任何一环，都凑不出「你说到一半它已经开始做、还能被你随时打断」的效果。模型负责理解，系统负责把理解变成可中断、可取消、可回收的持续交互，这是两件事。

![全双工系统的组成](https://xiaohui-zhangjiakou.oss-cn-zhangjiakou.aliyuncs.com/image/20261227-full-duplex-skydive-03-system-architecture.png)

关于实时语音 Agent 的一手落地经验，我在 [[AgenticOne：OneAgent 范式在保险实时咨询中的应用]] 里写过，这里的道理是一样的。

OpenAI 的 GPT-Live WebRTC 文档给出了这类实时接口的公开范式：麦克风音频、可选视频和生成的语音走协商好的媒体轨道，转写、会话事件、工具调用和委派走数据通道。[^webrtc] 这个范式能帮我们看清「实时多模态界面」一般长什么样，但它不等于 Skydive 的内部接口——具体媒体编码、帧率、事件 `schema` 都没有公开。

## 模型怎么「动手」：从输出到电脑动作

总体来说，就是模型输出动作，外部系统执行真实的鼠标键盘操作：

![从模型输出到电脑动作](https://xiaohui-zhangjiakou.oss-cn-zhangjiakou.aliyuncs.com/image/20261227-full-duplex-skydive-04-action-pipeline.png)

```text
模型决策
→ 动作格式校验
→ 安全策略检查
→ 权限检查
→ 动作调度
→ 操作系统 API
→ 鼠标、键盘、滚动、文本输入
```

模型可能输出类似这样的结构：

```json
{ "action": "click", "x": 842, "y": 516 }
```

或者：

```json
{ "action": "key_press", "key": "ENTER" }
```

此外外部系统还要负责一串「抢回控制权」的活：停止模型当前输出、取消当前动作、接受用户移动鼠标或打字接管、处理权限弹窗和敏感操作确认，再把动作结果反馈回模型。

## 全双工是怎么训练出来的：拿 AmphionLive 当参照

Skydive 的训练细节没有公开，这部分我们从开源全双工模型管中窥豹：AmphionLive。[^amphion]

![Thinker、Talker 与时间对齐](https://xiaohui-zhangjiakou.oss-cn-zhangjiakou.aliyuncs.com/image/20261227-full-duplex-skydive-05-thinker-talker-time.png)

AmphionLive 的结构是典型的 Thinker + Talker：Thinker 是一个普通文本 LLM（Qwen3、MiMo 这类），负责理解音频和文字、生成文本 `token`、决定要不要开口、调用工具、委派后台任务；Talker 是一个单独的流式 TTS，边生成边播放。两者之间还有两个关键部件：

- 流式音频编码器：每 80ms 处理一帧音频，经过 FastConformer 和 projector 送进 Thinker 的 embedding 空间，模型不用等一句话说完才开始理解；
- Yield Decision Head：每 80ms 判断一次「继续说还是把发言权交给用户」，要区分「嗯」「对」这类附和、背景声、真正的打断，以及「等一下」「不对」这类明确中断。

系统还有一个状态机，状态包括 `Listening`、`Writing`、`Speaking`、`Writing + Speaking`、`Interrupted`。用户打断时清空 Talker 的播放缓冲，回到听取状态。

它之所以值得当成全双工趋势的样本，是因为它的训练目标比普通模型多了一块。普通多模态模型学的是「听到这些内容，该回答什么」；全双工模型还要学「此刻该继续听、开始说、继续说、停下、接受打断、调用工具，还是把任务交给后台」。多出来的这块，训练数据也跟普通语音数据不一样。

AmphionLive 用的 EmiliaDuplex 数据集有约 55.8k 小时的双通道对话，包含用户中途打断、附和、犹豫停顿、工具调用、后台任务委派、中途进度播报、修改和取消任务，还带帧级的监督信号——什么时候该回应、什么时候该等、什么时候算打断、什么时候继续。普通语音数据是「用户说完 → 助手回答」，这里记录的是「同时发生的两路事」，这是两者最本质的区别。

## 音视频怎么对齐：时间戳与统一时钟

音频和视频的对应关系，先在系统层用时间戳定好，再送进模型。采集端为每个片段记录时间（采集起止时间，或 PTS / RTP timestamp）：

```text
音频片段：1040–1120ms
视频帧：1067ms
```

系统据此知道这个视频帧落在这一段音频的中间。不过也不能简单理解成「音频第 N 帧对应视频第 N 帧」，因为采样率不一样：音频可能按 80ms 窗口切片，视频是 24、30 或 60 FPS。常见做法是按时间窗口融合，把落在同一个时间窗里的音频和视频当成同一时刻的输入。实时系统还会用 jitter buffer：收到的媒体按时间戳排序，等极短时间补齐乱序，丢弃过期数据再送进模型；视频帧丢了就重复上一帧。目标是在低延迟下做到「足够同步」，不追求离线处理那种逐帧完美对齐。

模型内部对时间的理解，通常也不靠「现在绝对时间是 12347ms」这种绝对时间，而靠帧序号、位置编码和滑动时间窗口等记录，从而理解「这是当前帧，前面发生过这些事，距离上一次事件过了若干帧（时间）」。

## 结语

Skydive 让人感到「快」，本质不是单个模型变强了多少，而是把「请求截图 → 分析 → 点击 → 再截图」的循环，换成了「持续视频流 + 连续音频 `token` + 可中断的动作执行」的闭环。全双工带来的巨大的体验提升，相信会成为未来的主流交互技术趋势，真的是把人类从繁琐的电脑操作中解放出来了。

## 来源

[^skydive]: OpenAI，《Meet Skydive》，https://openai.com/index/meet-skydive/ （2026-12-14 发布，2026-12-18 更新；访问于 2026-12-20）。
[^skydive-help]: OpenAI，《Skydive 使用说明》，https://learn.chatgpt.com/docs/features/skydive （访问于 2026-12-20）。
[^webrtc]: OpenAI，《WebRTC — GPT-Live 语音与视频接口》，https://developers.openai.com/api/docs/guides/voice-webrtc （访问于 2026-12-20）。
[^amphion]: Jiaqi Li 等，《AmphionLive: An Open-Source Full-Duplex Voice Interaction Agent》，arXiv:2612.13684，https://arxiv.org/abs/2612.13684 ；代码与模型 https://github.com/AmphionTeam/AmphionLive 。
