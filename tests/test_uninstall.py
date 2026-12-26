"""Exercise the uninstaller against synthetic application files only."""
import io
import json
import os
import struct
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import install
import maintain


class WatchdogUpgradeTest(unittest.TestCase):
    def test_matching_logon_task_is_reused(self):
        with (patch.object(install, "scheduled_task_installed", return_value=True),
              patch.object(install.subprocess, "run", return_value=SimpleNamespace(
                  returncode=0, stdout=b"match\r\n")) as run):
            ok, note = install.register_scheduled_task(Path("pythonw.exe"), Path("maintain.py"))
        self.assertTrue(ok)
        self.assertEqual(note, "already configured")
        run.assert_called_once()
        self.assertNotIn("/Create", run.call_args.args[0])

    def test_wrong_target_is_not_reported_as_a_match(self):
        with (patch.object(install, "scheduled_task_installed", return_value=True),
              patch.object(install.subprocess, "run", side_effect=[
                  SimpleNamespace(returncode=0, stdout=b""),
                  SimpleNamespace(returncode=1, stderr="access denied")]) as run):
            ok, note = install.register_scheduled_task(Path("pythonw.exe"), Path("maintain.py"))
        self.assertFalse(ok)
        self.assertEqual(note, "access denied")
        self.assertIn("/Create", run.call_args.args[0])


def stock_archive():
    payload = bytearray()

    def entry(data):
        offset = len(payload)
        payload.extend(data)
        return {"offset": str(offset), "size": len(data)}

    files = {
        "package.json": entry(b'{"name":"antigravity","version":"2.40.0","main":"dist/main.js"}'),
        "dist": {"files": {
            "main.js": entry(b'"use strict";\nrequire("electron");\n'),
            "preload.js": entry(b"// contextBridge nativeStorage electronNative"),
        }},
    }
    raw = json.dumps({"files": files}).encode()
    padded = raw + bytes(-len(raw) % 4)
    return struct.pack("<IIII", 4, len(padded) + 8, len(padded) + 4, len(raw)) + padded + payload


class UninstallTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        root = Path(temp.name).resolve()
        self.app = root / "Antigravity"
        self.roaming = root / "Roaming"
        self.storage = self.roaming / "Antigravity/app_storage.json"
        install.atomic_write_text(self.storage, json.dumps({
            "codex.antigravity.enhancementPreferences": "{}",
            "other.setting": "keep",
        }))
        self.target = Path(temp.name) / "user-enhancements"
        self.target.mkdir()
        self.asar = self.app / "resources/app.asar"
        self.asar.parent.mkdir(parents=True)
        self.asar.write_bytes(stock_archive())
        maintain.restore(self.asar, root=self.target.resolve())
        self.assertTrue(install.inspect_asar(self.asar, maintain)["hooked"])
        self.backup = self.target / "backups/app-2.40.0.original.asar"
        self.original = self.backup.read_bytes()
        for name in (*install.CORE_FILES, "ui-fonts.json", "preferences.json"):
            (self.target / name).write_text("{}", encoding="utf-8")
        install.atomic_write_text(self.target / "config.json", json.dumps({"app": str(self.asar)}))

    def uninstall(self, *, purge=True, running=False):
        args = SimpleNamespace(target_dir=self.target, app_dir=self.app, purge=purge, yes=True)
        output = io.StringIO()
        with (
            patch.dict(os.environ, {"APPDATA": str(self.roaming)}),
            patch.object(install, "detect_antigravity_dir", return_value=self.app),
            patch.object(install, "load_maintain_module", return_value=maintain),
            patch.object(install, "stop_watchdog_processes", return_value=0),
            patch.object(install, "scheduled_task_installed", return_value=False),
            patch.object(install, "remove_scheduled_task", return_value=False),
            patch.object(install.subprocess, "Popen", side_effect=AssertionError("Unexpected process")),
            patch.object(maintain, "process_names", return_value={}),
            patch.object(maintain, "app_running", return_value=running),
            redirect_stdout(output),
        ):
            code = install.do_uninstall(args)
        self.result = json.loads(output.getvalue())
        self.assertEqual(self.result["ok"], code == 0)
        return code

    def test_full_uninstall_removes_only_owned_files(self):
        keep = {"personal.txt", "backups/notes.txt"}
        for name in keep:
            (self.target / name).write_bytes(b"keep")
        self.assertEqual(self.uninstall(), 0, self.result)
        self.assertEqual(self.asar.read_bytes(), self.original)
        remaining = {p.relative_to(self.target).as_posix(): p.read_bytes()
                     for p in self.target.rglob("*") if p.is_file()}
        self.assertEqual(remaining, {name: b"keep" for name in keep})
        self.assertEqual(install.load_json(self.storage), {"other.setting": "keep"})

    def test_uninstall_without_purge_keeps_preferences(self):
        self.assertEqual(self.uninstall(purge=False), 0, self.result)
        self.assertEqual(self.asar.read_bytes(), self.original)
        self.assertEqual((self.target / "preferences.json").read_bytes(), b"{}")
        self.assertIn("codex.antigravity.enhancementPreferences", install.load_json(self.storage))
        self.assertEqual(self.backup.read_bytes(), self.original)

    def test_missing_archive_prevents_cleanup(self):
        self.asar.unlink()
        self.assertNotEqual(self.uninstall(), 0)
        self.assertEqual(self.backup.read_bytes(), self.original)
        self.assertTrue((self.target / "config.json").is_file())
        self.assertIn("codex.antigravity.enhancementPreferences", install.load_json(self.storage))

    def test_running_app_prevents_changes(self):
        patched = self.asar.read_bytes()
        self.assertNotEqual(self.uninstall(running=True), 0)
        self.assertEqual(self.asar.read_bytes(), patched)
        self.assertEqual(self.backup.read_bytes(), self.original)
        self.assertTrue((self.target / "preferences.json").is_file())
        self.assertIn("codex.antigravity.enhancementPreferences", install.load_json(self.storage))

    def test_missing_backup_removes_only_the_loader(self):
        self.backup.unlink()
        self.assertEqual(self.uninstall(), 0, self.result)
        self.assertFalse(self.target.exists())
        before = maintain.read_archive(self.original)[1]
        after = maintain.read_archive(self.asar.read_bytes())[1]
        self.assertEqual({k: v[1] for k, v in before.items()}, {k: v[1] for k, v in after.items()})

    def test_wrong_loader_path_is_not_removed(self):
        modified, _ = maintain.build_archive(self.original, self.app / "other.cjs")
        self.asar.write_bytes(modified)
        self.assertNotEqual(self.uninstall(), 0)
        self.assertEqual(self.asar.read_bytes(), modified)
        self.assertTrue(self.backup.is_file())

    def test_failed_restore_keeps_settings_and_backup(self):
        patched = self.asar.read_bytes()
        with patch.object(install.os, "replace", side_effect=PermissionError("locked")):
            self.assertNotEqual(self.uninstall(), 0)
        self.assertEqual(self.asar.read_bytes(), patched)
        self.assertEqual(self.backup.read_bytes(), self.original)
        self.assertTrue((self.target / "preferences.json").is_file())
        self.assertIn("codex.antigravity.enhancementPreferences", install.load_json(self.storage))

    def test_interactive_uninstall_requires_yes(self):
        with (
            patch.object(install.sys, "argv", ["install.py", "--uninstall", "--purge"]),
            patch.object(install.sys.stdin, "isatty", return_value=True),
            patch.object(install, "do_uninstall", return_value=0) as run,
            patch("builtins.input", side_effect=["", "n", "Y"]),
            redirect_stdout(io.StringIO()),
        ):
            self.assertNotEqual(install.main(), 0)
            self.assertNotEqual(install.main(), 0)
            run.assert_not_called()
            self.assertEqual(install.main(), 0)
            run.assert_called_once()
            self.assertTrue(run.call_args.args[0].purge)
