# agy-enhance

<p align="left">
  <strong>简体中文</strong> · <a href="./README.en.md">English</a> · <a href="./AGENTS.md">AI 自动部署规范 (AGENTS.md)</a>
</p>

<p align="left">
  <a href="https://github.com/540-540-540/agy-enhance/actions/workflows/ci.yml"><img src="https://github.com/540-540-540/agy-enhance/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <img src="https://img.shields.io/badge/platform-Windows%2010%2F11%20x64-0078D6" alt="Platform" />
  <img src="https://img.shields.io/badge/Antigravity-2.25%20~%202.36.0%2B-success" alt="Antigravity Compatibility" />
  <img src="https://img.shields.io/badge/binary%20patch-none%20(safe)-brightgreen" alt="Zero Binary Patch" />
  <img src="https://img.shields.io/badge/license-MIT-green" alt="License" />
</p>

专为 **Google Antigravity 桌面客户端（Windows）** 打造的轻量、长效、官方自动更新不失效的本地增强套件。聚焦三大核心体验：**全界面精校汉化**、**上下文窗口三维可视化圆环**、**全模型动态最大上下文长度解锁与选择**。

<p align="center">
  <img src="./assets/preview-context.png" width="96%" alt="上下文三维明细卡片与动态档位选择预览" />
</p>
<p align="center">
  <img src="./assets/preview-settings-zh.png" width="96%" alt="全局汉化、原生中文菜单与中英实时切换预览" />
</p>

---

## 🤖 最省心用法：直接丢给 AI 帮你全自动配好

本仓库内置了标准 [`AGENTS.md`](./AGENTS.md) 自动化部署手册与免交互安装器 `install.py`。拿到压缩包后，你甚至不需要自己敲命令——直接把压缩包（或解压后的文件夹）拖给 **Codex / Claude Code / Cursor / Antigravity** 等任意本地 AI 助手，复制发送下面这句话即可：

```text
请解压并阅读里面的 AGENTS.md，按规范帮我在本机自动检查环境、安装配置好这套 Antigravity 增强插件，并跑一遍验收测试告诉我结果。
```

---

## ✨ 核心功能一览

### 1. 全局精校汉化（支持中英一键热切换）
- **1,570+ 条精校词典 + 动态句式引擎**：完整覆盖主界面、设置中心、权限审批、快捷键面板、分屏/工作树、MCP/Hook、自动化及 **Windows 原生窗口顶栏菜单（`文件 | 编辑 | 视图 | 窗口 | 帮助`）与系统托盘菜单**。
- **保留纯正开发者语感**：统一保留英文 `Agent / 子 Agent` 表达（彻底消除“智能体 / 网络代理”混译乱象）；模型名称保留英文代号并自动汉化括号内推理强度（如 `Gemini 4 Carbon（高）`，未来新模型后缀自动适配）。
- **抗版本更新与零误伤**：内置 `O(1)` 大小写与标点归一化哈希索引 + `10,000` 条 LRU 缓存，官方版本改动英文大小写（如 `2.35.x` 大面积改为句首大写）无需改词典即可自动命中；严格物理隔离对话正文、Markdown、代码块、终端与文件路径，绝不误翻代码。
- **随时切回英文**：在 `设置 -> 外观（Appearance）` 顶部直接提供原生风格的 **「界面语言（简体中文 / English）」** 切换下拉框，无需重启即时生效。

### 2. 上下文窗口占用格式化（极简圆环 + K/M 三维明细卡片）
- **零占宽常驻圆环**：在输入框底部模型选择器旁挂载 `18×18` 极简进度圆环，不挤占工具栏空间，超过 `85%` 琥珀色预警、超过 `95%` 红色高水位预警。
- **悬停/点击三维拆解面板**：支持鼠标悬停预览与点击固定（Pin），告别难读的 7 位长整数，直观展示：
  - 百分比标题与圆角进度条（如 `上下文已用 40.8%`）
  - `K / M` 紧凑容量汇总（如 `321.2K / 786.4K（剩余 465.2K）`）
  - 三维 Token 构成明细：**`输入` / `缓存读取` / `输出`** 独立对齐展示
  - 实时状态同步提示：中途切档尚未发消息时提示 `下轮生效上限：XXX`，被服务端封顶时如实提示实测上限。

### 3. 上下文长度自由选择、新模型自适应拉满与思考强度恢复
- **恢复 `2.36.0+` 被隐藏的「思考强度（Thinking effort）」选择**：自动解除新版客户端在主模型菜单与编排模型（Orchestrator）菜单中默认隐藏思考强度档位（低 / 中 / 高 / 极高）的门禁开关，并同步支持中文展示。
- **动态探测模型真实上限（免频繁更新补丁）**：自动调用宿主同源 `GetAvailableModels` 接口并结合步骤 `modelInfo` 元数据，按后端真实裁剪公式 `maxTokens - maxOutputTokens` 动态计算每个模型的最大可用上下文（例如 `Argon → 900K`、`Carbon / Hydrogen → 768K`、`Neon → 512K`，未来发布 `Gemini 5` 或新元素代号自动识别算满）。
- **清爽四档下拉框 + 默认直接拉满**：每个支持的模型旁自动提供 `[默认, 256K, 512K, 模型最高档]`，开箱默认选中最高可用档，并按模型家族全局记忆（不再往配置文件堆积单会话 UUID）。
- **双通道安全请求注入**：同时支持内部服务层包装与 `fetch / WebSocket` 协议层 `SendUserCascadeMessage` 兜底，前端组件树重构也不易失效；切回 `默认` 时干净移除字段，遇到特殊小模型超限自动降档校准。

