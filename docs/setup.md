# 安装、升级与排错

[返回首页](../README.md) · [版本记录](../CHANGELOG.md) · [AI 操作指南](../AGENTS.md)

## 安装前

使用 Windows 10 / 11 x64、Antigravity 独立桌面版、Python 3.10+（含 `pythonw.exe`）。以下命令都在解压后含有 `install.py` 的目录运行。

```powershell
python --version
python install.py --check
```

查看输出中的 `ok` 和 `asar.version`。如果找不到客户端，用 `--app-dir "D:\Apps\Antigravity"` 指定包含 `Antigravity.exe` 的实际目录。如果找不到 Python 窗口解释器，用 `--pythonw "D:\Python311\pythonw.exe"` 指定实际文件。预检和安装都要传入相应参数。

**从旧版升级**　安装器会根据模板重建 `config.json`。如果改过 `contextDefaults`，先在增强目录之外备份，再将自定义规则合并回新文件，保留新检测到的程序路径。默认保留已有字体文件及格式有效的语言、上下文偏好。

## 安装和重启

```powershell
python install.py --install --yes
```

默认使用简体中文，添加 `--lang en` 可改用英文。默认启动后台守护进程并尝试注册登录任务 `Antigravity Enhancements Watchdog`。添加 `--no-task` 可跳过本次注册，已有任务和本次守护进程仍可能运行。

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
- 10.0.1 应显示 `enhancementVersion` 为 `persistent-10.0.1`，`runtimeHealth.state` 为 `healthy`。再检查 **设置 → 外观** 的语言入口和模型旁的长度选择器。
- 状态取自最近一次快照。若版本不符，在 `%USERPROFILE%\.antigravity\user-enhancements\status.json` 核对 `time`、`pid`、`appVersion` 和 `warnings`。旧快照无法证明当前窗口已生效。
- 如果 `asar.hooked` 仍为 `false`，完全退出客户端并重新安装。若仍失败，请保留备份并[反馈问题](https://github.com/540-540-540/agy-enhance/issues/new/choose)。

### 常见问题

**升级到 2.40 后界面变回英文了。** 先检查运行版本。2.40 的主窗口改用本机 HTTP，旧版加载器可能只启动到一半。安装 10.0.1 后需要重启整个客户端，刷新当前窗口无法切换主进程。

**为什么同一档位在不同模型上不一样？** 选择器优先读取模型能力，缺少信息时使用配置中的回退规则。即使选中了更高档位，服务端也可能降低实际限制。新对话还没有用量数据时，原生圆环可能暂时不显示。

**改了字体没有变化。** 编辑增强目录中的 `ui-fonts.json`，确认字体已安装，然后完全退出并重开。界面、代码和终端分别使用 `textFontFamily`、`codeFontFamily` 和 `terminalFontFamily`。语言和上下文偏好保存在 `preferences.json`。

## 完全卸载

保存工作，完全退出 Antigravity。双击解压目录中的 `uninstall.bat`，或在该目录运行以下命令。

```powershell
python install.py --uninstall --purge
```

核对路径，输入 `Y` 确认。直接按回车会取消。卸载器会停止后台守护、移除登录任务并移除客户端的补丁入口，验证成功后清理补丁程序、设置、日志和备份。用户无需手动准备还原文件。该目录下的其他文件、客户端对话和项目不参与清理。

如果提示客户端仍在运行、文件被占用或无法确认还原结果，请先解决报错，再重新运行卸载。不要直接删除增强目录。需要保留整套配置供重装时，可单独运行 `python install.py --uninstall` 停用补丁并保留目录。

卸载后使用 `python install.py --status` 核对 `asar.hooked`、`scheduledTask`。完全卸载后 `targetInstalled` 也应为 `false`。
