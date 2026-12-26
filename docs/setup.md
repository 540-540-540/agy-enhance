# 安装、升级与排错

[返回首页](../README.md) · [版本记录](../CHANGELOG.md) · [AI 操作指南](../AGENTS.md)

## 安装前

agy-enhance 10.1.0 是适用于 Windows 版 Antigravity Desktop 2.43.1 的第三方补丁。使用 Windows 10 / 11 x64、Antigravity 独立桌面版、Python 3.10+（含 `pythonw.exe`）。以下命令都在解压后含有 `install.py` 的目录运行。

```powershell
python --version
python install.py --check
```

查看输出中的 `ok` 和 `asar.version`。如果找不到客户端，用 `--app-dir "D:\Apps\Antigravity"` 指定包含 `Antigravity.exe` 的实际目录。如果找不到 Python 窗口解释器，用 `--pythonw "D:\Python311\pythonw.exe"` 指定实际文件。预检和安装都要传入相应参数。

**从旧版升级**　增强目录默认为 `%USERPROFILE%\.antigravity\user-enhancements\`。安装器会根据模板重建 `config.json`。如果改过 `contextDefaults`，先在增强目录之外备份，再将需要的规则合并回新文件，保留新检测到的程序路径。升级默认保留已有的 `ui-fonts.json` 和有效偏好，与当前最高档匹配的旧值显示为「自动最大」，仍可用的较小档位保留原值。

## 安装和重启

```powershell
python install.py --install --yes
```

安装器默认启动后台守护进程并尝试注册登录任务 `Antigravity Enhancements Watchdog`。添加 `--no-task` 可跳过本次注册，已有任务和本次守护进程仍可能运行。

| 安装结果 `asarState` | 接下来怎么做 |
| --- | --- |
| `patched_ready` | 启动客户端。 |
| `already_hooked_reload_needed` | 保存工作，完全退出再重开，使主进程载入新版。 |
| `staged_auto_patch_on_close` | 当前窗口仍在运行。正常退出，等几秒后查状态，确认 `asar.hooked` 为 `true` 再打开。 |

如果设置了 `--no-watchdog` 且没有其他守护进程，暂存后需在客户端退出时重新执行安装。

## 怎样确认已经生效

打开客户端，等主界面加载完成，再运行以下命令。

```powershell
python install.py --status
```

- `antigravityRunning`、`targetInstalled`、`asar.hooked` 应为 `true`。仅有 `ok: true` 说明预检通过。
- 10.1.0 应显示 `enhancementVersion` 为 `persistent-10.1.0`，`runtimeHealth.state` 为 `healthy`。在对话中选一个内置模型，打开模型名称旁的长度按钮，检查可选档位。无需为此发送消息。
- 状态取自最近一次快照。若版本不符，在 `%USERPROFILE%\.antigravity\user-enhancements\status.json` 核对 `time`、`pid`、`appVersion` 和 `warnings`。旧快照无法证明当前窗口已生效。
- 如果 `asar.hooked` 仍为 `false`，完全退出客户端并重新安装。若仍失败，请保留备份并[反馈问题](https://github.com/540-540-540/agy-enhance/issues/new/choose)。

## 上下文长度

点击模型名称旁的按钮。「自动最大」（`max`）按当前模型的可靠上限选择，跳过标为「高消耗」的原生选项。「跟随官方默认」（`default`）让客户端决定上限。想固定长度时，可以选择低于上限的 256K、512K 或 768K 档。模型提供原生档位时，菜单沿用原名。

选择器把偏好按 `modelId` 保存到 `preferences.json` 的 `contextWindows`。同名模型的不同变体可以分别设置。缺少可靠上限时保留官方默认值。带有自定义模型配置的请求保持原样。自带密钥（BYOK）未做实测。

**怎样确认窗口值？** 将鼠标悬停在长度按钮上。目标值是下一次请求希望使用的上限，最近回报来自已有的对话步骤。刚切换模型或档位时两者可能不同。打开新对话或刚启动时，可能需要等模型列表加载完成才能选择。

**如何理解上限？** 以 Gemini 4 Neon Low 为例，默认回报为 512,000 tokens，「最大 768K」对应 786,432。即使请求 983,040，回报仍为 786,432。按钮显示所选档位，实际检查点上限以客户端回报为准。补丁无法扩大模型在服务端的上下文窗口。[2.43.1 实测结果](../README.md#2431-实测结果)列出了 15 次短请求的数据。另有 23 个模型菜单条目通过了离线检查。

## 语言与字体

**找不到旧版的「界面语言」。** 按 `Ctrl + ,` 打开 **偏好设置 → 外观 → 语言**（Preferences → Appearance → Language），在客户端选择简体中文。原生中文生效后，补丁会停用主界面翻译和额外的语言下拉框，保留 Windows 菜单补充翻译和字体设置。

**改了字体没有变化。** 编辑增强目录中的 `ui-fonts.json`，确认字体已安装，然后完全退出并重开。界面、代码和终端分别使用 `textFontFamily`、`codeFontFamily` 和 `terminalFontFamily`。可按优先顺序写多个字体名，用英文逗号分隔。若等宽字体缺少汉字，可在其后加入已安装的中文字体。

## 完全卸载

保存工作，完全退出 Antigravity。双击解压目录中的 `uninstall.bat`，或在该目录运行以下命令。

```powershell
python install.py --uninstall --purge
```

核对路径，输入 `Y` 确认。直接按回车会取消。卸载器会停止后台守护、移除登录任务并移除客户端的补丁入口，验证成功后清理补丁程序、设置、日志和备份。用户无需手动准备还原文件。该目录下的其他文件、客户端对话和项目不参与清理。

如果提示客户端仍在运行、文件被占用或无法确认还原结果，请先解决报错，再重新运行卸载。不要直接删除增强目录。需要保留整套配置供重装时，可单独运行 `python install.py --uninstall` 停用补丁并保留目录。

卸载后使用 `python install.py --status` 核对 `asar.hooked`、`scheduledTask`。完全卸载后 `targetInstalled` 也应为 `false`。
