#!/usr/bin/env python3
"""Cross-machine installer, status inspector, and lossless uninstaller for Antigravity User Enhancements."""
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
import struct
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


def unhook_asar_in_place(data: bytes, maintain_mod) -> bytes | None:
    """Losslessly strip the 1-line loader hook and recompute SHA256 if original backup is unavailable."""
    header, entries = maintain_mod.read_archive(data)
    pkg = json.loads(entries["package.json"][1])
    main = pkg.get("main")
    if not main or main not in entries:
        raise ValueError("Unsupported ASAR main entry")
    original_main = entries[main][1].decode("utf-8")
    if MARKER not in original_main:
        return None
    cleaned = re.sub(
        r"// ANTIGRAVITY_USER_ENHANCEMENTS_LOADER_V2\n[^\n]+\n",
        "",
        original_main,
        count=1,
    ).encode("utf-8")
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
    r = subprocess.run(["schtasks", "/Delete", "/F", "/TN", TASK_NAME], capture_output=True, text=True)
    return r.returncode == 0


def stop_watchdog_processes(target_dir: Path) -> int:
    maintain_target = str((target_dir / "maintain.py").resolve()).lower().replace("'", "''")
    ps = (
        "$target = '" + maintain_target + "'; "
        "$procs = Get-CimInstance Win32_Process -Filter \"Name = 'pythonw.exe' or Name = 'python.exe'\" "
        "| Where-Object { $_.CommandLine -and $_.CommandLine.ToLower().Contains($target) -and $_.CommandLine.Contains('--watch') }; "
        "$count = 0; foreach ($p in $procs) { Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue; $count++ }; "
        "Write-Output $count"
    )
    try:
        r = subprocess.run(["powershell", "-NoProfile", "-Command", ps], capture_output=True, text=True, timeout=10)
        return int((r.stdout.strip().splitlines() or ["0"])[-1])
    except Exception:
        return 0


def start_watchdog_daemon(pythonw: Path, maintain_py: Path) -> None:
    subprocess.Popen(
        [str(pythonw), str(maintain_py), "--watch"],
        creationflags=subprocess.DETACHED_PROCESS | subprocess.CREATE_NEW_PROCESS_GROUP | subprocess.CREATE_NO_WINDOW,
        close_fds=True,
    )


