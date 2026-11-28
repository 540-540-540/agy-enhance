# agy-enhance

<p align="left">
  <a href="./README.md">简体中文</a> · <strong>English</strong> · <a href="./AGENTS.md">AGENTS.md (AI Auto-Setup Spec)</a>
</p>

<p align="left">
  <a href="https://github.com/540-540-540/agy-enhance/actions/workflows/ci.yml"><img src="https://github.com/540-540-540/agy-enhance/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <img src="https://img.shields.io/badge/platform-Windows%2010%2F11%20x64-0078D6" alt="Platform" />
  <img src="https://img.shields.io/badge/Antigravity-2.25%20~%202.36.0%2B-success" alt="Antigravity Compatibility" />
  <img src="https://img.shields.io/badge/binary%20patch-none%20(safe)-brightgreen" alt="Zero Binary Patch" />
  <img src="https://img.shields.io/badge/license-MIT-green" alt="License" />
</p>

A lightweight, update-resilient enhancement suite for **Google Antigravity Desktop (Windows)**. Built around an externalized loader architecture so official client updates automatically self-heal without losing your setup.

<p align="center">
  <img src="./assets/preview-context.png" width="96%" alt="Context window 3D breakdown and dynamic max selector" />
</p>
<p align="center">
  <img src="./assets/preview-settings-zh.png" width="96%" alt="Full Chinese localization and live language switch" />
</p>

---

## 🤖 Zero-Effort Setup via Any AI Coding Agent

Drop the `.zip` archive (or extracted folder) into **Codex, Claude Code, Cursor, or Antigravity** and paste:

```text
Please read AGENTS.md in this archive, inspect my local environment, install and configure the Antigravity enhancements automatically, and run the verification suite.
```

---

## ✨ Key Features

1. **Full Chinese Localization (`zh-CN` / `en` Live Toggle)**:
   - 1,570+ curated UI strings + precompiled dynamic patterns covering Settings, Permissions, Shortcuts, Worktrees, MCP/Hooks, Windows native top menu bar (`文件 | 编辑 | 视图 | 窗口 | 帮助`), and system tray.
   - `O(1)` case- and punctuation-normalized lookup + 10,000-entry LRU cache to survive upstream Title/Sentence case shifts across Antigravity updates without touching code blocks, Markdown, terminals, or file paths.
2. **Compact Context Window Ring & 3D Breakdown Tooltip**:
   - Minimal `18×18` progress ring next to the model picker (`85%` amber / `95%` red warning thresholds) with hover/click-to-pin tooltip displaying compact `K / M` totals (`321.2K / 786.4K`), structured **Input / Cache Read / Output** breakdown, and pending-turn limit hints.
3. **Dynamic Max Context Window Selection & Thinking Effort Unlock**:
   - Restores the native **Thinking effort** (`Low / Medium / High / Extra High`) picker hidden by default in Antigravity `2.36.0+` across both the main model selector and Orchestrator selector.
   - Queries host `GetAvailableModels` + `step.metadata.modelInfo` (`maxTokens - maxOutputTokens`) to automatically compute and select the maximum safe context window for current and future Gemini / Orchestrator models (`[Default, 256K, 512K, Max]`), backed by dual-channel `SendUserCascadeMessage` injection and automatic server-cap calibration.
4. **Zero Binary Modification & Automatic Update Recovery**:
   - Never touches `language_server.exe`. Stores all UI assets externally under `~/.antigravity/user-enhancements`, backs up untouched `app-<version>.original.asar`, and seamlessly re-applies the 1-line loader hook across official updates.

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

# Run zero-dependency regression tests (Node.js >= 18)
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
