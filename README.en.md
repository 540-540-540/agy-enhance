<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/hero-en-dark.webp">
  <img width="100%" src="./assets/hero-en.webp" alt="agy-enhance · Context menu preview for Antigravity Desktop on Windows with Auto max 768K selected">
</picture>

<div align="center">

**[↓ Download ZIP](https://github.com/540-540-540/agy-enhance/archive/refs/heads/main.zip)** · [Setup](./docs/setup.en.md) · [Tests](./docs/checkpoints.md#english) · [Changes](./CHANGELOG.md) · [中文](./README.md)

[![agy-enhance 10.1.0](https://img.shields.io/badge/agy--enhance-10.1.0-335DEB?style=flat-square)](./CHANGELOG.md) [![Antigravity Desktop 2.43.1](https://img.shields.io/badge/Antigravity_Desktop-2.43.1-445879?style=flat-square)](./docs/checkpoints.md#english) [![Windows CI](https://github.com/540-540-540/agy-enhance/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/540-540-540/agy-enhance/actions/workflows/ci.yml) [![MIT](https://img.shields.io/badge/license-MIT-087D73?style=flat-square)](./LICENSE)

</div>

**agy-enhance** is a third-party patch for Google Antigravity Desktop on Windows. Leave Gemini Neon on Auto max, set Claude Sonnet to 512K, then switch back to Neon. Each model remembers its own setting.

## Quick start

You need **Windows 10 or 11 x64**, the **standalone Antigravity Desktop app** and **Python 3.10+** with `pythonw.exe`. Tested with Desktop **2.43.1**. Installation does not require Node.js.

1. [Download the main branch ZIP](https://github.com/540-540-540/agy-enhance/archive/refs/heads/main.zip) and extract the entire archive. If you edited `config.json`, [back up your rules](./docs/setup.en.md#before-upgrading) first.
2. Save your work and quit Antigravity from the system tray. Double-click **`install.bat`** and follow the instructions in `message` to start the app.
3. Open a chat and click **Max 768K** or the corresponding length button beside the model name. Options vary by model.

> The installer backs up and modifies `app.asar`. By default, it starts a watchdog and tries to register a Windows logon task. It leaves `language_server.exe` untouched. [See what changes and how to uninstall](./docs/setup.en.md#disable-or-uninstall).

<details>
<summary><strong>Install with PowerShell or a local coding assistant</strong></summary>

Open PowerShell in the extracted folder. Run `python install.py --check`, confirm that `ok` is `true` and check the app path before installing.

```powershell
python install.py --install --yes
```

After launching the app, run `python install.py --status` and [check the reported state](./docs/setup.en.md#verify-the-running-app).

Alternatively, give this prompt to a coding assistant with terminal access on your PC.

```text
Download https://github.com/540-540-540/agy-enhance and follow AGENTS.md. Check my Windows environment and install or upgrade the patch. Keep my settings and do not force-quit the app. Report file deployment, loader installation and live verification separately.
```

</details>

## Choose a context limit

| Option | When to use it |
| :--- | :--- |
| **Auto max** | Keep more of a long conversation in context. This is the initial choice when a reliable ceiling is known. It skips native options marked as higher usage. |
| **Fixed preset** | Set a different limit for each model. Native presets take priority. Otherwise the picker offers 256K, 512K or 768K below the model’s ceiling. |
| **App default** | Let Antigravity decide. The patch also defers to the app when there is no reliable limit. |

Choices are saved by `modelId`. Reasoning levels with distinct IDs keep separate preferences. Hover over the button to compare the next request’s target with the most recent limit reported in this chat, when available. The patch leaves custom models alone.

## How much does Auto max change?

In short requests on Desktop 2.43.1, the reported checkpoint limit rose from **512,000** to **786,432** for Gemini Neon Low and from **840,000** to **872,000** for Claude Sonnet 5.5 Low. Gray shows the default and blue shows the increase.

[![Reported checkpoint limits increased 53.6% for Gemini Neon Low and 3.8% for Claude Sonnet 5.5 Low.](./assets/checkpoints.svg)](./docs/checkpoints.md#english)

The checkpoint limit affects when the client compacts a conversation. **The patch cannot enlarge the model’s server-side context window.** These requests checked reported limits without filling the window. A separate offline test covered 23 picker entries. [See the 15 measurements and their limits →](./docs/checkpoints.md#english)

## Language, fonts and maintenance

- **Native Chinese**　Press `Ctrl + ,` and choose Simplified Chinese in **Preferences → Appearance → Language**. The patch then leaves the main interface to the app and adds Chinese translations for Windows menus.
- **Separate fonts**　[Choose your interface, code and terminal fonts](./docs/setup.en.md#fonts-and-language). Restart the app to apply them. No reinstall is needed.
- **Updates and removal**　After app updates, the watchdog tries to restore the loader. [Disable the patch](./docs/setup.en.md#disable-or-uninstall) to keep settings. Running `uninstall.bat` and confirming also removes patch files, settings and backups.

---

[Report an issue](https://github.com/540-540-540/agy-enhance/issues/new/choose) · [Contributing](./CONTRIBUTING.md) · [MIT license](./LICENSE)

Independent community project, unaffiliated with Google. Thanks to [antigravity-context-viewer](https://github.com/elviscjn-cjn/antigravity-context-viewer) for inspiration.
