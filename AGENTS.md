<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Bagu 协作约定

### 开始修改前

- 对照 issue、相关 ADR、doc/code-doc-sync.yaml 中的子系统和现有测试。区分已接受的设计与当前分支已实现的行为。其他 PR 里的功能可能还没合并。
- 用一句话写清用户操作、预期结果和必须保持不变的数据。列出受影响的入口，包括快捷键、深链接、恢复草稿和旧路由。只检查与本次改动相关的路径。
- 修复 review 意见时，优先把复现步骤变成能在旧实现上失败的测试。保留测试并验证修复。无法自动化时，记录复现条件、实际结果及人工验证方法。

### 按改动选择回归场景

- 主操作和导航：覆盖空队列、有到期项但无草稿、多草稿、展开面板和完成态。断言预期动作的名称、数量和点击后的目的地。检查 Enter 与鼠标是否执行同一动作。
- 桌面 UI：遵守 ADR-0010。至少在 1024px 和常规桌面宽度检查换行、遮挡、键盘焦点及悬停。英文默认，检查中文切换和英文回退。用户输入与题卡内容应和界面文案分开检查。
- 练习和评分：检查只有提纲的题卡、未答追问、提示及揭晓边界。隐藏测试数据不能出现在公开预览。Learning 完成时检查全部 FSRS 状态和到期队列，包括新增薄弱点。
- 异步和存储：模拟延迟加载、保存失败、重试、刷新。确认晚到的响应不会覆盖编辑。检查历史快照、证据删除和备份恢复中的相关字段。使用隔离的临时数据库和测试目录。
- 计划：检查延后项不会以新题重新入队，完成只推进所启动的步骤，下一步仍在当前计划中。覆盖刚好够用和预算不足。
- 客户端依赖：沿导入链检查共享模块。文件系统、数据库和密钥留在服务端。涉及麦克风时验证本地识别能力、取消和移出按钮后松开的行为。

### 验证和交付

- 用最小合适的测试层。纯逻辑用 Vitest，持久化用临时 SQLite，布局、导航、焦点和异步交互用 Playwright。当前 Vitest 收集 tests/ 和 src/ 下的 *.test.ts。确认新用例实际执行。
- 应用变更运行 `pnpm lint`、`pnpm typecheck`、`pnpm test`。涉及评估运行 `pnpm eval:check`。涉及 runner 运行 `uv sync --project runner --locked` 和 `runner/.venv/bin/python -m pytest runner`。
- UI、路由或客户端依赖变化运行 `pnpm test:e2e`，该命令包含 Webpack 构建。涉及默认生产构建时另跑 `pnpm build`。两者共用 .next，按顺序运行。
- 行为变化同步英文和中文文档，核对语义后执行 `pnpm doc:sync:stamp`，检查生成文件差异，再执行 `pnpm doc:sync`。遵守 500 行限制。合并主线或 rebase 后重新验证。
- 已提交改动按实际 PR 基线复查。目标为 main 时，运行 `git diff --check origin/main...HEAD` 和 `node scripts/run-doc-gates.mjs --diff "$(git merge-base origin/main HEAD)" HEAD`。另查未提交和暂存差异。仅在行为不变或纯编辑时按规则说明 Doc-Sync-Ack 理由。
- 交付时列出已验证场景、实际执行命令、未跑项和原因。回复 review 时逐条关联测试名或人工验证结果。不要通过删除断言、跳过测试或单独刷新哈希掩盖失败。

### 独立审核

- 审核者从 issue 和 ADR 推导预期结果，先写出能推翻实现的反例，再读实现与已有测试。检查直接入口、恢复路径、失败路径和边界输入。
- 对每个发现给出影响、代码位置、复现步骤、实际与预期结果。区分已复现的问题和待验证风险。没有发现也要说明未覆盖范围。
- 审核与实现分开进行。不要自行批准自己的变更。没有独立审核时明确注明。
