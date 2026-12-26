"""Restore a validated loader after official updates; all UI files live externally."""
import argparse
import ctypes
from ctypes import wintypes
import hashlib
import json
import os
from pathlib import Path
import re
import struct
import subprocess
import time
from urllib.parse import urlsplit
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parent
MARKER = '// ANTIGRAVITY_USER_ENHANCEMENTS_LOADER_V2'
VERSION_PATTERN = r'\d+(?:\.\d+){1,3}(?:[-+][0-9A-Za-z.-]+)?'
MODEL_KEY = re.compile(r'[a-z0-9][a-z0-9._-]{0,79}', re.I | re.ASCII)
UUID_KEY = re.compile(r'[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}', re.I | re.ASCII)
CONTEXT_WINDOW = re.compile(r'(?:max|\d+(?:\.\d+)?[KM]|native:[^\x00-\x1f]{1,96})', re.I | re.ASCII)
RESERVED_MODEL_KEYS = {'__proto__', 'prototype', 'constructor'}


def read_json(path):
    return path.read_text(encoding='utf-8-sig')


def atomic_write(target, content):
    temporary = target.with_name(target.name + f'.watchdog.{os.getpid()}.tmp')
    try:
        temporary.write_text(content, encoding='utf-8', newline='\n')
        os.replace(temporary, target)
    finally:
        temporary.unlink(missing_ok=True)


def renderer_source(root=ROOT):
    """Use the same external files as bootstrap; do not write the live archive."""
    try:
        preferences = json.loads(read_json(root / 'preferences.json'))
    except (OSError, ValueError):
        preferences = {}
    source = (root / 'enhancements.js').read_text(encoding='utf-8')
    source = source.replace('/*__AG_TRANSLATIONS__*/ {}', read_json(root / 'zh-CN.json'))
    source = re.sub(r'/\*__AG_FONT_CONFIG__\*/ \{[^\n]+\}',
                    lambda _: read_json(root / 'ui-fonts.json').strip(), source)
    config = json.loads(read_json(root / 'config.json'))
    source = source.replace('/*__AG_CONTEXT_DEFAULTS__*/ {}',
                            json.dumps(config.get('contextDefaults', {}), ensure_ascii=False))
    return source.replace('/*__AG_USER_PREFERENCES__*/ {}', json.dumps(preferences, ensure_ascii=False))


def health_probe(root=ROOT):
    """Share the native-loader checks, so fallback cannot silently weaken health."""
    bootstrap = (root / 'bootstrap.cjs').read_text(encoding='utf-8')
    expression = re.search(r'// AG_HEALTH_EXPRESSION_BEGIN\s+const healthExpression = `([\s\S]*?)`;\s+// AG_HEALTH_EXPRESSION_END', bootstrap)
    issues = re.search(r'// AG_HEALTH_ISSUES_BEGIN\s+([\s\S]*?)\s+// AG_HEALTH_ISSUES_END', bootstrap)
    if not expression or not issues:
        raise ValueError('Shared renderer health checks are unavailable')
    return '(() => {' + issues[1] + '\nconst result = ' + expression[1] + ';' + \
           'return result ? {...result,issues:healthIssues(result),warnings:healthWarnings(result)} : null;})()'


def mirror_preferences(value, root=ROOT):
    if not isinstance(value, dict):
        return
    context = value.get('contextWindows', {})
    if not isinstance(context, dict):
        context = {}
    valid = {}
    for key, window in context.items():
        if (not isinstance(key, str) or not MODEL_KEY.fullmatch(key) or UUID_KEY.fullmatch(key) or
                key.lower() in RESERVED_MODEL_KEYS or not isinstance(window, str) or
                (window != 'default' and not CONTEXT_WINDOW.fullmatch(window))):
            continue
        valid[key] = window
        if len(valid) == 64:
            break
    language = 'en' if value.get('language') == 'en' else 'zh-CN'
    saved = ('{\n  "language": ' + json.dumps(language) +
             ',\n  "contextWindows": ' + json.dumps(valid, separators=(',', ':')) + '\n}\n')
    target = root / 'preferences.json'
    try:
        if target.read_text(encoding='utf-8') == saved:
            return
    except (OSError, UnicodeError):
        pass
    atomic_write(target, saved)


