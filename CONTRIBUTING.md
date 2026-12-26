# 参与 agy-enhance · Contributing

[中文首页](./README.md) · [English](./README.en.md) · [提交 Issue / Open an issue](https://github.com/540-540-540/agy-enhance/issues/new/choose)

欢迎用中文或英文提交 Issue 和 Pull Request。Chinese and English are both welcome.

## 反馈问题 · Reporting issues

请附上客户端版本、补丁版本、Windows 与 Python 版本、最短复现步骤、预期和实际结果。上下文问题请区分所选档位和客户端回报值，翻译问题请说明是否已启用原生中文。提交前删去账号、聊天内容、密钥、个人路径及会话标识。请勿上传完整日志、配置、数据库或官方客户端文件。

Include versions, reproduction steps and the expected and actual results. For context issues, separate the selected target from the reported limit. For translations, include the original label and whether native Chinese is enabled. Remove personal data and secrets. Keep logs, conversations, local configuration and client binaries out of public reports.

## 本地验证 · Local checks

在仓库根目录使用 Node.js 18+ 和 Python 3.10+。常规回归无需安装补丁。

```powershell
node tests/verify.cjs
python -B -m unittest discover -s tests -p test_uninstall.py
git diff --check
```

- 修改模型选择时，覆盖自动最大、固定档、跟随官方默认、不同模型独立记忆和无可靠上限时的回退。验证参数与实际窗口回报时要标明测试方式。
- 修改翻译时检查原生中文、旧版中文与切回英文。检查聊天正文和代码是否保持原样。
- 修改加载器时覆盖当前 Hub、错误端口、访客页面和旧版 HTTPS。请勿提交 `app.asar`、`language_server.exe` 或用户运行目录。
- 修改安装或卸载时，使用隔离环境检查配置、备份及还原结果。避免在日常客户端上测试清空目录。
- 提交时说明改动、测试环境和未验证项。模拟 ASAR 测试与真实客户端验收请分别记录。

Run the checks above from the repository root. Cover preset changes, persistence and unknown model limits when modifying the picker. Describe the change and test environment in your PR. Distinguish simulated tests from live app checks and note anything untested. Never commit local configuration or proprietary app files.

## 版本与文档 · Version and documentation

- 核对 `package.json`、`enhancements.js`、更新记录首项与两份 README 徽章。保留旧版记录和兼容性测试的原始版本号。源码回归会检查版本与首页资源。
- 新的实测数据请标明客户端版本和方法。历史数据见[实测记录](./docs/checkpoints.md)。预览只使用模拟示例，分别检查两种配色和窄屏。
- Keep the package, renderer, newest changelog entry and both README badges in sync. Date measurements and record the tested app version. Keep historical results and compatibility fixtures tied to their original versions. Preview both color schemes at narrow widths.

[GitHub 表单格式 / Issue form syntax](https://docs.github.com/en/communities/using-templates-to-encourage-useful-issues-and-pull-requests/syntax-for-issue-forms)
