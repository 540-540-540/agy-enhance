#!/usr/bin/env python3
"""Install, inspect or remove Antigravity User Enhancements on Windows."""
from __future__ import annotations

import argparse
import ctypes
from ctypes import wintypes
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import re
import shutil
import stat
import struct
import tempfile
import subprocess
import sys

REPO_ROOT = Path(__file__).resolve().parent
DEFAULT_TARGET_DIR = Path.home() / ".antigravity" / "user-enhancements"
TASK_NAME = "Antigravity Enhancements Watchdog"
MARKER = "// ANTIGRAVITY_USER_ENHANCEMENTS_LOADER_V2"
CORE_FILES = ("bootstrap.cjs", "enhancements.js", "maintain.py", "zh-CN.json")


def load_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8-sig"))


def atomic_write_text(target: Path, content: str) -> None:
    target.parent.mkdir(parents=True, exist_ok=True)
    tmp = target.with_name(f"{target.name}.{os.getpid()}.tmp")
    try:
        tmp.write_text(content, encoding="utf-8", newline="\n")
        os.replace(tmp, target)
    finally:
        tmp.unlink(missing_ok=True)


def is_real_executable(path: Path | None) -> bool:
    if not path or not path.is_file():
        return False
    try:
        # Skip 0-byte Microsoft Store WindowsApps execution alias stubs
        if "windowsapps" in str(path).lower() and path.stat().st_size == 0:
            return False
        return path.stat().st_size > 0
    except OSError:
        return False


def detect_pythonw(explicit: Path | None = None) -> Path | None:
    candidates: list[Path] = []
    if explicit:
        candidates.append(explicit.expanduser())
    exe_path = Path(sys.executable).resolve()
    candidates.append(exe_path.with_name("pythonw.exe"))
    candidates.append(Path(sys.base_prefix) / "pythonw.exe")
    which_pw = shutil.which("pythonw")
    if which_pw:
        candidates.append(Path(which_pw))
    for cand in candidates:
        if is_real_executable(cand):
            return cand.resolve()
    return None


def registry_install_dirs() -> list[Path]:
    if sys.platform != "win32":
        return []
    import winreg

    found: list[Path] = []
    roots = [
        (winreg.HKEY_CURRENT_USER, r"Software\Microsoft\Windows\CurrentVersion\Uninstall"),
        (winreg.HKEY_LOCAL_MACHINE, r"Software\Microsoft\Windows\CurrentVersion\Uninstall"),
        (winreg.HKEY_LOCAL_MACHINE, r"Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall"),
    ]
    for hive, subkey in roots:
        try:
            with winreg.OpenKey(hive, subkey) as parent:
                count = winreg.QueryInfoKey(parent)[0]
                for idx in range(count):
                    try:
                        name = winreg.EnumKey(parent, idx)
                        with winreg.OpenKey(parent, name) as item:
                            display, _ = winreg.QueryValueEx(item, "DisplayName")
                            if "antigravity" not in str(display).lower():
                                continue
                            for field in ("InstallLocation", "DisplayIcon"):
                                try:
                                    val, _ = winreg.QueryValueEx(item, field)
                                    raw = str(val).strip().strip('"').split(",")[0].strip()
                                    if not raw:
                                        continue
                                    p = Path(raw)
                                    found.append(p.parent if p.suffix.lower() == ".exe" else p)
                                except OSError:
                                    pass
                    except OSError:
                        continue
        except OSError:
            continue
    return found


def running_antigravity_dirs() -> list[Path]:
    if sys.platform != "win32":
        return []
    try:
        out = subprocess.run(
            [
                "powershell",
                "-NoProfile",
                "-Command",
                "Get-Process -Name Antigravity -ErrorAction SilentlyContinue | "
                "Select-Object -ExpandProperty Path -Unique",
            ],
            capture_output=True,
            text=True,
            timeout=8,
        )
        dirs = []
        for line in out.stdout.splitlines():
            line = line.strip()
            if line:
                p = Path(line)
                if p.is_file():
                    dirs.append(p.parent)
        return dirs
    except Exception:
        return []