def collect_environment(args) -> dict:
    if sys.platform != "win32":
        return {"ok": False, "error": f"Unsupported OS: {sys.platform}. This package targets Windows 10/11 (x64)."}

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

    # Write preferences.json (keep existing valid family prefs unless --reset-preferences or missing)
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
        next_step = "安装已完成！直接启动（或重启一次）Antigravity 即可生效。"
    elif after_asar["hooked"] and env["antigravityRunning"]:
        asar_state = "already_hooked_reload_needed"
        next_step = "增强文件已热更新至最新版本！请完全退出 Antigravity 再重新打开，使主进程读取新版加载器。"
    else:
        asar_state = "staged_auto_patch_on_close"
        next_step = (
            "检测到 Antigravity 当前正在运行，为保护你正在进行的会话未强制杀进程。"
            "所有文件与后台守护已就绪：只需正常关闭一次 Antigravity，后台守护会在 2 秒内自动完成注入，再重新打开即可生效！"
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


def do_uninstall(args) -> int:
    target = args.target_dir.expanduser().resolve()
    cfg_file = target / "config.json"
    app_dir = detect_antigravity_dir(args.app_dir)
    asar_path = None
    if cfg_file.is_file():
        try:
            asar_path = Path(load_json(cfg_file)["app"])
        except Exception:
            pass
    if (not asar_path or not asar_path.is_file()) and app_dir:
        asar_path = app_dir / "resources" / "app.asar"

    maintain_src = target / "maintain.py" if (target / "maintain.py").is_file() else (REPO_ROOT / "maintain.py")
    maintain_mod = load_maintain_module(maintain_src)

    if maintain_mod.app_running(maintain_mod.process_names()):
        print(
            json.dumps(
                {
                    "ok": False,
                    "error": "Antigravity 正在运行中。请先关闭所有 Antigravity 窗口后再执行卸载还原，以免破坏运行中的 app.asar。",
                },
                ensure_ascii=False,
                indent=2,
            )
        )
        return 1

    stopped = stop_watchdog_processes(target)
    task_removed = remove_scheduled_task()

    restored_from = "already_clean"
    if asar_path and asar_path.is_file():
        info = inspect_asar(asar_path, maintain_mod)
        if info["hooked"]:
            backup = target / "backups" / f"app-{info['version']}.original.asar"
            if backup.is_file():
                b_info = inspect_asar(backup, maintain_mod)
                if b_info["name"] == "antigravity" and not b_info["hooked"]:
                    tmp = asar_path.with_name("app.asar.restoring")
                    shutil.copy2(backup, tmp)
                    os.replace(tmp, asar_path)
                    restored_from = str(backup)
            if restored_from == "already_clean":
                unhooked = unhook_asar_in_place(asar_path.read_bytes(), maintain_mod)
                if unhooked:
                    tmp = asar_path.with_name("app.asar.restoring")
                    tmp.write_bytes(unhooked)
                    os.replace(tmp, asar_path)
                    restored_from = "surgical_unhook"

    purged = False
    if args.purge and target.is_dir() and target != REPO_ROOT.resolve():
        shutil.rmtree(target, ignore_errors=True)
        purged = not target.exists()

    print(
        json.dumps(
            {
                "ok": True,
                "action": "uninstall",
                "asarPath": str(asar_path) if asar_path else None,
                "restoredFrom": restored_from,
                "stoppedWatchdogs": stopped,
                "removedScheduledTask": task_removed,
                "purgedTargetDir": purged,
                "message": "已无损还原官方原版 app.asar 并停止后台守护进程。",
            },
            ensure_ascii=False,
            indent=2,
        )
    )
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Antigravity User Enhancements 一键安装 / 状态诊断 / 无损还原工具"
    )
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true", help="只读检测本机环境与安装路径（不修改任何文件）")
    mode.add_argument("--install", action="store_true", help="安装或升级增强补丁并配置自动更新守护")
    mode.add_argument("--status", action="store_true", help="查看当前补丁挂载与运行健康状态")
    mode.add_argument("--uninstall", action="store_true", help="停止守护并无损还原官方原版 app.asar")

    parser.add_argument("--yes", "-y", action="store_true", help="免交互确认（供 AI 助手或自动化脚本调用）")
    parser.add_argument("--app-dir", type=Path, help="手动指定 Antigravity 安装目录（自动探测失败时使用）")
    parser.add_argument(
        "--target-dir",
        type=Path,
        default=DEFAULT_TARGET_DIR,
        help=f"补丁运行目录（默认：{DEFAULT_TARGET_DIR}）",
    )
    parser.add_argument("--pythonw", type=Path, help="手动指定 pythonw.exe 路径")
    parser.add_argument("--lang", choices=["zh-CN", "en"], help="指定初始界面语言（默认 zh-CN）")
    parser.add_argument("--no-task", action="store_true", help="不注册开机登录守护计划任务")
    parser.add_argument("--no-watchdog", action="store_true", help="安装后不立即拉起后台守护进程（供离线打包或 CI 沙箱测试使用）")
    parser.add_argument("--reset-fonts", action="store_true", help="重置 ui-fonts.json 为默认字体配置")
    parser.add_argument("--reset-preferences", action="store_true", help="重置 preferences.json 为默认最高档配置")
    parser.add_argument("--purge", action="store_true", help="配合 --uninstall 使用，同时删除 ~/.antigravity/user-enhancements 目录")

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
        return do_uninstall(args)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
