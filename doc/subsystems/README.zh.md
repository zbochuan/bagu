# 子系统参考手册索引

[English](README.md) | 中文

下方每篇手册分别维护 `scripts/doc-code-map.json` 中一个子系统的实时行为契约、`ts type-equiv` 类型声明、可编译 `ts check` 示例及归属源码路径。`scripts/verify-doc-catalog.mjs` 强制保证本索引与所有子系统页面保持 1:1 双射。

## 子系统列表

| 子系统手册 | 归属代码范围 | 核心入口文件 |
| :--- | :--- | :--- |
| [content-and-cards.md](content-and-cards.zh.md) | Markdown/YAML 题卡解析、快照哈希计算、热题 100 元数据与 SQLite 索引同步 | `src/core/contracts/card.ts`、`src/core/content/index.ts`、`src/infrastructure/content/sync.ts` |
| [session-and-scheduling.md](session-and-scheduling.zh.md) | 会话状态机、防抖草稿检查点、单次结算、FSRS 间隔重复排期与整库 JSON 备份 | `src/core/contracts/common.ts`、`src/core/contracts/session.ts`、`src/core/session/fsm.ts`、`src/core/ports.ts`、`src/infrastructure/db/schema.ts` |
| [runner-and-privacy.md](runner-and-privacy.zh.md) | 受控 Python 3.12 执行器、张量与数值判题器、回环/CSRF 守卫与敏感信息脱敏 | `src/core/contracts/runner.ts`、`src/infrastructure/runner/python-runner.ts`、`src/infrastructure/security/request-guard.ts`、`runner/execute.py` |
| [examiner-and-assistant.md](examiner-and-assistant.zh.md) | 苏格拉底考官、评分标准评估器、离线静态回退与 Codex/Claude CLI 订阅连接 | `src/core/contracts/llm.ts`、`src/core/subscriptions.ts`、`src/application/examiner.ts`、`src/application/evaluation.ts` |
| [web-arenas.md](web-arenas.zh.md) | Next.js 页面路由、CodeMirror 6 + Vim 三档辅助轮、CSRF 客户端与会话 Hook | `src/components/lib/api-client.ts`、`src/components/lib/usePracticeSession.ts`、`src/components/editor/CodeEditor.tsx` |
| [ci-and-governance.md](ci-and-governance.zh.md) | 并行门禁调度器、双语配对校验、契约等价校验、目录双射与 GitHub Actions 工作流 | `scripts/run-doc-gates.mjs`、`scripts/verify-doc-code-coupling.mjs`、`scripts/verify-type-equiv.mjs` |

## 同步开发流程

- 在同一次变更中同步修改受影响的源码文件及其对应的中英文 `.md` 与 `.zh.md` 子系统手册。
- 执行 `pnpm run doc:sync:stamp` 更新 `.i18n.yaml` 哈希与 `doc/code-doc-sync.yaml` 同步账本，再运行 `pnpm run doc:sync` 验证全部 7 项门禁。