def detect_antigravity_dir(explicit: Path | None = None) -> Path | None:
    candidates: list[Path] = []
    if explicit:
        p = explicit.expanduser()
        if p.name.lower() == "app.asar" and p.parent.name.lower() == "resources":
            candidates.append(p.parent.parent)
        elif p.name.lower() == "antigravity.exe":
            candidates.append(p.parent)
        else:
            candidates.append(p)

    local_app = os.environ.get("LOCALAPPDATA")
    prog_files = os.environ.get("ProgramFiles")
    prog_x86 = os.environ.get("ProgramFiles(x86)")
    for base in (local_app, prog_files, prog_x86):
        if base:
            b = Path(base)
            candidates.extend([b / "Programs" / "antigravity", b / "Programs" / "Antigravity", b / "Antigravity"])

    which_ag = shutil.which("Antigravity") or shutil.which("antigravity")
    if which_ag:
        p = Path(which_ag).resolve()
        candidates.extend([p.parent, p.parent.parent])

    candidates.extend(registry_install_dirs())
    candidates.extend(running_antigravity_dirs())

    seen: set[Path] = set()
    for cand in candidates:
        try:
            resolved = cand.resolve()
        except OSError:
            continue
        if resolved in seen:
            continue
        seen.add(resolved)
        exe = resolved / "Antigravity.exe"
        asar = resolved / "resources" / "app.asar"
        if exe.is_file() and asar.is_file():
            return resolved
    return None


