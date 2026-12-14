# agy-enhance

<p align="left">
  <strong>简体中文</strong> · <a href="./README.en.md">English</a> · <a href="./AGENTS.md">AI 自动部署规范 (AGENTS.md)</a>
</p>

<p align="left">
  <a href="https://github.com/540-540-540/agy-enhance/actions/workflows/ci.yml"><img src="https://github.com/540-540-540/agy-enhance/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <img src="https://img.shields.io/badge/version-persistent--10.0.1-blue" alt="Version" />
  <img src="https://img.shields.io/badge/platform-Windows%2010%2F11%20x64-0078D6" alt="Platform" />
  <img src="https://img.shields.io/badge/Antigravity-2.25%20~%202.40.0-success" alt="Antigravity Compatibility" />
  <img src="https://img.shields.io/badge/binary%20patch-none%20(safe)-brightgreen" alt="Zero Binary Patch" />
  <img src="https://img.shields.io/badge/license-MIT-green" alt="License" />
</p>

适用于 **Google Antigravity 桌面客户端（Windows）**。提供界面汉化、原生上下文与额度面板翻译、上下文长度选择和思考强度入口。模型实际可用的上下文长度由后端决定。

**10.0.1 适配 Antigravity 2.40.0**。主窗口从 HTTPS 切换到了本机 HTTP。新版按应用当前报告的地址和端口加载，继续兼容旧版 HTTPS。升级后请完全退出 Antigravity 再重新打开，单独刷新窗口无法重新加载主进程。

<p align="center">
  <img src="./assets/preview-context.png" width="96%" alt="动态上下文档位选择与 2.38 原生上下文及额度面板汉化预览" />
</p>
<p align="center">
  <img src="./assets/preview-settings-zh.png" width="96%" alt="全局汉化、原生中文菜单与中英实时切换预览" />
</p>

---

## 🤖 最省心用法：直接丢给 AI 帮你全自动配好

本仓库内置了标准 [`AGENTS.md`](./AGENTS.md) 自动化部署手册与免交互安装器 `install.py`。拿到仓库链接或压缩包后，无需自己敲命令——直接发给 **Codex / Claude Code / Cursor / Antigravity** 等任意本地 AI 助手即可：

```text
帮我把 https://github.com/540-540-540/agy-enhance 下载下来，严格按照仓库里的 AGENTS.md 自动完成本机环境检查、安装配置和验收测试。
```

---

## ✨ 核心功能一览

### 1. 全界面深度汉化（1,830+ 词条 + 主视图全覆盖 + 中英热切换）
- **全面覆盖无死角**：覆盖欢迎引导页、主对话区状态与压缩横幅、设置中心、权限审批、快捷键面板、分屏/工作树、Chrome Cookie 导入、备用额度重置（Banked Resets）、MCP/Hook、自动化及 **Windows 原生窗口顶栏菜单（`文件 | 编辑 | 视图 | 窗口 | 帮助`）与系统托盘菜单**。
- **100% 汉化 `2.38+` 官方上下文与额度圆环面板**：精准适配 React 拆分文本节点（`72% 已用`、`566.3K / 786.4K tokens`、`85% 剩余`）与动态额度重置倒计时（如 `5 小时限额，3 小时 20 分钟后重置`），告别双圆环冗余。
- **保留纯正开发者语感与零误伤保护**：统一保留英文 `Agent / 子 Agent` 表达（不混译为“智能体”或“代理”）；模型名保留英文主名并自动汉化括号内推理档位（如 `Gemini 4 Carbon（高）`）；严格物理隔离对话 Markdown 正文、AI 思考流正文、代码块、终端、导航标题与文件路径，绝不误翻代码与用户内容。
- **抗版本更新与随时切回英文**：内置 `O(1)` 大小写/标点归一化索引 + `10,000` 条 LRU 缓存；在 `设置 -> 外观` 顶部提供原生风格 **「界面语言（简体中文 / English）」** 下拉框，切换即时无损还原。

