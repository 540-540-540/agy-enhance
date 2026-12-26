# agy-enhance 安装助手指南

适用于用户要求检查、安装、升级或卸载 Windows 独立桌面版增强时。只做用户请求的操作。阅读源码、修改文档或运行仓库测试时无需安装。详细步骤见[安装指南](./docs/setup.md)和 [English setup guide](./docs/setup.en.md)。

## 预检

1. 将 ZIP 完整解压到独立目录，在含有 `install.py` 的目录工作。确认 Windows 10 / 11 x64、Python 3.10+ 和 `pythonw.exe`。Node.js 18+ 用于回归测试。
2. 运行 `python --version`、`python install.py --check`。读取 JSON 的 `ok`、`antigravityDir`、`pythonw` 和 `asar`，不要仅看退出码。需要时用 `--app-dir` 或 `--pythonw` 指定实际路径，并在安装时沿用。
3. 如已安装，检查 `targetDir` 中的 `config.json`、`preferences.json`、`ui-fonts.json`。升级会重建配置。先在目录外备份自定义设置，升级后合并原有自定义规则，保留新程序路径。除非用户要求，避免重置语言、字体和模型档位。

## 安装或升级

执行 `python install.py --install --yes`。安装器会备份并修改 `resources/app.asar`，部署外置文件，启动守护进程并尝试注册 Windows 登录任务。不要修改 `language_server.exe`，不要强制结束客户端进程。

检查**安装命令**返回的 `asarState` 和 `scheduledTask`。若为 `staged_auto_patch_on_close`，等待客户端正常退出后再核对挂载。若为 `already_hooked_reload_needed`，需要完全退出重开。若为 `patched_ready`，可以启动。不要中断用户正在编辑的内容。

## 验证

- 如有 Node.js，运行 `node tests/verify.cjs`。仓库通常使用模拟 ASAR。需要验证已安装副本时，在 `targetDir` 下运行同一命令并检查输出为 `real-backup` 还是 `synthetic-asar`。
- 客户端启动后运行 `python install.py --status`。检查 `antigravityRunning`、`targetInstalled`、`asar.hooked`、`enhancementVersion` 和 `runtimeHealth.state`。把 `status.json` 的时间、进程和版本与本次启动核对，并检查 `warnings`。
- 分开报告已部署、已挂载和运行验证结果。客户端未启动时，说明运行验证待完成。不要为验收发送模型请求或公开用户日志。

## 卸载

用户要求完全卸载时，确认客户端已正常退出，执行 `python install.py --uninstall --purge`。展示清理目标并由用户确认。用户已明确授权清理补丁设置和备份时，可加 `--yes`。若用户希望暂时停用并保留设置，省略 `--purge`。

完成后用 `--status` 核对 `asar.hooked` 和 `scheduledTask` 为 `false`。完全卸载时还应核对 `targetInstalled` 为 `false`。若卸载失败，报告具体错误，不要直接删除增强目录。
