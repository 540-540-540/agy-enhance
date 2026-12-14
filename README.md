# agy-enhance

**简体中文** · [English](./README.en.md) · [更新记录](./CHANGELOG.md) · [反馈问题](https://github.com/540-540-540/agy-enhance/issues/new/choose)

为 **Windows 版 Google Antigravity Desktop** 提供简体中文界面。在输入框旁选择上下文长度，在原生面板查看用量与额度。

[![Windows CI](https://github.com/540-540-540/agy-enhance/actions/workflows/ci.yml/badge.svg)](https://github.com/540-540-540/agy-enhance/actions/workflows/ci.yml)
[![MIT](https://img.shields.io/badge/license-MIT-2563eb)](./LICENSE)

**[下载 ZIP](https://github.com/540-540-540/agy-enhance/archive/refs/heads/main.zip)**（main 分支） · [交给 AI 安装](./AGENTS.md) · [安装与排错](./docs/setup.md)

> **Antigravity 2.40.0 用户**　若升级后中文菜单和上下文选择器一起消失，请安装 **10.0.1**，再完全退出并重开客户端。此版本适配了主窗口新的本机 HTTP 地址，只刷新窗口仍会使用旧加载器。

![模型旁的上下文长度选择器及原生上下文与额度面板](./assets/preview-context.png)

## 快速安装

适用于 Windows 10 / 11 x64 和独立桌面客户端。需要 Python 3.10 或更高版本，包含 `pythonw.exe`。仅运行测试时需要 Node.js 18+。

1. 下载并解压整个 ZIP，进入含有 `install.py` 的目录。
2. 双击 **`install.bat`**。如果你改过 `config.json`，升级前先[备份自定义配置](./docs/setup.md)。
3. 启动 Antigravity。安装时若已打开客户端，先保存工作并完全退出，等几秒再打开。在 **设置 → 外观 → 界面语言** 切换中英文。

也可以把下面这段话交给有本机文件访问权限的 AI 编程助手。

```text
请下载 https://github.com/540-540-540/agy-enhance，按 AGENTS.md 检查环境、安装或升级，保留我的设置，最后验证运行状态。不要强制关闭客户端。
```

## 可以调整什么

| 功能 | 在哪里使用 |
| --- | --- |
| 简体中文 | 菜单、设置、权限提示和原生上下文与额度面板。翻译规则会跳过聊天正文、代码和终端。 |
| 上下文长度 | 在模型旁选择默认值、256K、512K 或模型可用的更高档位。按模型家族记住选择，实际接受的长度由服务端决定。 |
| 思考强度 | 2.40 原生支持手动选择。补丁仅在客户端隐藏入口时尝试恢复显示，可选档位取决于模型。[查看原生设置](./docs/setup.md) |
| 字体 | 在 `ui-fonts.json` 中分别设置界面、代码和终端字体，重启客户端生效。 |

<details>
<summary>查看中文设置界面</summary>

![外观设置中的界面语言选项](./assets/preview-settings-zh.png)

</details>

## 安装会改动什么

安装器备份原版 `resources/app.asar`，在其中的 `dist/main.js` 加入加载入口。增强文件放在 `%USERPROFILE%\.antigravity\user-enhancements\`。默认启动后台守护进程并尝试注册登录任务，客户端更新后会尝试恢复加载入口。项目不修改 `language_server.exe`，也不分发官方客户端。

**卸载并保留设置**　完全退出 Antigravity，在解压目录打开 PowerShell，运行 `python install.py --uninstall --yes`。请保留备份，直到确认已还原。[查看验证与清理步骤](./docs/setup.md)

## 参与项目

请先查阅[排错指南](./docs/setup.md)，再[提交问题](https://github.com/540-540-540/agy-enhance/issues/new/choose)。请勿公开聊天记录、账号、令牌或完整日志。[贡献指南](./CONTRIBUTING.md) 包含测试方法和提交建议。

独立社区项目，与 Google 无隶属关系。感谢 [antigravity-context-viewer](https://github.com/elviscjn-cjn/antigravity-context-viewer) 提供参考。采用 [MIT 许可](./LICENSE)。
