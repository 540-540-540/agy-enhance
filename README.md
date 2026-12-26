<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/hero-zh-dark.webp">
  <img width="100%" src="./assets/hero-zh.webp" alt="agy-enhance · Windows 版 Antigravity Desktop 的上下文菜单示意，当前选择自动最大 768K">
</picture>

<div align="center">

**[↓ 下载 ZIP](https://github.com/540-540-540/agy-enhance/archive/refs/heads/main.zip)** · [安装指南](./docs/setup.md) · [实测](./docs/checkpoints.md) · [更新](./CHANGELOG.md) · [English](./README.en.md)

[![agy-enhance 10.1.0](https://img.shields.io/badge/agy--enhance-10.1.0-335DEB?style=flat-square)](./CHANGELOG.md) [![Antigravity Desktop 2.43.1](https://img.shields.io/badge/Antigravity_Desktop-2.43.1-445879?style=flat-square)](./docs/checkpoints.md) [![Windows CI](https://github.com/540-540-540/agy-enhance/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/540-540-540/agy-enhance/actions/workflows/ci.yml) [![MIT](https://img.shields.io/badge/license-MIT-087D73?style=flat-square)](./LICENSE)

</div>

**agy-enhance** 是 Windows 版 Google Antigravity Desktop 的第三方补丁。你可以让 Gemini Neon 使用自动最大，给 Claude Sonnet 固定 512K。切回 Neon 时，原来的选择还在。

## 快速安装

需要 **Windows 10 / 11 x64**、**Antigravity 独立桌面版**和 **Python 3.10+**（含 `pythonw.exe`）。已在 Desktop **2.43.1** 上验证。安装无需 Node.js。

1. [下载 main 分支 ZIP](https://github.com/540-540-540/agy-enhance/archive/refs/heads/main.zip) 并完整解压。升级前如果手动改过 `config.json`，请先[备份自定义配置](./docs/setup.md#升级前)。
2. 保存工作，从系统托盘退出 Antigravity。双击 **`install.bat`**，按窗口中的 `message` 提示启动客户端。
3. 打开对话，点击模型名称旁的 **最大 768K** 或其他长度按钮。可选档位取决于模型。

> 安装器会备份并修改 `app.asar`，默认启动后台守护进程并尝试注册 Windows 登录任务。它不会修改 `language_server.exe`。[查看安装细节和卸载方法](./docs/setup.md#停用与卸载)

<details>
<summary><strong>用 PowerShell 或本机 AI 助手安装</strong></summary>

在解压目录打开 PowerShell，运行 `python install.py --check`。确认返回的 `ok` 为 `true`，客户端路径正确，再执行安装命令。

```powershell
python install.py --install --yes
```

启动客户端后执行 `python install.py --status`。[状态说明](./docs/setup.md#确认已生效)列出了应检查的字段。

也可以把下面这段话交给能在本机使用终端的 AI 助手。

```text
请下载 https://github.com/540-540-540/agy-enhance，按仓库 AGENTS.md 检查 Windows 环境，安装或升级补丁。保留我的配置，不要强制退出应用。分别说明文件是否已部署、加载入口是否就绪，以及当前窗口是否已验证。
```

</details>

## 选择上下文长度

| 选择 | 适合什么时候用 |
| :--- | :--- |
| **自动最大** | 让长对话尽量多保留上下文。新模型有可靠上限时默认选用，跳过高消耗的原生档位。 |
| **固定档位** | 为常用模型指定长度。优先使用原生档位，否则按上限提供 256K、512K 或 768K。 |
| **跟随官方默认** | 让 Antigravity 决定。缺少可靠上限时，补丁也会保留官方行为。 |

偏好按 `modelId` 保存。不同思考档有独立 ID 时可以分开设置。鼠标悬停在长度按钮上，可以对照下次请求的目标值和本对话最近一次可读的回报。自定义模型不参与改写。

## 自动最大，实际多了多少？

在 Desktop 2.43.1 的短请求中，Gemini Neon Low 的上下文检查点上限从 **512,000** 提至 **786,432**，Claude Sonnet 5.5 Low 从 **840,000** 提至 **872,000**。灰色表示默认值，蓝色表示增量。

[![检查点上限对比。Gemini Neon Low 增加 53.6%，Claude Sonnet 5.5 Low 增加 3.8%。](./assets/checkpoints.svg)](./docs/checkpoints.md)

检查点上限影响客户端何时压缩对话。**补丁无法扩大模型在服务端的上下文窗口。** 这组实验核对了回报值，未填满整个窗口。另有 23 个菜单项通过离线选择测试。[查看 15 次实测、超限对照和测试边界 →](./docs/checkpoints.md)

## 语言、字体与维护

- **原生中文**　按 `Ctrl + ,`，在「偏好设置 → 外观 → 语言」选择简体中文。原生中文生效后，补丁不再添加第二个语言菜单，仍补充 Windows 菜单翻译。
- **独立字体**　[编辑字体配置](./docs/setup.md#字体与语言)，例如用苹方显示正文，SF Mono 显示代码和终端。重启客户端即可，无需重装。
- **更新与回退**　官方更新后，守护进程会尝试恢复加载入口。要保留设置可先[停用补丁](./docs/setup.md#停用与卸载)。双击 `uninstall.bat` 并确认则会清理补丁文件、设置和备份。

---

[反馈问题](https://github.com/540-540-540/agy-enhance/issues/new/choose) · [参与贡献](./CONTRIBUTING.md) · [MIT 许可](./LICENSE)

独立社区项目，与 Google 无隶属关系。感谢 [antigravity-context-viewer](https://github.com/elviscjn-cjn/antigravity-context-viewer) 提供参考。
