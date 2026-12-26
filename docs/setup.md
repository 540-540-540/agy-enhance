[首页](../README.md)　/　**安装与排错**　/　[实测记录](./checkpoints.md)　/　[English](./setup.en.md)

# 安装与排错

下文适用于 **Windows 10 / 11 x64** 的 Antigravity 独立桌面版。只想使用简体中文时，先试[官方语言菜单](#字体与语言)。单独启用官方中文不需要安装补丁。

[升级前](#升级前) · [安装与重启](#安装与重启) · [确认已生效](#确认已生效) · [上下文长度](#上下文长度) · [字体与语言](#字体与语言) · [停用与卸载](#停用与卸载)

## 升级前

**第一次使用**　[下载 main 分支 ZIP](https://github.com/540-540-540/agy-enhance/archive/refs/heads/main.zip)，完整解压到独立文件夹。不要将源码解压到客户端的安装目录或下方的增强目录。确认安装了 Python 3.10 或更高版本，且包含 `pythonw.exe`。

**从旧版升级**　无需先卸载。如果手动改过配置，请先备份到增强目录以外。默认增强目录是 `%USERPROFILE%\.antigravity\user-enhancements\`。

| 文件 | 用途 | 升级时的处理 |
| --- | --- | --- |
| `config.json` | 应用路径与 `contextDefaults` 规则 | 安装器重新生成。需要自定义规则时，只合并相应规则，保留新路径。 |
| `preferences.json` | 模型档位与补丁语言偏好 | 默认保留有效偏好。客户端也有偏好记录，日常调整请使用模型旁的菜单。 |
| `ui-fonts.json` | 界面、代码和终端字体 | 默认保留原文件。 |
| `status.json` | 最近的运行状态 | 用于排错，不必复制到新安装。请勿公开完整文件。 |

## 安装与重启

1. 保存工作。若启用了后台运行，从 Windows 系统托盘中选择「退出」。仅关窗口可能让客户端留在后台。
2. 在解压目录双击 **`install.bat`**。想先核对路径时，使用下面的 PowerShell 方式。
3. 看结果中的 `asarState`，按下表操作，再[确认运行状态](#确认已生效)。

| `asarState` | 含义与下一步 |
| --- | --- |
| `patched_ready` | 加载入口已就绪，可以启动客户端。 |
| `already_hooked_reload_needed` | 已更新外置文件，请完全退出并重新启动。刷新页面不会重载主进程。 |
| `staged_auto_patch_on_close` | 文件已部署。完全退出后，等待守护进程添加入口。运行 `python install.py --status`，确认 `asar.hooked` 为 `true` 再启动。若未启动守护进程，请在客户端关闭时重跑安装。 |

<details>
<summary><strong>用 PowerShell 预检、安装或指定路径</strong></summary>

以下命令都在包含 `install.py` 的解压目录执行。

```powershell
python --version
python install.py --check
```

确认 `ok` 为 `true`，检查 `antigravityDir`、`asar.version` 和 `pythonw`。如果客户端或 Python 不在默认位置，预检、安装与查询时都传入对应参数，例如 `--app-dir "D:\Apps\Antigravity"` 或 `--pythonw "D:\Python311\pythonw.exe"`。如果指定了 `--target-dir`，后续查询和卸载也要指定同一目录。

```powershell
python install.py --install --yes
```

安装器会备份并修改 `resources/app.asar`，将补丁主体写入增强目录。它不修改 `language_server.exe`。默认启动守护进程并尝试注册或复用登录任务 `Antigravity Enhancements Watchdog`，用于在客户端更新后尝试恢复加载入口。新版本如改变内部接口，仍可能需要适配。

- `--no-task` 跳过本次注册，不删除已有登录任务。
- `--no-watchdog` 跳过安装结束时启动守护进程。客户端下次启动仍可能启动守护进程。
- `--reset-fonts` 从模板重写字体配置。`--reset-preferences` 只重写外置偏好文件，客户端存储中可能仍有之前的选择。

</details>

## 确认已生效

启动 Antigravity，打开对话，等模型列表加载完成。在解压目录运行状态检查。

```powershell
python install.py --status
```

| 检查项 | 正常结果 |
| --- | --- |
| 补丁文件和加载入口 | `targetInstalled`、`asar.hooked` 都为 `true`。 |
| 当前窗口 | `antigravityRunning` 为 `true`，`enhancementVersion` 对应[当前版本](../package.json)并带有 `persistent-` 前缀，`runtimeHealth.state` 为 `healthy`。 |
| 实际可用性 | 模型名称旁出现长度按钮。可打开并选择档位，无需发送消息。 |
| 开机启动 | `--status` 的 `scheduledTask` 仅表示任务是否存在。安装输出的 `scheduledTask.enabled` 和 `note` 才说明此次注册结果。 |

**预检通过，窗口仍是旧版**　`ok` 只说明环境检查通过。核对增强目录 `status.json` 里的 `time`、`pid`、`appVersion`、`warnings` 与当前进程。旧快照可能来自上次运行。若 `asar.hooked` 为 `false`，在完全退出后重新安装。仍失败时请保留备份，[提交脱敏后的问题描述](https://github.com/540-540-540/agy-enhance/issues/new/choose)。

## 上下文长度

在模型名称旁选择长度。下一次发送时应用该选择，已经压缩的历史不会自动恢复。

- **自动最大**　优先使用原生可量化档位中未标记高消耗的最大值。没有原生档位时，按模型能力估算上限。若后端回报更低，补丁会据此调整后续可选值。
- **跟随官方默认**　让客户端决定。模型能力尚未加载时，按钮可能暂时只显示默认值。自定义模型不参与改写。自带密钥（BYOK）未做实测。
- **固定档位**　原生选项沿用原名。没有原生选项时，列出低于上限的 256K、512K 或 768K。不同思考档只要 `modelId` 不同，就能分别记忆。

**显示值和回报不同**　悬停查看目标和本对话最近一次可读的回报。刚切换模型时，最近的回报可能仍属于上一次请求。检查点限制与模型的服务端容量不同。[查看精确 token 数和超限对照](./checkpoints.md)

## 字体与语言

**找不到补丁的「界面语言」**　按 `Ctrl + ,`，打开「偏好设置 → 外观 → 语言」，选择「简体中文」。原生中文生效后，补丁让客户端管理主界面的翻译和语言菜单，继续补充 Windows 菜单翻译。

**分别指定字体**　编辑增强目录里的 `ui-fonts.json`，保存并完全退出、重开客户端。字体名按优先级排列，需要先在系统安装。可以参考[默认模板](../ui-fonts.default.json)。下面的示例为等宽字体补充了中文候选。

```json
{
  "textFontFamily": "PingFang SC, Microsoft YaHei UI",
  "codeFontFamily": "SF Mono, Cascadia Mono, Consolas, PingFang SC",
  "terminalFontFamily": "SF Mono, Cascadia Mono, Consolas, Microsoft YaHei UI"
}
```

**Gemini 回复出现「查看原始回复」**　补丁对部分重复草稿做显示层去重。使用该按钮可对照原文。此功能不会重写模型端历史。

## 停用与卸载

保存工作并完全退出 Antigravity。以下两种方式选一种。

| 目的 | 操作 | 保留内容 |
| --- | --- | --- |
| 停用，准备以后再装 | `python install.py --uninstall` | 移除加载入口、登录任务和守护，保留增强目录。 |
| 卸载并清理补丁文件 | 双击 `uninstall.bat`，或运行 `python install.py --uninstall --purge` | 核对路径后输入 `Y`。保留聊天和无关文件，直接按回车取消。 |

清理模式先验证加载入口已移除，再清理可识别的补丁文件、备份和客户端中的补丁偏好项。它不会清空整个客户端存储。浏览器本地存储可能仍保留旧值。需要保留自定义文件时，请先将它们备份到增强目录之外。

卸载后运行 `python install.py --status`，检查 `asar.hooked` 和 `scheduledTask` 均为 `false`。清理模式下还应看到 `targetInstalled` 为 `false`。若校验失败，不要手动删除增强目录。
