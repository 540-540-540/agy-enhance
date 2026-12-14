# agy-enhance

[简体中文](./README.md) · **English** · [Changelog](./CHANGELOG.md) · [Report an issue](https://github.com/540-540-540/agy-enhance/issues/new/choose)

Use **Google Antigravity Desktop for Windows** in Simplified Chinese, choose a context window beside the model picker and read usage in the native quota panel.

[![Windows CI](https://github.com/540-540-540/agy-enhance/actions/workflows/ci.yml/badge.svg)](https://github.com/540-540-540/agy-enhance/actions/workflows/ci.yml)
[![MIT](https://img.shields.io/badge/license-MIT-2563eb)](./LICENSE)

**[Download ZIP](https://github.com/540-540-540/agy-enhance/archive/refs/heads/main.zip)** (main branch) · [AI setup instructions](./AGENTS.md) · [Contributing](./CONTRIBUTING.md)

> **Antigravity 2.40.0** moved the Hub to local HTTP. If the Chinese UI and context selector disappeared together, install **10.0.1**, fully quit Antigravity, then reopen it. Reloading a window leaves the old loader running.

![Context window selector and native Context and Quota panel](./assets/preview-context.png)

## Install or upgrade

Use the standalone desktop app on Windows 10 or 11 x64. Install Python 3.10+ with `pythonw.exe`. Node.js 18+ is only needed for tests.

1. Extract the entire ZIP and open the folder containing `install.py`. If you customized `config.json`, back it up first. Upgrades regenerate this file.
2. Double-click **`install.bat`** or run the commands below in PowerShell. The installer normally retains custom fonts and valid language and context preferences.
3. If Antigravity is running, save your work, quit fully, wait a few seconds and reopen it. Switch languages under **Settings → Appearance**. Use `--lang en` on the install command to start in English.

```powershell
python install.py --check
python install.py --install --yes
```

To use a local coding assistant, give it this prompt.

```text
Download https://github.com/540-540-540/agy-enhance, follow AGENTS.md, check my environment, preserve my settings, install or upgrade and verify the running app. Do not force-quit the client.
```

## What changes

- **Language** covers menus, settings, permission prompts and the native context and quota panel. Translation rules skip chat text, code and terminals.
- **Context** choices are saved by model family. The picker uses model metadata and fallback rules. The service determines the effective limit.
- **Thinking effort** is native to 2.40. Where available, turn off **Settings → Models → Guided model selection** to choose a level manually. The enhancement only intervenes when the client hides the picker. Options depend on the model.
- **Fonts** can be set separately for the interface, code and terminal in `ui-fonts.json`. Fully restart the app after editing.

<details>
<summary>Preview the language setting</summary>

![Language selector in Appearance](./assets/preview-settings-zh.png)

</details>

The installer backs up `resources/app.asar`, adds a loader to its `dist/main.js` and stores the enhancements in `%USERPROFILE%\.antigravity\user-enhancements\`. By default it starts a watchdog and attempts to register a Windows logon task to restore the loader after updates. It leaves `language_server.exe` untouched.

## Verify or uninstall

After starting the app, run `python install.py --status`. Check that `antigravityRunning`, `targetInstalled` and `asar.hooked` are true, `enhancementVersion` is `persistent-10.0.1` and `runtimeHealth.state` is `healthy`. If the version looks stale, compare the time and PID in `status.json` with the current session and check `warnings`.

To uninstall while keeping settings, fully quit Antigravity and run `python install.py --uninstall --yes`. Run the status command again and confirm `asar.hooked` is false. **`--purge` deletes the entire target directory**, including preferences and backups.

Before [reporting a problem](https://github.com/540-540-540/agy-enhance/issues/new/choose), remove credentials, personal paths, conversations and account details. Share only the relevant error.

Independent community project, unaffiliated with Google. No official client files are distributed. Thanks to [antigravity-context-viewer](https://github.com/elviscjn-cjn/antigravity-context-viewer) for inspiration. [MIT License](./LICENSE).
