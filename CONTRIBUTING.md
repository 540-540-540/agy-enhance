# 参与 agy-enhance · Contributing

欢迎用中文或英文提交 [Issue](https://github.com/540-540-540/agy-enhance/issues/new/choose) 和 Pull Request。Chinese and English are both welcome.

## 反馈问题 · Reporting issues

请附上客户端版本、补丁版本、Windows 与 Python 版本、最短复现步骤、预期和实际结果。翻译问题请给出原文和所在页面。提交前删去账号、聊天内容、密钥、个人路径及会话标识。请勿上传完整日志、配置、数据库或官方客户端文件。

Include versions, reproduction steps and the expected and actual results. For translations, include the original UI label and its location. Remove personal data and secrets. Keep logs, conversations, local configuration and client binaries out of public reports.

## 本地验证 · Local checks

在仓库根目录使用 Node.js 18+ 和 Python 3.10+。常规回归无需安装补丁。

```powershell
node tests/verify.cjs
python -B -m unittest discover -s tests -p test_uninstall.py
git diff --check
```

- 修改翻译时检查中文显示、切回英文，以及聊天正文和代码是否保持原样。
- 修改加载器时覆盖当前 Hub、错误端口、访客页面和旧版 HTTPS。请勿提交 `app.asar`、`language_server.exe` 或用户运行目录。
- 修改安装或卸载时，使用隔离环境检查配置、备份及还原结果。避免在日常客户端上测试清空目录。
- 提交时说明改动、测试环境和未验证项。模拟 ASAR 测试与真实客户端验收请分别记录。

Run the checks above from the repository root. Describe the change and test environment in your PR. Distinguish simulated tests from live app checks and note anything untested. Never commit local configuration or proprietary app files.