def cdp_evaluate(socket, expression, serial):
    socket.send(json.dumps({'id': serial, 'method': 'Runtime.evaluate',
                            'params': {'expression': expression, 'returnByValue': True, 'awaitPromise': True}}))
    while True:
        message = json.loads(socket.recv())
        if message.get('id') != serial:
            continue
        result = message.get('result', {})
        if message.get('error') or result.get('exceptionDetails'):
            raise ValueError('Renderer recovery evaluation failed')
        return result.get('result', {}).get('value')


def write_watchdog_status(root, status):
    target = root / 'status.json'
    try:
        previous = json.loads(read_json(target))
        previous.pop('time', None)
        if previous == status and time.time() - target.stat().st_mtime < 60:
            return
    except (OSError, ValueError, AttributeError):
        pass
    status = {'time': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), **status}
    atomic_write(target, json.dumps(status, ensure_ascii=False, indent=2))


def recovery_origin_allowed(url, user_data):
    if url.username is not None or url.password is not None:
        return False
    if url.scheme == 'https':
        return url.hostname in ('127.0.0.1', 'localhost', '::1')
    if url.scheme != 'http' or url.hostname != '127.0.0.1':
        return False
    # No Electron module access in the fallback process. Restrict HTTP to
    # the most recent Hub launch, then still verify bridge and UI in-page.
    try:
        if not url.port:
            return False
        with (user_data / 'logs' / 'main.log').open('rb') as log_file:
            log_file.seek(max(0, log_file.seek(0, os.SEEK_END) - 65536))
            for line in reversed(log_file.read().splitlines()):
                if b'Shutting down language server' in line or b'Starting app (v' in line:
                    return False
                if b'[AuthBootstrap] Loading Hub window URL:' in line:
                    return b'[AuthBootstrap] Loading Hub window URL: http://127.0.0.1:%d/' % url.port in line
    except (OSError, ValueError):
        return False
    return False


