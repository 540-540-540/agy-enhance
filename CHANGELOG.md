# 更新记录 · Changelog

[简体中文](./README.md) · [English](./README.en.md)

## 10.1.0 · 2026-12-26

**当前版本**　[安装与排错](./docs/setup.md) · [Setup guide](./docs/setup.en.md) · [实测数据 / Measurements](./docs/checkpoints.md)

**Windows 安装器**　统一 Python 3.10+ 预检与回归要求。安装提示按实际加载状态给出下一步，批处理保留脚本退出码。

**Windows installer**　Preflight and regression checks now require Python 3.10+. The installer reports the next step based on the loader state and the batch script preserves its exit code.

- 适配 Windows 版 Antigravity Desktop 2.43.1。原生中文生效后，第三方补丁保留 Windows 菜单翻译和自定义字体，停用主界面的重复翻译和语言下拉框。
- 上下文长度按 `modelId` 分别保存，新增 Claude 支持。缺少可靠上限时沿用官方默认值，自定义模型保持原样。
- [15 次独立短请求](./docs/checkpoints.md)核对了客户端回报的检查点上限。另对本机模型菜单的 23 个条目进行离线检查，未逐档测试长上下文。
- 升级时复用当前用户已经启用且命令匹配的登录任务，避免不必要的重复注册。

- On Windows, this third-party patch now works with Antigravity Desktop 2.43.1. Native Chinese takes over the main interface and language picker. Windows menu translations and custom fonts remain available.
- The picker saves preferences by `modelId` and now supports Claude. App default applies when a reliable limit is unavailable. Custom models are left unchanged.
- [15 independent short requests](./docs/checkpoints.md#english) checked reported client checkpoint limits. A separate offline check covered 23 local model menu entries. These checks did not measure full-window capacity.
- Upgrades reuse an enabled logon task if its owner and command match.

---

## 历史版本 · Previous versions

以下内容记录各版本发布时的行为。安装当前版本请看[首页](./README.md)。

These entries describe older builds. For current instructions, see the [English guide](./docs/setup.en.md).

### 10.0.1 后的维护更新 · Maintenance after 10.0.1

- 双击 `uninstall.bat` 并确认后完全卸载，验证客户端已还原后清理补丁文件和设置，保留无关文件。
- The batch uninstaller asks for confirmation and removes patch files and settings after verifying the client. Unrelated files are preserved.

### 10.0.1 · 2026-12-14

- 适配 Antigravity 2.40.0 的本机 HTTP 主窗口。加载器核对当前地址和端口，模型目录查询使用同源地址。升级后请完全退出并重开。
- Restores the UI on 2.40.0 by matching the active Hub origin. Restart the entire app after upgrading.

[查看与 10.0.0 的差异](https://github.com/540-540-540/agy-enhance/compare/9c4a8cb...d3d5834)（补丁核心改动）

### 10.0.0 · 2026-12-04

- 改用 2.38 的原生上下文与额度面板，移除重复圆环，扩展设置、倒计时和对话状态翻译。
- Translates the native context and quota panel introduced in 2.38 and removes the duplicate ring.

[查看提交](https://github.com/540-540-540/agy-enhance/commit/9c4a8cb)

### 9.0.2 · 2026-11-28

- 适配 Antigravity 2.36 的原生模型菜单。
- Updates compatibility with the native model menu in 2.36.

[查看提交](https://github.com/540-540-540/agy-enhance/commit/83cb4b1)

### 9.0.1 · 2026-11-26

- 首次开源，包含中文界面、上下文选择器和更新守护。
- First public source version with Chinese localization, context selection and an update watchdog.

[查看提交](https://github.com/540-540-540/agy-enhance/commit/cf73b1f)
