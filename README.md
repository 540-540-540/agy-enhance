<div align="center">

# agy-enhance

**Google Antigravity Desktop · Windows 第三方增强补丁**

[![agy-enhance 10.1.0](https://img.shields.io/badge/agy--enhance-10.1.0-2563eb)](https://github.com/540-540-540/agy-enhance/archive/refs/heads/main.zip)
![Antigravity 2.43.1](https://img.shields.io/badge/Antigravity-2.43.1-374151)
[![Windows CI](https://github.com/540-540-540/agy-enhance/actions/workflows/ci.yml/badge.svg)](https://github.com/540-540-540/agy-enhance/actions/workflows/ci.yml)
[![MIT](https://img.shields.io/badge/license-MIT-2563eb)](./LICENSE)

**[下载 ZIP](https://github.com/540-540-540/agy-enhance/archive/refs/heads/main.zip)**　·　[安装指南](./docs/setup.md)　·　[反馈问题](https://github.com/540-540-540/agy-enhance/issues/new/choose)　·　[English](./README.en.md)

</div>

在模型名称旁选择上下文长度，切换模型时自动恢复上次选择。**agy-enhance 10.1.0** 适配 Windows 版 **Antigravity Desktop 2.43.1**，沿用客户端的原生中文，补充 Windows 菜单翻译，并支持分别设置界面、代码和终端字体。

## 安装与升级

需要 **Windows 10 / 11 x64**、已安装的 **Antigravity 独立桌面版**，以及包含 `pythonw.exe` 的 **Python 3.10+**。普通安装无需 Node.js。

1. **下载并解压**　[下载完整压缩包](https://github.com/540-540-540/agy-enhance/archive/refs/heads/main.zip)，解压后打开包含 `install.bat` 的文件夹。
2. **双击安装**　运行 `install.bat`。升级也用这个脚本，无需先卸载。若手动修改过 `config.json`，请先阅读[自定义配置说明](./docs/setup.md)。
3. **启动客户端**　如果安装时 Antigravity 已打开，先保存工作，完全退出，等几秒再重开。只刷新窗口不会重新加载主进程。

打开对话，查看输入框下方模型名称旁的长度按钮。要切换界面语言，按 `Ctrl + ,`，打开 **偏好设置 → 外观 → 语言**。

<details>
<summary><strong>交给本机 AI 编程助手安装</strong></summary>

复制以下内容给有本机文件和终端访问权限的助手。

```text
请下载 https://github.com/540-540-540/agy-enhance，按仓库 AGENTS.md 检查我的 Windows 环境，安装或升级补丁，保留现有设置。不要强制退出客户端。最后分别说明安装结果和实际运行状态。
```

</details>

<details>
<summary><strong>在 PowerShell 中安装</strong></summary>

在解压目录里先运行 `python install.py --check`，确认输出中 `ok` 为 `true`，再执行以下命令。

```powershell
python install.py --install --yes
```

启动客户端后运行 `python install.py --status`。当前补丁版本应为 `persistent-10.1.0`，运行状态应为 `healthy`。若版本或状态不符，参阅[排错指南](./docs/setup.md)。

</details>

## 选择上下文长度

点击模型名称旁的长度按钮，选择当前模型的上下文检查点上限。客户端按这个值管理对话上下文。

| 选项 | 对当前模型的影响 |
| --- | --- |
| 自动最大 `max` | 请求当前模型已知的最高可用值。标为「高消耗」的原生档位不会自动选中。 |
| 跟随官方默认 `default` | 由 Antigravity 决定上限。缺少可靠上限时也沿用官方默认值。 |
| 固定档位 | 按模型提供 256K、512K 等选项。上限高于 768K 时也可单选 768K。有原生档位时保留原名。 |

补丁按 `modelId` 记忆选择。同一模型的不同思考档只要 ID 不同，就能分别保存。旧值与当前最高档相同时显示「自动最大」，仍可用的较小档位保持原值。鼠标悬停可查看目标 token 数及本对话最近一次可读的回报。自定义模型不参与改写。

### 2.43.1 实测结果

15 次独立短请求中，Gemini 4 Neon Low 的默认上限为 512,000，指定 786,432 后回报值与请求一致。Claude Sonnet 5.5 Low 对应为 840,000 和 872,000。两者请求更高数值时，回报值都没有继续增加。

<details>
<summary><strong>查看 15 次请求的检查点上限（tokens）</strong></summary>

| 模型或编排组合 | 默认回报 | 指定值 → 回报值 |
| --- | ---: | --- |
| Gemini 4 Neon Low | 512,000 | 256,000 → 256,000 · 786,432 → 786,432 · 983,040 → 786,432 |
| Gemini 4 Carbon Low | — | 786,432 → 786,432 |
| Gemini 4 Hydrogen Low | — | 786,432 → 786,432 |
| Gemini Helium Low | — | 786,432 → 786,432 |
| Orchestrator (Neon) | 512,000 | 786,432 → 786,432 |
| Orchestrator (Carbon) | — | 786,432 → 786,432 |
| Orchestrator (Neon)，Neon XHigh 规划、Helium Low 执行 | — | 786,432 → 786,432 |
| Claude Sonnet 5.5 Low | 840,000 | 872,000 → 872,000 · 934,464 → 872,000 |
| Claude Opus 5.5 Low | — | 872,000 → 872,000 |

「—」表示未测默认值。指定 Neon XHigh 和 Helium Low 的组合只验证了首轮规划，未调用执行工具。

</details>

另用本机模型菜单的 23 个条目离线检查了选项生成。上表只记录短请求回报的客户端检查点上限，未逐档填满上下文。**补丁不会扩大模型在服务端的实际上下文窗口。**

## 中文界面与字体

- **界面语言**　原生中文生效时，补丁不再翻译主界面或添加第二个语言下拉框，仍补充 Windows 窗口菜单翻译。
- **字体设置**支持分别指定界面、代码和终端字体。打开 `%USERPROFILE%\.antigravity\user-enhancements\ui-fonts.json`，修改后完全退出并重开客户端。

## 更新与卸载

安装器在客户端的 `app.asar` 中加入一个加载入口，补丁文件独立存放在 `%USERPROFILE%\.antigravity\user-enhancements\`。默认启动后台守护进程，并尝试注册 Windows 登录任务。客户端更新后，守护进程会尝试恢复加载入口。项目不修改 `language_server.exe`。

**完全卸载**　保存工作并退出 Antigravity，双击解压目录中的 **`uninstall.bat`**，核对提示后输入 `Y` 确认。脚本会移除加载入口、后台守护、补丁设置和备份，保留聊天记录与无关文件。直接按回车即可取消。

---

[使用帮助](./docs/setup.md) · [贡献指南](./CONTRIBUTING.md) · [MIT 许可](./LICENSE)

独立社区项目，与 Google 无隶属关系。感谢 [antigravity-context-viewer](https://github.com/elviscjn-cjn/antigravity-context-viewer) 提供参考。