def runtime_recovery(version, state, root=ROOT, user_data=None):
    """Recover a prematurely relaunched UI in place; leave ASAR for normal exit.

    The updater can be followed by Explorer/user relaunch before repair obtains an
    idle window. Rebuilding a running ASAR would invalidate cached offsets, so the
    existing watcher temporarily fills the missing renderer-loader role via CDP.
    """
    user_data = user_data or Path(os.environ['APPDATA']) / 'Antigravity'
    try:
        port_file = (user_data / 'DevToolsActivePort').read_text()
    except FileNotFoundError:
        state.clear()
        try:
            current = json.loads(read_json(root / 'status.json'))
        except (OSError, ValueError):
            current = {}
        if (current.get('appVersion') != version or current.get('watchdogPid') != os.getpid() or
                current.get('health', {}).get('state') != 'awaiting-app-exit'):
            write_watchdog_status(root, {
                'appVersion': version, 'pid': None, 'watchdogPid': os.getpid(),
                'transport': 'watchdog', 'warnings': [],
                'health': {'state': 'awaiting-app-exit', 'issues': [], 'attempts': 0,
                           'autoRecovery': True, 'loaderPendingUntilExit': True}})
            log('Renderer debugging is disabled; loader repair deferred until normal exit: ' + version)
        return
    port = int(port_file.splitlines()[0])
    if not 0 < port < 65536:
        raise ValueError('Invalid local debugging port')
    import websocket
    with urlopen(f'http://127.0.0.1:{port}/json/list', timeout=3) as response:
        targets = json.load(response)
    stamp = tuple((root / name).stat().st_mtime_ns for name in
                  ('enhancements.js', 'bootstrap.cjs', 'zh-CN.json', 'ui-fonts.json', 'config.json'))
    source = renderer_source(root)
    expected_version = re.search(r"__antigravityEnhancements=\{version:'([^']+)'", source)
    expected_version = expected_version[1] if expected_version else None
    probe = health_probe(root)
    present = set()
    primary_status = None
    primary_focused = False
    for target in targets:
        url = urlsplit(target.get('url', ''))
        endpoint = urlsplit(target.get('webSocketDebuggerUrl', ''))
        if (target.get('type') != 'page' or not recovery_origin_allowed(url, user_data) or
            endpoint.scheme != 'ws' or endpoint.hostname not in ('127.0.0.1', 'localhost', '::1') or
            endpoint.port != port or not endpoint.path.startswith('/devtools/page/')):
            continue
        key = target['id']
        present.add(key)
        record = state.setdefault(key, {'stamp': stamp, 'attempts': 0, 'refreshed': False})
        if record['stamp'] != stamp:
            record.update(stamp=stamp, attempts=0, refreshed=False)
        # omit Origin instead of weakening Chromium's remote-origin checks.
        socket = websocket.create_connection(target['webSocketDebuggerUrl'], timeout=5, suppress_origin=True)
        try:
            origin = url.scheme + '://' + url.netloc
            trusted = cdp_evaluate(socket, 'Boolean(location.origin===' + json.dumps(origin) +
                ' && globalThis.nativeStorage?.getItems && globalThis.electronNative && '
                '(globalThis.__antigravityEnhancements || document.querySelector(\'[data-testid="agent-input-box"], [data-testid="model-selector-trigger"]\')))', 1)
            if not trusted:
                continue
            result = cdp_evaluate(socket, probe, 2)
            if result is None:
                continue
            issues = result['issues']
            current_version = result.get('enhancementVersion')
            refresh = bool(current_version and expected_version and current_version != expected_version
                           and not record['refreshed'])
            if not issues:
                record['attempts'] = 0
            if refresh or (issues and record['attempts'] < 3):
                if refresh:
                    record['refreshed'] = True
                    action = 'Live UI refreshed: '
                else:
                    record['attempts'] += 1
                    action = f"Live UI recovery without restart ({record['attempts']}): "
                cdp_evaluate(socket, 'if(location.origin===' + json.dumps(origin) +
                    ' && globalThis.nativeStorage?.getItems && globalThis.electronNative){' + source + '\n}', 3)
                log(action + version)
                result = cdp_evaluate(socket, probe, 4)
                if result is None:
                    continue
            issues = result.pop('issues')
            warnings = result.pop('warnings', [])
            current_version = result.get('enhancementVersion')
            if expected_version and current_version != expected_version:
                if current_version:
                    warnings.append('增强版本待更新')
            elif not issues:
                record['attempts'] = 0
                preferences = cdp_evaluate(socket, '''(async()=>{const items=await globalThis.nativeStorage.getItems();
                    const raw=items?.['codex.antigravity.enhancementPreferences'];
                    try{return typeof raw==='string'?JSON.parse(raw):null;}catch{return null;}})()''', 5)
                # A renderer that is still committing its initial migration may
                # briefly expose the old native snapshot. Keep the legacy mirror
                # available for other windows until a migrated snapshot arrives.
                context = preferences.get('contextWindows') if isinstance(preferences, dict) else None
                if not isinstance(context, dict) or not any(
                        not key or key == '$argonDefault' or ':' in key or UUID_KEY.fullmatch(key)
                        for key in context):
                    mirror_preferences(preferences, root)
            health = {'state': 'healthy' if not issues else
                       ('needs-adaptation' if record['attempts'] >= 3 else 'recovering'),
                      'issues': issues, 'attempts': record['attempts'], 'autoRecovery': True,
                      'loaderPendingUntilExit': True}
            focused = result.pop('focused', False)
            if primary_status is None or (focused and not primary_focused):
                primary_focused = focused
                primary_status = {'appVersion': version, 'pid': None, 'watchdogPid': os.getpid(),
                                  'transport': 'watchdog-cdp', **result, 'health': health, 'warnings': warnings}
        finally:
            socket.close()
    for key in set(state) - present:
        del state[key]
    if primary_status is not None:
        write_watchdog_status(root, primary_status)

def log(message):
    with (ROOT / 'maintenance.log').open('a', encoding='utf-8') as stream:
        stream.write(time.strftime('%Y-%m-%d %H:%M:%S ') + str(message) + '\n')

def read_archive(data):
    if len(data) < 16 or struct.unpack_from('<I', data)[0] != 4:
        raise ValueError('Unrecognized ASAR header; original was not changed')
    size = struct.unpack_from('<I', data, 4)[0]
    length = struct.unpack_from('<I', data, 12)[0]
    base = 8 + size
    if length > size - 8 or base > len(data):
        raise ValueError('Truncated ASAR header')
    header = json.loads(data[16:16 + length])
    entries = {}
    def visit(files, prefix=''):
        for name, item in files.items():
            key = prefix + name
            if 'files' in item:
                visit(item['files'], key + '/')
            elif 'offset' in item and not item.get('unpacked'):
                offset, count = int(item['offset']), int(item['size'])
                content = data[base + offset:base + offset + count]
                if offset < 0 or count < 0 or len(content) != count:
                    raise ValueError('Invalid entry: ' + key)
                entries[key] = (item, content)
    visit(header['files'])
    return header, entries

