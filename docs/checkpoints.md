[首页](../README.md)　/　**上下文实测**　/　[安装指南](./setup.md)　/　[English](#english)

# 上下文实测

**2026-12-26　·　Antigravity Desktop 2.43.1　·　Windows**

我们想知道两件事。选择更高的档位后，客户端实际回报的上限会不会改变？如果请求值超过可用上限，它会怎样处理？

![灰色为默认上限，蓝色为增量。Gemini Neon Low 增加 53.6%，Claude Sonnet 5.5 Low 增加 3.8%。](../assets/checkpoints.svg)

- **Gemini Neon Low** 从 512,000 提高到 786,432，增加 274,432 tokens。请求 983,040 时，仍回报 786,432。
- **Claude Sonnet 5.5 Low** 从 840,000 提高到 872,000，增加 32,000 tokens。请求 934,464 时，仍回报 872,000。

两组更高请求都被调低。其他模型仅测了表中列出的值，不能据此断言它们一定没有更高档位。

## English

[Home](../README.en.md) · [Setup](./setup.en.md) · [简体中文](#上下文实测)

On Windows with Antigravity Desktop 2.43.1, we compared default checkpoint limits with explicit requests. Gemini Neon Low reported a **53.6%** increase and Claude Sonnet 5.5 Low a **3.8%** increase. Both returned the same ceiling when asked for more. Other rows only establish the reported values for the requests shown.

## 15 次独立请求 · 15 independent requests

单位为 tokens。「默认」表示未指定数值，箭头左侧是请求值，右侧是客户端回报。灰色为默认值，蓝色为增量。

All values are in tokens. Default omits the numeric override. Each arrow shows requested → reported. The chart uses gray for the default and blue for the increase.

| 模型 · Model | 请求 → 回报 · Requested → reported |
| :--- | ---: |
| Gemini Neon Low | 默认 / Default → 512,000 |
| Gemini Neon Low | 256,000 → 256,000 |
| Gemini Neon Low | 786,432 → 786,432 |
| Gemini Neon Low | 983,040 → **786,432** |
| Gemini Carbon Low | 786,432 → 786,432 |
| Gemini Hydrogen Low | 786,432 → 786,432 |
| Gemini Helium Low | 786,432 → 786,432 |
| Orchestrator (Neon) | 默认 / Default → 512,000 |
| Orchestrator (Neon) | 786,432 → 786,432 |
| Orchestrator (Carbon) | 786,432 → 786,432 |
| Orchestrator (Neon) · Neon XHigh + Helium Low | 786,432 → 786,432 |
| Claude Sonnet 5.5 Low | 默认 / Default → 840,000 |
| Claude Sonnet 5.5 Low | 872,000 → 872,000 |
| Claude Sonnet 5.5 Low | 934,464 → **872,000** |
| Claude Opus 5.5 Low | 872,000 → 872,000 |

## 方法与边界 · Method and limits

**实际请求**　每轮使用新的非项目对话，要求只回复 OK。对照组不指定上限，实验组设置 `checkpointConfig.maxTokenLimit`。逐次核对客户端执行配置和模型启动元数据中的 `contextWindowMetadata.maxContextTokens`。两处读数相符。编排组合只触发了 Neon XHigh 的首轮规划，没有执行工具或测试执行模型的独立窗口。

**离线检查**　另在隔离界面逐一检查了当时菜单中的 23 项，验证选项生成、参数传递、切换和偏好记忆。模型列表会随账号和版本变化。**短请求没有填满窗口，不能证明长文召回率、压缩时点或模型服务端容量。**

**Live measurements** used fresh, projectless chats with a short reply. We compared the effective checkpoint setting with the model-start metadata for each request. The values agreed. The Neon XHigh and Helium Low pairing covered the first planning turn only. It did not exercise an executor tool call.

**Offline checks** covered 23 entries in the menu available at the time, including preset generation, request parameters, switching and persistence. Models vary by account and version. **These checks did not fill the window, test long-document recall, establish when compaction will occur or measure server-side capacity.**

[如何选择档位](./setup.md#上下文长度) · [Choosing a preset](./setup.en.md#context-limits)
