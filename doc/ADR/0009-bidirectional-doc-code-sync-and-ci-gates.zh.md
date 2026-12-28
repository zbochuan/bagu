# ADR-0009：代码与文档双向同步契约及 CI 门禁体系

[English](0009-bidirectional-doc-code-sync-and-ci-gates.md) | 中文

| 字段 | 内容 |
| :--- | :--- |
| 状态 | 已采纳（Accepted） |
| 日期 | 2026-12-28 |
| 覆盖范围 | 文档分层架构、代码与文档双向耦合机制及 GitHub Actions CI |

## 1. 背景

[ADR-0003](0003-bilingual-documentation-parity-contract.zh.md) 解决了中英文双语文档之间的漂移问题，但在高频迭代中仍存在两类更隐蔽的失步风险：

1. **改了代码未改文档**：新增 API 路由、SQLite 字段、契约属性或子系统行为后，架构与参考文档仍停留在旧实现。
2. **改了文档未改代码**：在 Markdown 中修改了接口规格、目录表或内嵌类型契约，但对应的源码实现并未落地。

为从机制上双向阻断上述失步，我们结合 `bagu` 模块化单体形态，精选并改造了 `deepseek-ai/deepseek-harness` 中经过验证的文档同步与 CI/CD 工程实践。

## 2. 决策

### 2.1 单一事实归属的文档分层

每类工程事实只保留一个权威归属位置：

- **架构决策记录（`doc/ADR/`）**：记录长期有效的设计取舍与原因；后续演进通过新 ADR 增量修订，保留历史脉络。
- **系统架构全景表（[`doc/architecture.zh.md`](../architecture.zh.md)）**：承载受机器审计的页面路由、BFF 接口与 HTTP 方法、SQLite 表与字段、内容库数量及 `package.json` 脚本的 1:1 目录。
- **子系统参考手册（[`doc/subsystems/`](../subsystems/README.zh.md)）**：承载各子系统的行为契约、逐字等价的 `ts type-equiv` 声明与可编译的 `ts check` 示例，并与 `scripts/doc-code-map.json` 保持 1:1 映射。

### 2.2 五重自动化双向校验门禁

`pnpm run doc:sync`（`scripts/run-doc-gates.mjs`）并行执行以下双向同步校验门禁：

| 门禁 | 代码 -> 文档约束 | 文档 -> 代码约束 |
| :--- | :--- | :--- |
| `verify-type-equiv` | 修改受控 TypeScript Schema、类型或端口而未同步更新文档中的 `ts type-equiv` 块时直接失败 | 修改 Markdown 中的 `ts type-equiv` 块而未同步修改源码声明时直接失败 |
| `verify-doc-catalog` | 新增或修改 API 路由、HTTP 方法、页面、SQLite 字段、脚本、题卡数量或未归属源文件时直接失败 | 在文档中列出不存在的路由、方法、页面、字段、脚本或失效通配规则时直接失败 |
| `verify-doc-links` | 各子系统核心入口源码必须标注 `@see`，且源码中所有 `doc/` Markdown 引用必须可达 | 文档中所有相对链接、`#anchor` 标题锚点与行内仓库路径必须真实存在，禁止脆弱的 `#L123` 行号链接 |
| `verify-doc-typecheck` | 破坏被 `ts check` 示例调用的 TypeScript 导出签名会导致编译失败 | 在 `ts check` 示例中调用尚未实现的源码接口会触发 `tsc --noEmit` 报错 |
| `verify-doc-code-coupling` | 修改子系统源码而未同步更新配对文档并签发 `doc/code-doc-sync.yaml` 会同时阻断工作树校验与 Git Diff 校验 | 修改子系统或架构文档而未同步更新配对代码并签发 `doc/code-doc-sync.yaml` 会同时阻断工作树校验与 Git Diff 校验 |

### 2.3 CI/CD 流水线工程规范

我们从 `deepseek-ai/deepseek-harness` 引入四项关键 CI/CD 实践：

- **独立极速门禁工作流（`.github/workflows/doc-code-sync.yml`）**：在全仓任意 `push` 与 `pull_request` 上触发（消除原先仅监听 `doc/**` 的路径盲区），在数秒内拦截代码-文档双向漂移与 `git diff --check` 空白符错误。
- **旧任务自动取消与最小权限**：所有工作流统一声明 `permissions: contents: read`、`persist-credentials: false` 以及基于分支引用的 `concurrency` 自动取消策略。
- **本地与 CI 共享同一调度器**：本地 `pnpm run doc:sync` 与 GitHub Actions 执行完全一致的 `scripts/run-doc-gates.mjs` 门禁图。
- **可审计的窄豁免机制**：结构、契约、目录双射、链接与类型编译门禁不允许任何绕过；在 `--diff` 协同变更检查中，不改变外部行为的纯内部重构或纯文字勘误须在提交说明中附带 `Doc-Sync-Ack: <subsystem-id> -- <reason>` 并由 CI 公示。

## 3. 影响与权衡

### 积极影响

- 在类型契约、接口路由、数据库表结构、脚本目录、双向引用与子系统正文层面实现了代码与文档的对称闭环校验。
- 零额外 npm 运行时依赖：所有校验器直接运行在 Node.js 24+ 与工作区原生 TypeScript 7 编译器之上。
- 自测套件（`tests/ci/doc-code-sync.test.ts`）持续验证正向与反向失步用例均会被确定性拒绝。

### 权衡与风险

- **显式签发步骤**：开发者同步修改配对代码与文档后，提交前需执行 `pnpm run doc:sync:stamp` 更新 `.i18n.yaml` 与 `doc/code-doc-sync.yaml`。
- **纯重构提交规范**：不涉及行为变化的内部重构或纯文案纠错，需按规范在提交信息中声明具名 `Doc-Sync-Ack` 原因。