def build_archive(data, loader):
    header, entries = read_archive(data)
    package = json.loads(entries['package.json'][1])
    main = package.get('main')
    if package.get('name') != 'antigravity' or package.get('type') == 'module' or main not in entries:
        raise ValueError('Unsupported application entry point; original was not changed')
    if not re.fullmatch(VERSION_PATTERN, str(package.get('version',''))):
        raise ValueError('Invalid application version; original was not changed')
    original_main = entries[main][1].decode('utf-8')
    if MARKER in original_main:
        return None, package['version']
    # No version lock. Require the native APIs used by the external UI layer.
    preload = entries.get('dist/preload.js', (None,b''))[1].decode('utf-8')
    if not all(name in preload for name in ['nativeStorage', 'electronNative', 'contextBridge']):
        raise ValueError('Native UI APIs changed; original was not changed')
    if 'require("electron")' not in original_main and "require('electron')" not in original_main:
        raise ValueError('Electron entry point changed; original was not changed')
    hook = MARKER + '\ntry { require(' + json.dumps(str(loader),ensure_ascii=True) + ')(require("electron-updater").autoUpdater); } catch (error) { console.error("[Antigravity enhancements]", error); }\n'
    prefix = '\"use strict\";\n'
    replacement = (prefix + hook + original_main.removeprefix(prefix)).encode('utf-8')
    payload = bytearray()
    for name, (entry, content) in sorted(entries.items(), key=lambda pair:int(pair[1][0]['offset'])):
        if name == main:
            content = replacement
        entry['offset'] = str(len(payload))
        entry['size'] = len(content)
        if name == main and 'integrity' in entry:
            if entry['integrity'].get('algorithm') != 'SHA256':
                raise ValueError('Unknown integrity format; original was not changed')
            block = entry['integrity'].get('blockSize',4194304)
            entry['integrity'] = {'algorithm':'SHA256','hash':hashlib.sha256(content).hexdigest(),
                'blockSize':block,'blocks':[hashlib.sha256(content[i:i+block]).hexdigest() for i in range(0,len(content),block)]}
        payload.extend(content)
    raw = json.dumps(header,ensure_ascii=False,separators=(',',':')).encode('utf-8')
    padding = bytes((-len(raw)) % 4)
    pickle = struct.pack('<II',4+len(raw)+len(padding),len(raw)) + raw + padding
    result = struct.pack('<II',4,len(pickle)) + pickle + payload
    _, verified = read_archive(result)
    if set(verified) != set(entries):
        raise ValueError('Archive entries changed unexpectedly')
    for name, (_, content) in entries.items():
        if verified[name][1] != (replacement if name == main else content):
            raise ValueError('Archive verification failed: ' + name)
    return result, package['version']

def restore(app, root=ROOT, guard_running=False):
    data = app.read_bytes()
    prepared, version = build_archive(data, root / 'bootstrap.cjs')
    if prepared is None:
        return {'changed':False,'version':version}
    backups = root / 'backups'
    backups.mkdir(exist_ok=True)
    backup = backups / ('app-' + version + '.original.asar')
    temporary = app.with_name('app.asar.enhancements-installing')
    try:
        temporary.write_bytes(prepared)
        if guard_running and app_running(process_names()):
            return {'changed':False,'pending':True}
        if not backup.exists() or backup.read_bytes() != data:
            pending_backup = backup.with_suffix('.pending')
            try:
                pending_backup.write_bytes(data)
                os.replace(pending_backup, backup)
            finally:
                pending_backup.unlink(missing_ok=True)
        # Do not replace an archive that the updater changed during preparation.
        if app.read_bytes() != data:
            raise ValueError('Updater is still writing; retry after it finishes')
        if guard_running and app_running(process_names()):
            return {'changed':False,'pending':True}
        os.replace(temporary, app)
    finally:
        temporary.unlink(missing_ok=True)
    removed, locked = prune_original_backups(backup)
    return {'changed':True,'version':version,'backup':str(backup),'removedOldBackups':removed,
            'deferredOldBackups':locked}

