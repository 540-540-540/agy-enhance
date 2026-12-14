<div align="center">

# agy-enhance

**Google Antigravity Desktop · Windows**

[![agy-enhance 10.0.1](https://img.shields.io/badge/agy--enhance-10.0.1-2563eb)](https://github.com/540-540-540/agy-enhance/archive/refs/heads/main.zip)
![Antigravity 2.40.0](https://img.shields.io/badge/Antigravity-2.40.0-374151)
[![Windows CI](https://github.com/540-540-540/agy-enhance/actions/workflows/ci.yml/badge.svg)](https://github.com/540-540-540/agy-enhance/actions/workflows/ci.yml)
[![MIT](https://img.shields.io/badge/license-MIT-2563eb)](./LICENSE)

**[下载 ZIP](https://github.com/540-540-540/agy-enhance/archive/refs/heads/main.zip)**　·　[安装指南](./docs/setup.md)　·　[反馈问题](https://github.com/540-540-540/agy-enhance/issues/new/choose)　·　[English](./README.en.md)

</div>

在 Antigravity 里用中文查看菜单、权限提示和模型额度，直接在输入框旁选择上下文长度。**agy-enhance 10.0.1** 已在 Windows 版 **Antigravity Desktop 2.40.0** 上验证。

![简体中文界面示意图，展示窗口菜单和外观设置中的语言选择器](./assets/preview-settings-zh.png)

## 安装与升级

需要 **Windows 10 / 11 x64**、已安装的 **Antigravity 独立桌面版**，以及包含 `pythonw.exe` 的 **Python 3.10+**。普通安装无需 Node.js。

1. **下载并解压**　[下载完整压缩包](https://github.com/540-540-540/agy-enhance/archive/refs/heads/main.zip)，解压后打开包含 `install.bat` 的文件夹。
2. **双击安装**　运行 `install.bat`。升级也用这个脚本，无需先卸载。若手动修改过 `config.json`，请先阅读[自定义配置说明](./docs/setup.md)。
3. **启动客户端**　如果安装时 Antigravity 已打开，先保存工作，完全退出，等几秒再重开。只刷新窗口不会重新加载主进程。

打开 **设置 → 外观**，看到「界面语言」即可切换简体中文和 English。切换语言即时生效。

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

启动客户端后运行 `python install.py --status`。当前补丁版本应为 `persistent-10.0.1`，运行状态应为 `healthy`。若版本或状态不符，参阅[排错指南](./docs/setup.md)。

</details>

## 选择上下文长度

点击输入框下方、模型名称旁的长度按钮。以提供 **默认 · 256K · 512K · 768K** 四档的模型为例，选择「默认」会交给客户端决定，选择「768K」则会请求该长度的上下文窗口。

补丁优先使用模型提供的档位。没有现成选项时，根据模型能力和本地配置生成选项。切换模型后，补丁会按模型家族记住你的选择。**最终生效的长度由服务端决定。**

**长度和用量怎么看？** 按钮上的 `768K` 是所选长度。打开输入框旁的原生用量面板，`72% 已用` 表示当前对话的上下文占用比例。模型额度区的 `85% 剩余` 和重置倒计时则表示还可使用多少额度。新对话尚无用量数据时，指示器可能暂时不显示。

## 中文界面与字体

- **界面翻译**覆盖窗口菜单、设置、权限确认、压缩提示、上下文和额度面板。聊天正文、代码块、文件路径和终端内容会跳过翻译。
- **字体设置**支持分别指定界面、代码和终端字体。打开 `%USERPROFILE%\.antigravity\user-enhancements\ui-fonts.json`，修改后完全退出并重开客户端。

## 更新与卸载

安装器在客户端的 `app.asar` 中加入一个加载入口，补丁文件独立存放在 `%USERPROFILE%\.antigravity\user-enhancements\`。默认启动后台守护进程，并尝试注册 Windows 登录任务。客户端更新后，守护进程会尝试恢复加载入口。项目不修改 `language_server.exe`。

**完全卸载**　保存工作并退出 Antigravity，双击解压目录中的 **`uninstall.bat`**，核对提示后输入 `Y` 确认。脚本会移除加载入口、后台守护、补丁设置和备份，保留聊天记录与无关文件。直接按回车即可取消。

---

[使用帮助](./docs/setup.md) · [贡献指南](./CONTRIBUTING.md) · [MIT 许可](./LICENSE)

独立社区项目，与 Google 无隶属关系。感谢 [antigravity-context-viewer](https://github.com/elviscjn-cjn/antigravity-context-viewer) 提供参考。
