# 第三方运行模块来源

- 仓库：https://github.com/khanhlean/codex-antigravity-mcp-plugin
- 固定提交：8dc29375812ad5b32c66f553334a3a0ff7e4d404
- 原文件：src/agy.js；许可：MIT，随同保留 LICENSE。
- 本地修改：四处增加 sessionSettings 参数，将会话级工具拒绝规则交给官方 CLI；沿用试点中已验证的补丁。
- 用途：仅复用进程启动、超时、输出解析和诊断处理。没有引入原版执行、授权、聊天同步模块。