def prune_original_backups(backup):
    older = [candidate for candidate in backup.parent.glob('app-*.original.asar')
             if candidate != backup and candidate.is_file() and not candidate.is_symlink() and
             re.fullmatch(rf'app-{VERSION_PATTERN}\.original\.asar', candidate.name)]
    if not older or not backup.is_file() or backup.is_symlink():
        return 0, 0
    try:
        _, entries = read_archive(backup.read_bytes())
        package = json.loads(entries['package.json'][1])
        if (package['name'] != 'antigravity' or backup.name != f"app-{package['version']}.original.asar" or
                MARKER.encode() in entries[package['main']][1]):
            return 0, 0
    except OSError:
        return 0, len(older)
    except (ValueError, KeyError, TypeError):
        return 0, 0
    removed = 0
    for candidate in older:
        try:
            candidate.unlink(missing_ok=True)
            removed += 1
        except OSError:
            continue
    return removed, len(older) - removed

def process_names():
    # Toolhelp reads process names without exposing command lines or credentials.
    class ENTRY(ctypes.Structure):
        _fields_=[('dwSize',wintypes.DWORD),('cntUsage',wintypes.DWORD),('th32ProcessID',wintypes.DWORD),
            ('th32DefaultHeapID',ctypes.c_size_t),('th32ModuleID',wintypes.DWORD),('cntThreads',wintypes.DWORD),
            ('th32ParentProcessID',wintypes.DWORD),('pcPriClassBase',wintypes.LONG),('dwFlags',wintypes.DWORD),
            ('szExeFile',wintypes.WCHAR*260)]
    kernel = ctypes.WinDLL('kernel32',use_last_error=True)
    kernel.CreateToolhelp32Snapshot.restype = wintypes.HANDLE
    kernel.Process32FirstW.argtypes = [wintypes.HANDLE,ctypes.POINTER(ENTRY)]
    kernel.Process32NextW.argtypes = [wintypes.HANDLE,ctypes.POINTER(ENTRY)]
    kernel.CloseHandle.argtypes = [wintypes.HANDLE]
    snapshot = kernel.CreateToolhelp32Snapshot(2,0)
    if snapshot == ctypes.c_void_p(-1).value:
        raise ctypes.WinError(ctypes.get_last_error())
    entry = ENTRY(); entry.dwSize = ctypes.sizeof(entry)
    result = {}
    try:
        ok = kernel.Process32FirstW(snapshot,ctypes.byref(entry))
        while ok:
            result[entry.th32ProcessID] = entry.szExeFile.lower()
            ok = kernel.Process32NextW(snapshot,ctypes.byref(entry))
    finally:
        kernel.CloseHandle(snapshot)
    return result

def app_running(processes):
    candidates = [pid for pid, name in processes.items() if name == 'antigravity.exe']
    if not candidates:
        return False
    try:
        import psutil
    except ImportError:
        return True
    loader = (Path.home() / '.gemini/antigravity/lib/node_modules/sidecar_sdk/register_loader.js').as_uri()
    for pid in candidates:
        try:
            process = psutil.Process(pid)
            if (process.cmdline()[1:] != ['--import=' + loader, 'main.mjs'] or
                    process.environ().get('ELECTRON_RUN_AS_NODE') != '1'):
                return True
        except psutil.NoSuchProcess:
            continue
        except (psutil.Error, OSError):
            return True
    return False

def acquire_lock():
    import msvcrt
    stream = (ROOT / 'maintenance.lock').open('a+b')
    if stream.tell() == 0:
        stream.write(b'0'); stream.flush()
    stream.seek(0)
    msvcrt.locking(stream.fileno(),msvcrt.LK_LOCK,1)
    return stream

def repair(config):
    with acquire_lock():
        if app_running(process_names()):
            return {'changed':False,'pending':True}
        result = restore(Path(config['app']), guard_running=True)
        if result['changed']:
            log(json.dumps(result,ensure_ascii=False))
            write_watchdog_status(ROOT, {
                'appVersion': result['version'], 'pid': None, 'watchdogPid': os.getpid(),
                'transport': 'watchdog', 'warnings': [],
                'health': {'state': 'awaiting-launch', 'issues': [], 'attempts': 0,
                           'autoRecovery': True, 'loaderPendingUntilExit': False}})
        return result

