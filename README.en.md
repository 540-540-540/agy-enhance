<div align="center">

# agy-enhance

**Google Antigravity Desktop · Windows**

[![agy-enhance 10.0.1](https://img.shields.io/badge/agy--enhance-10.0.1-2563eb)](https://github.com/540-540-540/agy-enhance/archive/refs/heads/main.zip)
![Antigravity 2.40.0](https://img.shields.io/badge/Antigravity-2.40.0-374151)
[![Windows CI](https://github.com/540-540-540/agy-enhance/actions/workflows/ci.yml/badge.svg)](https://github.com/540-540-540/agy-enhance/actions/workflows/ci.yml)
[![MIT](https://img.shields.io/badge/license-MIT-2563eb)](./LICENSE)

**[Download ZIP](https://github.com/540-540-540/agy-enhance/archive/refs/heads/main.zip)**　·　[Report an issue](https://github.com/540-540-540/agy-enhance/issues/new/choose)　·　[简体中文](./README.md)

</div>

Read menus, permission prompts and quota information in Simplified Chinese. Choose a context window right beside the model picker. **agy-enhance 10.0.1** has been verified on **Antigravity Desktop 2.40.0** for Windows.

![Simplified Chinese interface preview with the language selector under Appearance](./assets/preview-settings-zh.png)

## Install or upgrade

You need **Windows 10 or 11 x64**, the standalone **Antigravity Desktop** app and **Python 3.10+** with `pythonw.exe`. Installation does not require Node.js.

1. [Download the ZIP](https://github.com/540-540-540/agy-enhance/archive/refs/heads/main.zip) and extract the entire archive.
2. Double-click **`install.bat`**. Use the same script to upgrade without uninstalling. If you customized `config.json`, save your rules first. The installer regenerates this file.
3. Launch Antigravity. If it was open, save your work, quit fully, wait a few seconds and reopen it. Reloading the window leaves the main process running.

Open **设置 → 外观 → 界面语言** (Settings → Appearance → Interface language) and choose **English** or **简体中文**. Language changes take effect immediately.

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

Add `--lang en` to start in English. After launching the app, run `python install.py --status`. Look for version `persistent-10.0.1` and health state `healthy`. If the version appears stale, check the timestamp, PID and warnings in `status.json` against the current session.

</details>

## Choose a context window

Click the length button next to the model name below the composer. The available choices depend on the model. For example, you might see **Default · 256K · 512K · 768K**.

Choose **Default** to let the client decide. The picker uses native options when available, then model capabilities and local configuration. It remembers your choice per model family. **The service determines the effective limit.**

A button reading `768K` shows the selected length. In the native usage panel, `72% used` refers to context consumed by this conversation. A quota reading such as `85% left` and the reset timer describe your remaining model allowance. The indicator can be absent in an empty chat.

## Language and fonts

- The translation covers menus, settings, permission prompts, compaction notices and the native context and quota panel. Translation rules skip chat text, code blocks, file paths and terminal output.
- Set interface, code and terminal fonts separately in `%USERPROFILE%\.antigravity\user-enhancements\ui-fonts.json`. Fully restart the app after editing the file.

## Updates and removal

The installer adds a loader to `app.asar` and stores the patch in `%USERPROFILE%\.antigravity\user-enhancements\`. By default it starts a watchdog and attempts to register a Windows logon task to restore the loader after client updates. It leaves `language_server.exe` untouched.

**Full uninstall**　Save your work, quit Antigravity and double-click **`uninstall.bat`** in the extracted folder. Check the path and type `Y` to confirm or press Enter to cancel. The uninstaller removes the loader, watchdog, patch settings and patch backups while preserving conversations and unrelated files.

---

[Contributing](./CONTRIBUTING.md) · [MIT License](./LICENSE)

Independent community project, unaffiliated with Google. Thanks to [antigravity-context-viewer](https://github.com/elviscjn-cjn/antigravity-context-viewer) for inspiration.