### 2. 上下文长度自由选择、新模型自适应拉满与思考强度恢复
- **动态探测模型真实上限（免频繁更新补丁）**：自动调用宿主同源 `GetAvailableModels` 接口并结合步骤 `modelInfo` 元数据，按后端真实裁剪公式 `maxTokens - maxOutputTokens` 动态计算每个模型的最大安全上下文（如 `Argon → 900K`、`Carbon / Hydrogen → 768K`、`Neon → 512K`，未来发布新代号模型自动识别算满）。
- **极简四档下拉框 + 默认直接拉满**：在模型选择器旁提供清爽的 `[默认, 256K, 512K, 模型最高档]`，开箱默认选中最高可用档，按模型家族全局持久化记忆。
- **恢复 `2.36.0+` 思考强度选择**：自动解除新版客户端在主模型菜单与编排模型（Orchestrator）菜单中默认隐藏「思考强度（Thinking effort）」档位的门禁开关。
- **双通道安全请求注入**：同时支持内部服务层包装与 `fetch / WebSocket` 协议层 `SendUserCascadeMessage` 兜底，遇到特殊模型超限自动降档校准。

### 3. 官方升级无感自愈 + 辅助增强
- **外置热加载架构**：所有增强逻辑与词典外置存放于 `~/.antigravity/user-enhancements/`，`app.asar` 内仅注入单行极小引导器并重算 SHA256 校验块；客户端每次官方自动更新后，守护脚本在重启前自动恢复引导，彻底告别重打补丁。
- **字体美化与回复去重**：内置中英文与等宽代码字体优化（自动回退 `Microsoft YaHei UI` 与 `Cascadia Mono`，隔离保护内置 PDF 视图），附带 Gemini 偶发双草稿/尾缀无损去重（支持一键「查看原始回复」）。

---

## 🚀 手动安装与使用教程（30 秒搞定）

### 环境准备
- **操作系统**：Windows 10 / 11 (x64)
- **前置软件**：已安装 Google Antigravity 桌面版，且本机装有 **Python 3.9+**（仅用标准库，零第三方依赖）。

### 方式 A：双击脚本一键安装 / 卸载（适合普通用户）
1. 解压仓库压缩包到任意文件夹；
2. 双击运行 **`install.bat`**（若 Antigravity 正在运行，正常关闭等待 3 秒后重新打开即可生效）；
3. 如需卸载还原官方原版，先关闭 Antigravity，双击运行 **`uninstall.bat`** 即可无损恢复。

### 方式 B：命令行安装与管理（适合开发者）
```powershell
# 1. 只读预检本机环境（自动探测 Antigravity 路径与 Pythonw）
python install.py --check

# 2. 一键安装 / 升级补丁（自动备份原版 app.asar 并启动更新守护）
python install.py --install --yes

# 3. 查看当前挂载状态与运行健康度
python install.py --status

# 4. 运行零依赖全链路回归测试套件（19 组断言，需 Node.js >= 18）
node tests/verify.cjs

# 5. 无损卸载并彻底恢复官方原版（请先关闭 Antigravity）
python install.py --uninstall --purge --yes
```

---

## ⚙️ 个性化配置说明

安装完成后，配置文件位于 `C:\Users\<你的用户名>\.antigravity\user-enhancements\`，修改后点击 **`视图 -> 重新加载窗口`** 即时生效：

| 配置文件 | 作用说明 |
| :--- | :--- |
| `preferences.json` | 保存当前界面语言（`"zh-CN"` / `"en"`）及各模型家族选定的上下文档位 |
| `ui-fonts.json` | 自定义界面正文字体（`textFontFamily`）、代码字体（`codeFontFamily`）与终端字体（`terminalFontFamily`） |
| `config.json` | 保存本机路径与 `contextDefaults` 模型档位兜底通配规则 |
| `status.json` | 实时运行健康诊断快照 |

---

## 🙏 致谢与免责声明

- 部分动态模型能力字段解析与前端汉化工程实践参考了社区开源项目（如 [`antigravity-context-viewer`](https://github.com/elviscjn-cjn/antigravity-context-viewer) 等），特此致谢。
- **非官方声明**：本项目为独立的第三方社区开源增强脚本，与 Google LLC 无任何隶属、合作或官方背书关系。项目不修改 `language_server.exe` 核心二进制，也不分发任何受版权保护的官方客户端文件。

## 📄 开源许可

本项目基于 [MIT License](./LICENSE) 开源。