def restore_after_update(config, parent_pid, installer):
    app = Path(config['app'])
    deadline = time.monotonic() + 1200
    while time.monotonic() < deadline:
        processes = process_names()
        if parent_pid not in processes and installer.name.lower() not in processes.values():
            # NSIS's original process can exit before its temporary child finishes.
            try:
                stat = app.stat()
                signature = (stat.st_mtime_ns, stat.st_size)
                time.sleep(8)
                current = app.stat()
                if signature != (current.st_mtime_ns, current.st_size):
                    continue
                result = repair(config)
                if result.get('pending'):
                    log('Application relaunched before loader repair; archive deferred until normal exit')
                    return
                subprocess.Popen([config['exe']],creationflags=subprocess.CREATE_NO_WINDOW)
                log('Official update restored before relaunch: '+json.dumps(result))
                return
            except FileNotFoundError as error:
                if error.filename not in (str(app), str(app.with_name('app.asar.enhancements-installing'))):
                    log(error)
            except (OSError,ValueError,KeyError) as error:
                log(error)
        time.sleep(1)
    raise TimeoutError('Official update did not finish in 20 minutes; application was not interrupted')

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--watch',action='store_true')
    parser.add_argument('--launch',action='store_true')
    parser.add_argument('--after-update',action='store_true')
    parser.add_argument('--parent-pid',type=int,default=0)
    parser.add_argument('--installer',type=Path)
    args = parser.parse_args()
    config = json.loads((ROOT / 'config.json').read_text(encoding='utf-8-sig'))
    if args.after_update:
        return restore_after_update(config,args.parent_pid,args.installer)
    if args.watch:
        # One user-level watchdog; never closes or terminates a running application.
        kernel = ctypes.WinDLL('kernel32',use_last_error=True)
        kernel.CreateMutexW.argtypes = [ctypes.c_void_p,wintypes.BOOL,wintypes.LPCWSTR]
        kernel.CreateMutexW.restype = wintypes.HANDLE
        mutex = kernel.CreateMutexW(None,False,'Local\\AntigravityEnhancementsWatch')
        if ctypes.get_last_error() == 183:
            return
        last = None
        pending_version = None
        pending_cleanup = None
        next_cleanup = 0
        runtime_state = {}
        last_runtime = 0
        app = Path(config['app'])
        while True:
            try:
                stat = app.stat()
                signature = (stat.st_mtime_ns,stat.st_size)
                if signature != last:
                    _, entries = read_archive(app.read_bytes())
                    package = json.loads(entries['package.json'][1])
                    hooked = MARKER.encode() in entries[package['main']][1]
                    pending_version = None if hooked else package['version']
                    pending_cleanup = None
                    if hooked and re.fullmatch(VERSION_PATTERN, str(package.get('version',''))):
                        pending_cleanup = ROOT / 'backups' / f"app-{package['version']}.original.asar"
                    next_cleanup = 0
                    runtime_state.clear()
                    last_runtime = 0
                    last = signature
                    del entries
                if pending_version:
                    result = repair(config)
                    if result.get('pending') and time.monotonic() - last_runtime >= 10:
                        last_runtime = time.monotonic()
                        runtime_recovery(pending_version, runtime_state)
                    if not result.get('pending'):
                        pending_version = None
                        stat = app.stat();last = (stat.st_mtime_ns,stat.st_size)
                        if result.get('deferredOldBackups'):
                            pending_cleanup = Path(result['backup'])
                            next_cleanup = time.monotonic() + 60
                if pending_cleanup and time.monotonic() >= next_cleanup:
                    next_cleanup = time.monotonic() + 60
                    with acquire_lock():
                        current = app.stat()
                        if (current.st_mtime_ns, current.st_size) == last:
                            removed, locked = prune_original_backups(pending_cleanup)
                            if removed:
                                log(f'Removed {removed} deferred original archive backup(s)')
                            if not locked:
                                pending_cleanup = None
            except Exception as error:
                if not isinstance(error, FileNotFoundError) or error.filename != str(app):
                    log(error)
                    time.sleep(15)
            time.sleep(2)
    else:
        result = repair(config)
        print(json.dumps(result,ensure_ascii=False))
        if args.launch:
            subprocess.Popen([config['exe']],creationflags=subprocess.CREATE_NO_WINDOW)

if __name__ == '__main__':
    try:
        main()
    except Exception as error:
        log('ERROR '+repr(error))
        raise