### 4. 官方升级无感自愈 + 辅助增强
- **外置热加载架构**：所有增强逻辑与词典均存放在用户目录 `~/.antigravity/user-enhancements/`，`app.asar` 内仅注入一行极小引导器并重算官方格式 SHA256 校验块。客户端每次执行官方自动更新后，守护脚本会在重启前自动恢复引导，彻底告别“每次软件更新都要重打补丁”。
- **附加体验优化**：内置跨平台中英文/等宽代码字体美化（`ui-fonts.json` 自动回退 `Microsoft YaHei UI` 与 `Cascadia Mono`，且隔离保护内置 PDF 阅读器排版），并附带 Gemini 模型偶发复读草稿/尾缀无损去重（带「查看原始回复」一键还原按钮）。

---

## 🚀 手动安装与使用教程（30 秒搞定）

### 环境准备
- **操作系统**：Windows 10 / 11 (x64)
- **前置软件**：已安装 Google Antigravity 桌面版，且本机装有 **Python 3.9+**（使用 Python 标准库即可，零第三方依赖）。

### 方式 A：双击脚本一键安装 / 卸载（适合普通用户）
1. 解压压缩包到任意文件夹；
2. 双击运行 **`install.bat`**（若 Antigravity 正在运行，正常关闭并重新打开一次客户端即可生效）；
3. 如需卸载还原官方原版，先关闭 Antigravity，双击运行 **`uninstall.bat`** 即可无损恢复。

### 方式 B：命令行安装与管理（适合开发者）
在解压目录打开 PowerShell 或终端：

```powershell
# 1. 只读预检本机环境（自动探测 Antigravity 路径与 Pythonw）
python install.py --check

# 2. 一键安装 / 升级补丁（自动备份原版 app.asar 并启动更新守护）
python install.py --install --yes

# 3. 查看当前挂载状态与运行健康度
python install.py --status

# 4. 运行自动化回归测试套件（需 Node.js >= 18）
node tests/verify.cjs

# 5. 无损卸载并彻底恢复官方原版（请先关闭 Antigravity）
python install.py --uninstall --purge --yes
```

---

## ⚙️ 个性化配置说明

安装完成后，所有配置文件均位于 `C:\Users\<你的用户名>\.antigravity\user-enhancements\`，修改后在 Antigravity 内点击 **`视图 -> 重新加载窗口`** 即可生效：

| 配置文件 | 作用说明 |
| :--- | :--- |
| `preferences.json` | 保存当前界面语言（`"zh-CN"` 或 `"en"`）以及各模型家族选定的上下文档位（界面上切换会自动同步写入此文件） |
| `ui-fonts.json` | 自定义界面正文字体（`textFontFamily`）、代码字体（`codeFontFamily`）与终端字体（`terminalFontFamily`） |
| `config.json` | 保存本机路径与 `contextDefaults` 模型档位兜底通配规则 |
| `status.json` | 实时运行健康诊断快照（包含当前生效版本、已探测模型数、上下文统计与菜单状态） |

---

## 🛡️ 安全性说明

1. **零改核心二进制**：本工具**不修改、不触碰** `resources/bin/language_server.exe` 或任何原生可执行文件，不拦截账号凭据，无任何外部网络请求。
2. **完整备份与原子操作**：首次挂载每个新版本前自动将官方原版归档备份至 `backups/app-<版本号>.original.asar`，所有配置与状态写入均采用临时文件原子替换（`os.replace`），随时可 100% 字节级还原官方原版。
3. **代码完全透明**：纯 JavaScript + Python 标准库明文源码，无任何混淆或预编译黑盒二进制。

---

## ❓ 常见问题（FAQ）

<details>
<summary><b>Q1：安装时 Antigravity 正开着，需要强行关掉重装吗？</b></summary>

不需要。如果安装时 Antigravity 正在运行，`install.py` 会将全部增强文件部署到位并启动后台守护进程，不会强杀你正在进行的对话。你只需在忙完后**正常关闭一次 Antigravity 等待 2~3 秒再重新打开**，守护进程就会在后台自动完成首次挂载。
</details>

<details>
<summary><b>Q2：以后 Antigravity 官方自动更新后，汉化和上下文菜单会消失吗？</b></summary>

不会。`bootstrap.cjs` 已挂钩官方 `autoUpdater` 退出更新事件，并配合轻量单实例守护进程 `maintain.py --watch`：每当官方安装器替换完新版 `app.asar`，守护进程会自动完成新版本备份与引导重挂。
</details>

<details>
<summary><b>Q3：Google 以后发布新代号的 Gemini 模型，需要等补丁更新才能选高档位上下文吗？</b></summary>

不需要。插件会在运行态自动请求宿主内部的 `GetAvailableModels` 模型能力表，根据官方返回的 `maxTokens` 与 `maxOutputTokens` 自动计算新模型的最大安全输入窗口并默认选中；若特殊小模型被服务端限制，还会自动降档校准。
</details>

---

## 🙏 致谢与免责声明

- 部分动态模型能力字段解析与前端汉化工程实践参考了社区开源项目（如 [`antigravity-context-viewer`](https://github.com/elviscjn-cjn/antigravity-context-viewer) 等），特此致谢。
- **非官方声明**：本项目为独立的第三方社区开源增强脚本，与 Google LLC 无任何隶属、合作或官方背书关系。项目不包含任何受版权保护的官方客户端二进制文件。

## 📄 开源许可

本项目基于 [MIT License](./LICENSE) 开源。
