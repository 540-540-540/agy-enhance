<div align="center">

# agy-enhance

**Third-party patch for Google Antigravity Desktop · Windows**

[![agy-enhance 10.1.0](https://img.shields.io/badge/agy--enhance-10.1.0-2563eb)](https://github.com/540-540-540/agy-enhance/archive/refs/heads/main.zip)
![Antigravity 2.43.1](https://img.shields.io/badge/Antigravity-2.43.1-374151)
[![Windows CI](https://github.com/540-540-540/agy-enhance/actions/workflows/ci.yml/badge.svg)](https://github.com/540-540-540/agy-enhance/actions/workflows/ci.yml)
[![MIT](https://img.shields.io/badge/license-MIT-2563eb)](./LICENSE)

**[Download ZIP](https://github.com/540-540-540/agy-enhance/archive/refs/heads/main.zip)**　·　[Report an issue](https://github.com/540-540-540/agy-enhance/issues/new/choose)　·　[简体中文](./README.md)

</div>

Choose a context limit beside the model picker and keep a separate preference for each model. **agy-enhance 10.1.0** works with **Antigravity Desktop 2.43.1** on Windows. It uses the app’s built-in Chinese interface, translates Windows menus and lets you set separate fonts for the interface, code and terminal.

## Install or upgrade

You need **Windows 10 or 11 x64**, the standalone **Antigravity Desktop** app and **Python 3.10+** with `pythonw.exe`. Installation does not require Node.js.

1. [Download the ZIP](https://github.com/540-540-540/agy-enhance/archive/refs/heads/main.zip) and extract the entire archive.
2. Double-click **`install.bat`**. Use the same script to upgrade without uninstalling. If you customized `config.json`, save your rules first. The installer regenerates this file.
3. Launch Antigravity. If it was open, save your work, quit fully, wait a few seconds and reopen it. Reloading the window leaves the main process running.

Open a chat and look for the length button beside the model name below the composer. To change the display language, press `Ctrl + ,` and open **Preferences → Appearance → Language** (偏好设置 → 外观 → 语言).

<details>
<summary><strong>Install with a local coding assistant</strong></summary>

Give the following prompt to a coding assistant with access to your files and terminal.

```text
Download https://github.com/540-540-540/agy-enhance and follow AGENTS.md. Check my Windows environment, install or upgrade the patch and preserve my settings. Do not force-quit the app. Report installation and live verification separately.
```

</details>

<details>
<summary><strong>Install with PowerShell</strong></summary>

In the extracted directory, run `python install.py --check`. If `ok` is `true`, run the following command.

```powershell
python install.py --install --yes
```

After launching the app, run `python install.py --status`. Look for version `persistent-10.1.0` and health state `healthy`. If the version appears stale, check the timestamp, PID and warnings in `status.json` against the current session.

</details>

## Choose a context limit

The length button controls the checkpoint limit Antigravity uses to manage conversation context.

| Option | What it does |
| --- | --- |
| Auto max `max` | Requests the highest known limit, skipping native presets marked “Higher usage”. |
| App default `default` | Lets Antigravity choose the limit. This also applies when no reliable limit is available. |
| Fixed values | Offers 256K and 512K where available, plus 768K if the ceiling is higher. Native presets keep their original names. |

The picker remembers each `modelId` independently, including reasoning levels with distinct IDs. A saved value matching the current ceiling displays as Auto max. Lower presets remain selected if still available. Hover to see the target token count and the latest reported limit for this conversation, when available. Custom models are excluded.

### Results on 2.43.1

Across 15 independent short requests, Gemini 4 Neon Low reported a default of 512,000 tokens and accepted 786,432. Claude Sonnet 5.5 Low reported a default of 840,000 and accepted 872,000. Asking for more left both reported limits unchanged.

<details>
<summary><strong>View the checkpoint limits for all 15 requests (tokens)</strong></summary>

| Model or configuration | Reported default | Requested → reported |
| --- | ---: | --- |
| Gemini 4 Neon Low | 512,000 | 256,000 → 256,000 · 786,432 → 786,432 · 983,040 → 786,432 |
| Gemini 4 Carbon Low | — | 786,432 → 786,432 |
| Gemini 4 Hydrogen Low | — | 786,432 → 786,432 |
| Gemini Helium Low | — | 786,432 → 786,432 |
| Orchestrator (Neon) | 512,000 | 786,432 → 786,432 |
| Orchestrator (Carbon) | — | 786,432 → 786,432 |
| Orchestrator (Neon) with Neon XHigh planner and Helium Low executor | — | 786,432 → 786,432 |
| Claude Sonnet 5.5 Low | 840,000 | 872,000 → 872,000 · 934,464 → 872,000 |
| Claude Opus 5.5 Low | — | 872,000 → 872,000 |

A dash means the default was untested. The Neon XHigh and Helium Low pairing covered only the first planning turn. No execution tools ran.

</details>

A separate offline check covered picker options for all 23 entries in the local model menu. The short requests measured client checkpoint limits without filling each context window. **The patch cannot increase the model’s server-side context capacity.**

## Language and fonts

- When native Chinese is active, the patch leaves the main interface and its language selector to Antigravity. It still translates Windows application menus.
- Set interface, code and terminal fonts separately in `%USERPROFILE%\.antigravity\user-enhancements\ui-fonts.json`. Fully restart the app after editing the file.

## Updates and removal

The installer adds a loader to `app.asar` and stores the patch in `%USERPROFILE%\.antigravity\user-enhancements\`. By default it starts a watchdog and attempts to register a Windows logon task to restore the loader after client updates. It leaves `language_server.exe` untouched.

**Full uninstall**　Save your work, quit Antigravity and double-click **`uninstall.bat`** in the extracted folder. Check the path and type `Y` to confirm or press Enter to cancel. The uninstaller removes the loader, watchdog, patch settings and patch backups while preserving conversations and unrelated files.

---

[Contributing](./CONTRIBUTING.md) · [MIT License](./LICENSE)

Independent community project, unaffiliated with Google. Thanks to [antigravity-context-viewer](https://github.com/elviscjn-cjn/antigravity-context-viewer) for inspiration.
