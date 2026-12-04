# AGENTS.md — AI 编程助手全自动安装与配置指南

本文件专为 AI 编程助手（Antigravity、Codex、Claude Code、Cursor、Windsurf、Gemini CLI 等）编写。当用户将本压缩包或解压目录交给你并要求“帮我安装 / 配置 / 升级 / 卸载这个插件”时，请严格按以下零歧义流程执行。

---

## 1. 环境要求与安全边界

- **适用系统**：Windows 10 / 11 (x64)，已安装 Google Antigravity 桌面独立客户端（Standalone Desktop，已验证支持 `2.25.0` ~ `2.38.0+`）。
- **运行依赖**：本机需有 **Python 3.9+**（标准库即可，无需 `pip install` 任何第三方包；自动化测试脚本可选使用 Node.js 18+）。
- **核心安全原则**：
  1. 本插件**绝不修改 `language_server.exe` 二进制文件**，所有界面文件均外置存放在 `~/.antigravity/user-enhancements`，仅向 `resources/app.asar` 的 `dist/main.js` 注入单行加载钩子并自动重算 SHA256 完整性校验与备份原版 `.original.asar`。
  2. **严禁强杀正在运行的 `Antigravity.exe` 进程**（尤其是当你自身就运行在 Antigravity 会话内部时！强杀进程会直接中断用户当前对话）。`install.py` 已内置热暂存机制：若检测到 Antigravity 正在运行，会自动部署外置文件并启动后台守护进程，用户下次正常关闭客户端时会在 2 秒内自动完成 `app.asar` 挂载。

---

## 2. 标准四步全自动安装 SOP

### 第一步：解压（若用户提供的是 `.zip` 压缩包）
若用户给出的是 `.zip` 文件路径，先将其解压到临时目录或工作区目录（PowerShell 示例）：
```powershell
Expand-Archive -LiteralPath "<压缩包路径>" -DestinationPath "$env:TEMP\antigravity-user-enhancements" -Force
```

### 第二步：只读环境预检
在解压后的仓库根目录执行：
```powershell
python install.py --check
```
检查返回的 JSON：
- 若 `"ok": true`：说明已自动定位到 `Antigravity.exe`、`resources/app.asar` 与有效的 `pythonw.exe`，直接进入第三步。
- 若 `"antigravityDir": null`：用 PowerShell 搜索用户电脑上的 `Antigravity.exe` 所在目录，并在下一步通过 `--app-dir "<目录路径>"` 显式传入。
- 若 `"pythonw": null`：检查本机 Python 安装位置（注意跳过 `WindowsApps` 下 0 字节的商店别名），通过 `--pythonw "<pythonw.exe路径>"` 传入；若用户未安装 Python 3.9+，请提示或协助安装 Python 3.11+。

### 第三步：一键静默部署
> **宿主自修改权限提示**：如果你当前正运行在 **Antigravity 自身内部**且你的系统安全规则禁止修改宿主目录，请不要强行绕过限制，直接将下方单行命令展示给用户复制到终端运行即可；如果你是外部 AI（如 Codex、Claude Code、Cursor）或已获宿主文件写入授权，直接运行：

```powershell
python install.py --install --yes
```
可选参数（仅在用户主动提出个性化偏好时附加）：
- `--app-dir "<路径>"`：手动指定 Antigravity 安装根目录
- `--lang en`：初始语言设为英文（默认为 `zh-CN` 简体中文）
- `--no-task`：不注册 Windows 登录自启守护计划任务（默认自动注册无感用户级计划任务 `Antigravity Enhancements Watchdog`，无需管理员权限）

### 第四步：运行自动化验收并汇报结果
1. 若本机装有 Node.js（`node -v` 可用），运行零依赖回归测试验证全部功能模块：
   ```powershell
   node tests/verify.cjs
   ```
2. 查看最终部署状态：
   ```powershell
   python install.py --status
   ```
3. 根据返回的 `asarState` 如实告知用户下一步：
   - `"patched_ready"`：补丁已完整写入 `app.asar`，直接打开 Antigravity 即可使用。
   - `"already_hooked_reload_needed"`：外置增强文件已热升级，在 Antigravity 中点击菜单 `视图 -> 重新加载窗口`（或重启一次）即可生效。
   - `"staged_auto_patch_on_close"`：由于 Antigravity 当前正开着，外置文件与后台守护均已就绪；请用户**正常关闭一次 Antigravity 等待 3 秒后再重新打开**，守护进程会自动完成首次挂载。

---

## 3. 常见个性化调整指南（用户追问时使用）

安装完成后，运行态配置文件位于 `%USERPROFILE%\.antigravity\user-enhancements\`：

1. **修改界面 / 代码 / 终端字体**：编辑 `~/.antigravity/user-enhancements/ui-fonts.json`：
   ```json
   {
     "textFontFamily": "PingFang SC, 苹方-简, Microsoft YaHei UI",
     "codeFontFamily": "JetBrains Mono, Cascadia Mono, Consolas",
     "terminalFontFamily": "JetBrains Mono, Cascadia Mono, Consolas"
   }
   ```
   改完后无需重打补丁，在客户端内按 `Ctrl+R` 或重新加载窗口立即生效。
2. **调整模型默认上下文档位**：可在客户端输入框模型选择器左侧直接点选下拉框（自动持久化到 `preferences.json`），或编辑 `~/.antigravity/user-enhancements/config.json` 中的 `contextDefaults`。
3. **无损卸载并彻底还原官方原版**：请用户先关闭 Antigravity，然后执行：
   ```powershell
   python install.py --uninstall --purge --yes
   ```
