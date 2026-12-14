# 更新记录 · Changelog

[简体中文](./README.md) · [English](./README.en.md)

## main · 仓库维护 / Repository maintenance

- 双击 `uninstall.bat` 并确认后完全卸载，验证客户端已还原后清理补丁文件和设置，保留无关文件。
- The batch uninstaller now asks for confirmation and removes patch files and settings after verifying the client. Unrelated files are preserved.

## 10.0.1 · 2026-12-14

- 适配 Antigravity 2.40.0 的本机 HTTP 主窗口。加载器核对当前地址和端口，模型目录查询使用同源地址。升级后请完全退出并重开。
- Restores the UI on 2.40.0 by matching the active Hub origin. Restart the entire app after upgrading.

[查看与 10.0.0 的差异](https://github.com/540-540-540/agy-enhance/compare/9c4a8cb...d3d5834)（补丁核心改动）

## 10.0.0 · 2026-12-04

- 改用 2.38 的原生上下文与额度面板，移除重复圆环，扩展设置、倒计时和对话状态翻译。
- Translates the native context and quota panel introduced in 2.38 and removes the duplicate ring.

[查看提交](https://github.com/540-540-540/agy-enhance/commit/9c4a8cb)

## 9.0.2 · 2026-11-28

- 适配 Antigravity 2.36 的原生模型菜单。
- Updates compatibility with the native model menu in 2.36.

[查看提交](https://github.com/540-540-540/agy-enhance/commit/83cb4b1)

## 9.0.1 · 2026-11-26

- 首次开源，包含中文界面、上下文选择器和更新守护。
- First public source version with Chinese localization, context selection and an update watchdog.

[查看提交](https://github.com/540-540-540/agy-enhance/commit/cf73b1f)
