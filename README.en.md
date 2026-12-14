# agy-enhance

<p align="left">
  <a href="./README.md">简体中文</a> · <strong>English</strong> · <a href="./AGENTS.md">AGENTS.md (AI Auto-Setup Spec)</a>
</p>

<p align="left">
  <a href="https://github.com/540-540-540/agy-enhance/actions/workflows/ci.yml"><img src="https://github.com/540-540-540/agy-enhance/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <img src="https://img.shields.io/badge/version-persistent--10.0.1-blue" alt="Version" />
  <img src="https://img.shields.io/badge/platform-Windows%2010%2F11%20x64-0078D6" alt="Platform" />
  <img src="https://img.shields.io/badge/Antigravity-2.25%20~%202.40.0-success" alt="Antigravity Compatibility" />
  <img src="https://img.shields.io/badge/binary%20patch-none%20(safe)-brightgreen" alt="Zero Binary Patch" />
  <img src="https://img.shields.io/badge/license-MIT-green" alt="License" />
</p>

**10.0.1 supports Antigravity Desktop 2.40.0 on Windows.** The Hub now runs over local HTTP. The loader checks the active origin supplied by the app and keeps compatibility with older HTTPS clients. Fully quit and reopen Antigravity after upgrading. Reloading the window alone keeps the old main process running.

<p align="center">
  <img src="./assets/preview-context.png" width="96%" alt="Dynamic context window selector and localized native 2.38 Context & Quota panel" />
</p>
<p align="center">
  <img src="./assets/preview-settings-zh.png" width="96%" alt="Full Chinese localization and live language switch" />
</p>

---

## 🤖 Zero-Effort Setup via Any AI Coding Agent

Send the repository URL (or extracted `.zip`) to **Codex, Claude Code, Cursor, or Antigravity**:

```text
Please clone or download https://github.com/540-540-540/agy-enhance, read AGENTS.md, inspect my local environment, install and configure the enhancements automatically, and run the verification suite.
```

---

## ✨ Key Features

1. **Comprehensive Chinese Localization (`zh-CN` / `en` Live Reversible Toggle)**:
   - **1,830+ curated strings + dynamic rules** covering onboarding, conversation chrome, compaction notices, settings, permissions, shortcuts, Chrome cookie import, Banked Resets, Windows native top menu bar (`文件 | 编辑 | 视图 | 窗口 | 帮助`), and system tray.
   - **100% localized `2.38+` Native Context & Quota Indicator**: seamlessly translates React split-text nodes (`72% 已用`, `566.3K / 786.4K tokens`, `85% 剩余`) and quota reset timers (`5 小时限额，3 小时 20 分钟后重置`) with full reversible English restore, avoiding duplicate toolbar rings.
   - Strict DOM isolation ensures user prompts, AI Markdown replies, thinking streams, code blocks, terminals, and file paths are never altered.
2. **Dynamic Max Context Window Selection & Thinking Effort Unlock**:
   - Queries host `GetAvailableModels` + `step.metadata.modelInfo` (`maxTokens - maxOutputTokens`) to automatically compute and select the maximum safe context window (`[Default, 256K, 512K, Max]`) for current and future Gemini / Orchestrator models via dual-channel `SendUserCascadeMessage` injection.
   - Restores the native **Thinking effort** (`Low / Medium / High / Extra High`) picker hidden by default in Antigravity `2.36.0+`.
3. **Zero Binary Modification & Automatic Update Recovery**:
   - Never touches `language_server.exe`. Stores all UI assets externally under `~/.antigravity/user-enhancements`, backs up untouched `app-<version>.original.asar`, and automatically re-applies the 1-line loader hook across official updates.

---

## 🚀 Manual Quick Start

Requires **Windows 10/11 (x64)** and **Python 3.9+** (standard library only):

```powershell
# Pre-check environment (read-only)
python install.py --check

# Install or upgrade enhancements
python install.py --install --yes

# Inspect live status
python install.py --status

# Run zero-dependency regression tests (19 groups, Node.js >= 18)
node tests/verify.cjs

# Lossless uninstall & restore stock app.asar (close Antigravity first)
python install.py --uninstall --purge --yes
```

---

## 🙏 Acknowledgements & Disclaimer

- Inspired in part by community open-source efforts including [`antigravity-context-viewer`](https://github.com/elviscjn-cjn/antigravity-context-viewer).
- **Disclaimer**: Independent community project, not affiliated with, endorsed by, or sponsored by Google LLC. No proprietary binaries are distributed in this repository.

## 📄 License

Released under the [MIT License](./LICENSE).
