[Home](../README.en.md)　/　**Setup and troubleshooting**　/　[Test results](./checkpoints.md#english)　/　[简体中文](./setup.md)

# Setup and troubleshooting

This guide covers the standalone Antigravity Desktop app on **Windows 10 or 11 x64**. If you only want a Chinese interface, try the [built-in language setting](#fonts-and-language) first. It works without this patch.

[Before upgrading](#before-upgrading) · [Installation](#installation) · [Verification](#verify-the-running-app) · [Context limits](#context-limits) · [Fonts](#fonts-and-language) · [Uninstall](#disable-or-uninstall)

## Before upgrading

[Download the main branch ZIP](https://github.com/540-540-540/agy-enhance/archive/refs/heads/main.zip) and extract it into a separate folder outside the application and patch directories. Install **Python 3.10+**, including `pythonw.exe`. You can upgrade directly without uninstalling.

Back up any custom files outside the patch directory, which defaults to `%USERPROFILE%\.antigravity\user-enhancements\`.

| File | What happens on upgrade |
| --- | --- |
| `config.json` | Regenerated from the template. Merge your custom `contextDefaults` rules back in, keeping the newly detected paths. |
| `preferences.json` | Valid preferences are kept by default. The app also stores choices. Use the menu beside the model name to change them. |
| `ui-fonts.json` | Existing fonts are kept by default. |
| `status.json` | A snapshot of the last running window. Do not post this file publicly. |

## Installation

1. Save your work. If Antigravity runs in the background, quit it from the Windows system tray. Closing the window alone can leave it running.
2. Double-click **`install.bat`** in the extracted folder, or use PowerShell below to check the paths first.
3. Read `asarState` in the installer output and follow the appropriate step.

| `asarState` | Next step |
| --- | --- |
| `patched_ready` | Launch the app. |
| `already_hooked_reload_needed` | Fully quit and reopen Antigravity. Reloading a window leaves the previous main process running. |
| `staged_auto_patch_on_close` | Quit and wait for the watchdog. Confirm `asar.hooked` is `true` with `python install.py --status` before reopening. Without an active watchdog, rerun the installer with the app closed. |

<details>
<summary><strong>PowerShell, custom paths and installer options</strong></summary>

Run commands in the extracted folder containing `install.py`.

```powershell
python --version
python install.py --check
```

Check that `ok` is `true` and review `antigravityDir`, `asar.version` and `pythonw`. To override detection, pass `--app-dir "D:\Apps\Antigravity"` or `--pythonw "D:\Python311\pythonw.exe"` to both the check and install commands. Keep custom paths consistent across later checks. If you set `--target-dir`, use that same directory when uninstalling.

```powershell
python install.py --install --yes
```

The installer backs up and modifies `resources/app.asar`. It stores patch files outside the application and leaves `language_server.exe` untouched. It starts a watchdog and tries to register or reuse the Windows logon task `Antigravity Enhancements Watchdog`. The watchdog tries to restore the loader after updates. Changes to app internals may require a patch update.

- `--no-task` skips registration for this install. It does not remove an existing task.
- `--no-watchdog` skips starting the watchdog at the end of installation. Launching the app may still start it.
- `--reset-fonts` restores the font template. `--reset-preferences` rewrites the external file only. The app may retain older preferences.

</details>

## Verify the running app

Launch Antigravity, open a chat and wait for the model list to load. Check the status from the extracted folder.

```powershell
python install.py --status
```

| Check | Expected result |
| --- | --- |
| Installation | Both `targetInstalled` and `asar.hooked` are `true`. |
| Running window | `antigravityRunning` is `true`. The `enhancementVersion` is `persistent-` followed by the [package version](../package.json), and `runtimeHealth.state` is `healthy`. |
| Model picker | Open the length menu beside the model. You can verify the controls without sending a message. |
| Logon task | The `scheduledTask` boolean in status output means the task exists. Check `scheduledTask.enabled` and `note` in the install output for registration details. |

**Still seeing an older version?** The `ok` field only confirms the environment check. Compare `time`, `pid`, `appVersion` and `warnings` in `status.json` with the current session. If `asar.hooked` is false, fully quit and reinstall. Keep your backup and [report a redacted issue](https://github.com/540-540-540/agy-enhance/issues/new/choose) if it still fails.

## Context limits

The selected target applies to the next request. Switching settings cannot restore previously compacted history.

- **Auto max** picks the highest numeric native preset that is not marked for higher usage. When there are no native presets, the patch estimates a target from model capabilities. A lower reported ceiling can narrow future choices.
- **App default** leaves the decision to Antigravity. While the model catalog loads, you may see only this option. Custom model requests are excluded. Bring-your-own-key configurations have not been tested.
- **Fixed presets** retain native labels when available. Otherwise, the menu lists 256K, 512K and 768K below the ceiling. Distinct model IDs retain separate choices, including reasoning levels with different IDs.

Hover to compare the target with the most recent report in this conversation. Immediately after a switch, the report may refer to the preceding request. [See exact token counts and higher-request tests](./checkpoints.md#english).

## Fonts and language

**Missing the old language picker?** Press `Ctrl + ,`, then choose **Preferences → Appearance → Language → Chinese (Simplified)**. With native Chinese active, the app handles the main interface. The patch still translates Windows menus.

**Fonts not changing?** Edit `ui-fonts.json` in the patch directory, save and fully restart the app. List installed fonts in order of preference. The [default template](../ui-fonts.default.json) is a starting point. This example adds CJK fallbacks for code and terminal text.

```json
{
  "textFontFamily": "PingFang SC, Microsoft YaHei UI",
  "codeFontFamily": "SF Mono, Cascadia Mono, Consolas, PingFang SC",
  "terminalFontFamily": "SF Mono, Cascadia Mono, Consolas, Microsoft YaHei UI"
}
```

**Seeing a button to view the original response?** The patch can collapse some repeated drafts in Gemini responses. Use that button to compare the original. It does not rewrite the stored conversation.

## Disable or uninstall

Save your work, quit Antigravity completely and choose one option.

| Goal | Action | Result |
| --- | --- | --- |
| Disable and keep preferences | `python install.py --uninstall` | Removes the loader, logon task and watchdog while keeping the patch directory. |
| Uninstall and clean up | Double-click `uninstall.bat` or run `python install.py --uninstall --purge` | Check the directory and type `Y`. Press Enter to cancel. Chats and unrelated files are preserved. |

Cleanup verifies loader removal before removing recognized patch files, backups and the patch preference entry in the app’s storage. It does not erase the entire browser profile, so local storage can retain previous values. Keep any custom files you need outside the patch directory.

Run `python install.py --status`. Both `asar.hooked` and `scheduledTask` should be `false`. After cleanup, `targetInstalled` should also be `false`. If verification fails, keep the patch directory intact.