def load_maintain_module(maintain_path: Path):
    spec = importlib.util.spec_from_file_location("ag_maintain", maintain_path)
    if not spec or not spec.loader:
        raise RuntimeError(f"Unable to load {maintain_path}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def inspect_asar(asar_path: Path, maintain_mod) -> dict:
    data = asar_path.read_bytes()
    _, entries = maintain_mod.read_archive(data)
    pkg = json.loads(entries["package.json"][1])
    main_name = pkg.get("main", "dist/main.js")
    main_src = entries[main_name][1].decode("utf-8", errors="replace")
    return {
        "name": pkg.get("name"),
        "version": pkg.get("version"),
        "main": main_name,
        "hooked": MARKER in main_src,
    }


def unhook_asar_in_place(data: bytes, maintain_mod, loader: Path) -> bytes | None:
    """Losslessly strip the 1-line loader hook and recompute SHA256 if original backup is unavailable."""
    header, entries = maintain_mod.read_archive(data)
    pkg = json.loads(entries["package.json"][1])
    main = pkg.get("main")
    if not main or main not in entries:
        raise ValueError("Unsupported ASAR main entry")
    original_main = entries[main][1].decode("utf-8")
    hook = (MARKER + '\ntry { require(' + json.dumps(str(loader), ensure_ascii=True)
            + ')(require("electron-updater").autoUpdater); } catch (error) { console.error("[Antigravity enhancements]", error); }\n')
    if original_main.count(hook) != 1:
        raise ValueError("无法确认加载入口属于当前补丁，已保留文件。")
    cleaned = original_main.replace(hook, "", 1).encode("utf-8")
    payload = bytearray()
    for name, (entry, content) in sorted(entries.items(), key=lambda pair: int(pair[1][0]["offset"])):
        if name == main:
            content = cleaned
        entry["offset"] = str(len(payload))
        entry["size"] = len(content)
        if name == main and "integrity" in entry:
            block = entry["integrity"].get("blockSize", 4194304)
            entry["integrity"] = {
                "algorithm": "SHA256",
                "hash": hashlib.sha256(content).hexdigest(),
                "blockSize": block,
                "blocks": [hashlib.sha256(content[i : i + block]).hexdigest() for i in range(0, len(content), block)],
            }
        payload.extend(content)
    raw = json.dumps(header, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    padding = bytes((-len(raw)) % 4)
    pickle = struct.pack("<II", 4 + len(raw) + len(padding), len(raw)) + raw + padding
    return struct.pack("<II", 4, len(pickle)) + pickle + payload


def scheduled_task_installed() -> bool:
    r = subprocess.run(
        ["schtasks", "/Query", "/TN", TASK_NAME],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    return r.returncode == 0


def register_scheduled_task(pythonw: Path, maintain_py: Path) -> tuple[bool, str]:
    # Re-creating a working logon task can fail in an unelevated upgrade.
    # Match the executable, arguments and owner, not just the task name.
    probe = r"""
    $ErrorActionPreference = 'Stop'
    $t = Get-ScheduledTask -TaskName $env:AGY_CHECK_TASK -TaskPath '\'
    $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
    $me = @($identity.Name, $identity.User.Value)
    if ($identity.Name -eq "$env:COMPUTERNAME\$env:USERNAME") { $me += $env:USERNAME }
    $triggers = @($t.Triggers | Where-Object {
        $_.CimClass.CimClassName -eq 'MSFT_TaskLogonTrigger' -and $_.Enabled -and
        (!$_.UserId -or $_.UserId -in $me)
    })
    if ($t.Settings.Enabled -and $triggers.Count -gt 0 -and
        $t.Principal.UserId -in $me -and $t.Principal.RunLevel -eq 'Limited' -and
        $t.Actions.Count -eq 1 -and $t.Actions[0].Execute -eq $env:AGY_CHECK_EXE -and
        $t.Actions[0].Arguments -eq $env:AGY_CHECK_ARGS) { 'match' }
    """
    if scheduled_task_installed():
        current = subprocess.run(
            ["powershell", "-NoProfile", "-NonInteractive", "-Command", probe],
            capture_output=True, env={**os.environ, "AGY_CHECK_TASK": TASK_NAME,
                "AGY_CHECK_EXE": str(pythonw), "AGY_CHECK_ARGS": f'"{maintain_py}" --watch'},
        )
        if current.returncode == 0 and current.stdout.strip() == b"match":
            return True, "already configured"
    cmd_str = f'"{pythonw}" "{maintain_py}" --watch'
    r = subprocess.run(
        ["schtasks", "/Create", "/F", "/SC", "ONLOGON", "/RL", "LIMITED", "/TN", TASK_NAME, "/TR", cmd_str],
        capture_output=True,
        text=True,
    )
    if r.returncode == 0:
        return True, "registered"
    return False, (r.stderr or r.stdout).strip()


def remove_scheduled_task() -> bool:
    if not scheduled_task_installed():
        return False
    r = subprocess.run(["schtasks", "/Delete", "/F", "/TN", TASK_NAME], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return r.returncode == 0


def stop_watchdog_processes(target_dir: Path) -> int:
    maintain_target = str((target_dir / "maintain.py").resolve()).lower().replace("'", "''")
    ps = (
        "$target = '" + maintain_target + "'; "
        "$ErrorActionPreference = 'Stop'; "
        r"""$pattern = '^\s*(?:"[^"]+"|\S+)\s+"?' + [regex]::Escape($target) + '"?\s+--watch\s*$'; """
        "$procs = Get-CimInstance Win32_Process -Filter \"Name = 'pythonw.exe' or Name = 'python.exe'\" "
        "| Where-Object { $_.CommandLine -match $pattern }; "
        "$count = 0; foreach ($p in $procs) { Stop-Process -Id $p.ProcessId -Force -ErrorAction Stop; $count++ }; "
        "Write-Output $count"
    )
    r = subprocess.run(["powershell", "-NoProfile", "-Command", ps], capture_output=True, timeout=15, check=True)
    return int(r.stdout.strip())


def start_watchdog_daemon(pythonw: Path, maintain_py: Path) -> None:
    subprocess.Popen(
        [str(pythonw), str(maintain_py), "--watch"],
        creationflags=subprocess.DETACHED_PROCESS | subprocess.CREATE_NEW_PROCESS_GROUP | subprocess.CREATE_NO_WINDOW,
        close_fds=True,
    )


def collect_environment(args) -> dict:
    if sys.platform != "win32":
        return {"ok": False, "error": f"Unsupported OS: {sys.platform}. This package targets Windows 10/11 (x64)."}
    if sys.version_info < (3, 10):
        return {"ok": False, "python": sys.executable, "pythonVersion": sys.version.split()[0],
                "error": "请使用 Python 3.10 或更高版本（含 pythonw.exe）。"}

    maintain_src = REPO_ROOT / "maintain.py"
    if not maintain_src.is_file():
        maintain_src = args.target_dir / "maintain.py"
    maintain_mod = load_maintain_module(maintain_src)

    app_dir = detect_antigravity_dir(args.app_dir)
    pythonw = detect_pythonw(args.pythonw)
    running = maintain_mod.app_running(maintain_mod.process_names())

    asar_info = None
    if app_dir:
        try:
            asar_info = inspect_asar(app_dir / "resources" / "app.asar", maintain_mod)
        except Exception as exc:
            asar_info = {"error": str(exc)}

    target = args.target_dir.expanduser().resolve()
    status_file = target / "status.json"
    live_status = None
    if status_file.is_file():
        try:
            live_status = load_json(status_file)
        except Exception:
            live_status = None

    return {
        "ok": bool(app_dir and pythonw and asar_info and not asar_info.get("error")),
        "platform": sys.platform,
        "python": sys.executable,
        "pythonVersion": sys.version.split()[0],
        "pythonw": str(pythonw) if pythonw else None,
        "antigravityDir": str(app_dir) if app_dir else None,
        "appAsar": str(app_dir / "resources" / "app.asar") if app_dir else None,
        "antigravityExe": str(app_dir / "Antigravity.exe") if app_dir else None,
        "asar": asar_info,
        "antigravityRunning": running,
        "targetDir": str(target),
        "targetInstalled": (target / "enhancements.js").is_file() and (target / "bootstrap.cjs").is_file(),
        "scheduledTask": scheduled_task_installed(),
        "runtimeHealth": live_status.get("health") if isinstance(live_status, dict) else None,
        "enhancementVersion": live_status.get("enhancementVersion") if isinstance(live_status, dict) else None,
    }


def do_install(args) -> int:
    env = collect_environment(args)
    if not env["ok"]:
        print(json.dumps({"ok": False, "stage": "precheck", "details": env}, ensure_ascii=False, indent=2))
        return 1

    target = Path(env["targetDir"])
    repo_resolved = REPO_ROOT.resolve()
    target.mkdir(parents=True, exist_ok=True)
    (target / "tests").mkdir(parents=True, exist_ok=True)

    # Stop any older running watchdog from target so updated maintain.py takes the mutex cleanly
    stopped_old = stop_watchdog_processes(target)

    if repo_resolved != target:
        for name in CORE_FILES:
            shutil.copy2(REPO_ROOT / name, target / name)
        if (REPO_ROOT / "tests" / "verify.cjs").is_file():
            shutil.copy2(REPO_ROOT / "tests" / "verify.cjs", target / "tests" / "verify.cjs")

    # Build config.json from template + detected paths
    template_cfg = load_json(REPO_ROOT / "config.example.json")
    cfg = {
        "app": env["appAsar"],
        "pythonw": env["pythonw"],
        "exe": env["antigravityExe"],
        "contextDefaults": template_cfg["contextDefaults"],
    }
    atomic_write_text(target / "config.json", json.dumps(cfg, ensure_ascii=False, indent=2) + "\n")

    # Write ui-fonts.json (keep user customizations unless --reset-fonts or missing)
    fonts_target = target / "ui-fonts.json"
    if args.reset_fonts or not fonts_target.is_file():
        fonts_default = load_json(REPO_ROOT / "ui-fonts.default.json")
        atomic_write_text(fonts_target, json.dumps(fonts_default, ensure_ascii=False, indent=2) + "\n")

    # Preserve per-model and legacy preferences unless explicitly reset.
    prefs_target = target / "preferences.json"
    default_prefs = load_json(REPO_ROOT / "preferences.default.json")
    prefs = default_prefs
    if not args.reset_preferences and prefs_target.is_file():
        try:
            existing = load_json(prefs_target)
            if isinstance(existing, dict) and isinstance(existing.get("contextWindows"), dict):
                merged_windows = {**default_prefs["contextWindows"], **existing["contextWindows"]}
                prefs = {
                    "language": existing.get("language", default_prefs["language"]),
                    "contextWindows": merged_windows,
                }
        except Exception:
            pass
    if args.lang:
        prefs["language"] = args.lang
    atomic_write_text(prefs_target, json.dumps(prefs, ensure_ascii=False, indent=2) + "\n")

    # Remove stale compatibility notice if present
    (target / "compatibility-notice.json").unlink(missing_ok=True)

    # Load deployed maintain.py and patch ASAR if Antigravity is closed
    deployed_maintain = load_maintain_module(target / "maintain.py")
    repair_result = deployed_maintain.repair(cfg)
    after_asar = inspect_asar(Path(cfg["app"]), deployed_maintain)

    task_ok, task_note = (False, "skipped")
    if not args.no_task:
        task_ok, task_note = register_scheduled_task(Path(cfg["pythonw"]), target / "maintain.py")

    if not args.no_watchdog:
        start_watchdog_daemon(Path(cfg["pythonw"]), target / "maintain.py")

    if after_asar["hooked"] and not repair_result.get("pending"):
        asar_state = "patched_ready"
        next_step = "加载入口已就绪。启动 Antigravity 后运行 python install.py --status 检查运行状态。"
    elif after_asar["hooked"] and env["antigravityRunning"]:
        asar_state = "already_hooked_reload_needed"
        next_step = "补丁文件已更新。请保存工作，完全退出并重开 Antigravity，加载新版补丁。"
    else:
        asar_state = "staged_auto_patch_on_close"
        next_step = "补丁文件已部署。请保存工作并完全退出 Antigravity。"
        next_step += (
            "本次未启动守护进程，请在客户端关闭时重新运行安装命令。"
            if args.no_watchdog else
            "等待守护进程添加加载入口，运行 python install.py --status 确认 asar.hooked 为 true 后再打开客户端。"
        )

    summary = {
        "ok": True,
        "action": "install",
        "targetDir": str(target),
        "antigravityVersion": after_asar["version"],
        "asarHooked": after_asar["hooked"],
        "asarState": asar_state,
        "repairResult": repair_result,
        "restartedWatchdog": stopped_old,
        "scheduledTask": {"enabled": task_ok, "note": task_note},
        "message": next_step,
    }
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    return 0


def is_link(path: Path) -> bool:
    return path.is_symlink() or bool(getattr(path.lstat(), "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT)


def clean_patch_files(target: Path) -> None:
    """Only remove known installation artifacts. Never follow a junction or delete a tree."""
    def clean(folder: Path, names) -> None:
        for name in names:
            path = folder / name
            if path.is_file() and not is_link(path):
                path.unlink()

    def child_dirs(folder: Path) -> list[Path]:
        return [p for p in folder.iterdir() if p.is_dir() and not is_link(p)]

    def remove_empty(folder: Path) -> None:
        if not any(folder.iterdir()):
            folder.rmdir()

    def clean_code(folder: Path) -> None:
        for child in child_dirs(folder):
            if child.name == "tests":
                clean(child, ["verify.cjs"])
                remove_empty(child)
            elif child.name == "__pycache__":
                clean(child, [p.name for p in child.glob("maintain.cpython-*.pyc")
                              if re.fullmatch(r"maintain\.cpython-\d+(\.opt-\d+)?\.pyc", p.name)])
                remove_empty(child)
        clean(folder, [name for name in CORE_FILES if name != "bootstrap.cjs"])
        clean(folder, ["bootstrap.cjs"])

    for folder in child_dirs(target):
        if folder.name != "backups":
            continue
        for saved in child_dirs(folder):
            if re.fullmatch(r"(?:persistent-\d+\.\d+\.\d+-before-[\w.-]+|before-\d+\.\d+\.\d+-\d+(?:-\d+)?)", saved.name):
                clean_code(saved)
                remove_empty(saved)
        clean(folder, [p.name for p in folder.iterdir()
                       if re.fullmatch(r"app-\d+(?:\.\d+){1,3}(?:[-+][\w.-]+)?\.original\.asar", p.name)])
        remove_empty(folder)
    clean(target, ["runtime.log", "maintenance.log", "maintenance.lock", "status.json",
                   "compatibility-notice.json", "ui-fonts.json", "preferences.json"])
    clean_code(target)
    clean(target, ["config.json"])
    remove_empty(target)


def remove_patch_preference() -> None:
    storage = Path(os.environ["APPDATA"]) / "Antigravity" / "app_storage.json"
    if not storage.is_file():
        return
    if is_link(storage) or is_link(storage.parent):
        raise ValueError("用户存储路径是链接，已停止清理。")
    original = storage.read_bytes()
    data = json.loads(original)
    key = "codex.antigravity.enhancementPreferences"
    if not isinstance(data, dict) or key not in data:
        return
    del data[key]
    if storage.read_bytes() != original:
        raise ValueError("客户端设置正在变化，已停止清理。")
    atomic_write_text(storage, json.dumps(data, ensure_ascii=True, allow_nan=False))


def do_uninstall(args) -> int:
    target = args.target_dir.expanduser().absolute()
    try:
        if not target.is_dir() or any(is_link(p) for p in (target, *target.parents)):
            raise ValueError("补丁目录不存在或路径包含链接。")
        # The installer stores long Windows paths, even when the caller used an 8.3 alias.
        target = target.resolve()
        if target == REPO_ROOT.resolve():
            raise ValueError("不能将源码目录作为卸载目标。")
        cfg_file = target / "config.json"
        if (not cfg_file.is_file() or is_link(cfg_file) or not (target / "bootstrap.cjs").is_file()
                or is_link(target / "bootstrap.cjs")):
            raise ValueError("无法确认补丁目录，已停止卸载。")
        app = Path(load_json(cfg_file)["app"])
        if (not app.is_absolute() or not app.is_file() or app.name != "app.asar"
                or app.parent.name != "resources" or is_link(app)):
            raise ValueError("找不到原安装位置的 app.asar，已保留补丁文件。")
        if args.app_dir and detect_antigravity_dir(args.app_dir) != app.parent.parent:
            raise ValueError("指定客户端与补丁配置不匹配。")
        maintain = load_maintain_module(REPO_ROOT / "maintain.py")
        if maintain.app_running(maintain.process_names()):
            raise ValueError("请先保存工作并完全退出 Antigravity。")
        info = inspect_asar(app, maintain)
        version = info["version"]
        if info["name"] != "antigravity" or not re.fullmatch(maintain.VERSION_PATTERN, version):
            raise ValueError("无法确认客户端版本。")
        restored_from = "already_clean"
        if info["hooked"]:
            current = app.read_bytes()
            backup = target / "backups" / f"app-{version}.original.asar"
            restored = None
            if backup.is_file() and not is_link(backup.parent) and not is_link(backup):
                candidate = backup.read_bytes()
                # Only replace the whole archive if the patch explains every difference.
                if maintain.build_archive(candidate, target / "bootstrap.cjs")[0] == current:
                    restored = candidate
                    restored_from = str(backup)
            if restored is None:
                restored = unhook_asar_in_place(current, maintain, target / "bootstrap.cjs")
                if not restored:
                    raise ValueError("未能移除加载入口。")
                restored_from = "surgical_unhook"

        stopped = stop_watchdog_processes(target)
        task_removed = remove_scheduled_task()
        if scheduled_task_installed():
            raise ValueError("未能移除守护计划任务，请检查任务权限。")
        if info["hooked"]:
            with tempfile.NamedTemporaryFile(dir=app.parent, prefix="agy-", suffix=".restoring", delete=False) as f:
                tmp = Path(f.name)
            try:
                tmp.write_bytes(restored)
                if inspect_asar(tmp, maintain) != {**info, "hooked": False}:
                    raise ValueError("还原文件校验失败。")
                if maintain.app_running(maintain.process_names()) or app.read_bytes() != current:
                    raise ValueError("客户端已重新打开或文件已变动，停止还原。")
                os.replace(tmp, app)
            finally:
                tmp.unlink(missing_ok=True)
        if inspect_asar(app, maintain) != {**info, "hooked": False} or maintain.app_running(maintain.process_names()):
            raise ValueError("无法确认客户端已还原并退出，停止清理。")
        if args.purge:
            remove_patch_preference()
            clean_patch_files(target)
    except (OSError, ValueError, KeyError, TypeError, subprocess.SubprocessError, struct.error) as exc:
        print(json.dumps({"ok": False, "action": "uninstall", "error": str(exc)}, ensure_ascii=False))
        return 1

    print(json.dumps({
        "ok": True, "action": "uninstall", "asarPath": str(app), "restoredFrom": restored_from,
        "stoppedWatchdogs": stopped, "removedScheduledTask": task_removed,
        "purgedTargetDir": not target.exists(),
        "message": "已卸载并清理已识别的补丁文件、备份和客户端中的补丁偏好项。" if args.purge else "已移除加载入口和守护，保留增强目录。",
    }, ensure_ascii=False, indent=2))
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Antigravity 桌面版增强补丁安装、诊断与卸载（Windows，Python 3.10+）"
    )
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true", help="检查 Python、客户端和补丁路径，预检结果见 JSON 中的 ok")
    mode.add_argument("--install", action="store_true", help="安装或升级补丁，默认启动守护进程并尝试注册登录任务")
    mode.add_argument("--status", action="store_true", help="查看加载入口和最近一次运行状态快照")
    mode.add_argument("--uninstall", action="store_true", help="停止守护并移除 app.asar 中的加载入口，默认保留补丁目录")

    parser.add_argument("--yes", "-y", action="store_true", help="跳过完全卸载的确认提示")
    parser.add_argument("--app-dir", type=Path, help="手动指定 Antigravity 安装目录（自动探测失败时使用）")
    parser.add_argument(
        "--target-dir",
        type=Path,
        default=DEFAULT_TARGET_DIR,
        help=f"补丁运行目录（默认：{DEFAULT_TARGET_DIR}）",
    )
    parser.add_argument("--pythonw", type=Path, help="手动指定 pythonw.exe 路径")
    parser.add_argument("--lang", choices=["zh-CN", "en"], help="设置补丁语言偏好，客户端原生语言设置优先")
    parser.add_argument("--no-task", action="store_true", help="跳过本次登录任务注册，保留已有任务")
    parser.add_argument("--no-watchdog", action="store_true", help="本次安装后不立即启动守护进程")
    parser.add_argument("--reset-fonts", action="store_true", help="重置 ui-fonts.json 为默认字体配置")
    parser.add_argument("--reset-preferences", action="store_true", help="用默认模板重写 preferences.json，保留客户端存储的偏好")
    parser.add_argument("--purge", action="store_true", help="与 --uninstall 合用，验证后清理已识别的补丁文件、备份和客户端中的补丁偏好项")

    args = parser.parse_args()
    if args.check or args.status or (not args.install and not args.uninstall):
        if not args.check and not args.status and not args.yes and sys.stdin.isatty():
            env = collect_environment(args)
            print(json.dumps(env, ensure_ascii=False, indent=2))
            ans = input("\n是否立即安装 / 更新 Antigravity 增强补丁？[Y/n]: ").strip().lower()
            if ans in ("", "y", "yes"):
                return do_install(args)
            return 0
        print(json.dumps(collect_environment(args), ensure_ascii=False, indent=2))
        return 0

    if args.install:
        return do_install(args)
    if args.uninstall:
        if args.purge and not args.yes:
            print("完全卸载将移除加载入口、后台守护和登录任务，清理已识别的补丁文件、备份和客户端中的补丁偏好项。保留聊天记录和无关文件。")
            print("补丁目录", args.target_dir.expanduser().absolute())
            if not sys.stdin.isatty() or input("确认完全卸载？[y/N] ").strip().lower() != "y":
                print("已取消，未进行任何更改。")
                return 1
        return do_uninstall(args)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
