# CI 与文档双向治理子系统

[English](ci-and-governance.md) | 中文

**ci-and-governance** 子系统负责执行 500 行文件上限、中英文双语一致性、代码与文档双向同步校验，以及 [ADR-0003](../ADR/0003-bilingual-documentation-parity-contract.zh.md) 和 [ADR-0009](../ADR/0009-bidirectional-doc-code-sync-and-ci-gates.zh.md) 定义的 GitHub Actions 流水线。

## 1. 归属源码范围

- **并行门禁调度器与扫描基础库**：`scripts/run-doc-gates.mjs`、`scripts/doc-sync-shared.mjs`、`scripts/ts-source-scan.mjs`、`scripts/translation-markdown.mjs`
- **专项校验门禁**：`scripts/check-file-lines.mjs`、`scripts/verify-translation-pairing.mjs`、`scripts/verify-doc-links.mjs`、`scripts/verify-doc-catalog.mjs`、`scripts/verify-type-equiv.mjs`、`scripts/verify-doc-typecheck.mjs`、`scripts/verify-doc-code-coupling.mjs`
- **归属与契约清单**：`scripts/doc-code-map.json`、`scripts/type-equiv.manifest.json`、`package.json`（含数学排版依赖 `katex` 和本地字体依赖 `geist`）
- **GitHub Actions 工作流**：`.github/workflows/ci.yml`、`.github/workflows/doc-code-sync.yml`、`.github/workflows/docs-i18n.yml`

## 2. 门禁执行矩阵

`pnpm run doc:sync` 并行执行以下七项确定性校验：

| 门禁标识 | 执行脚本 | 阻断条件 |
| :--- | :--- | :--- |
| `file-lines` | `scripts/check-file-lines.mjs` | 任意非锁文件文本超过 500 行 |
| `translation-pairing` | `scripts/verify-translation-pairing.mjs` | 缺失中英文或 YAML 兄弟文件、结构不对称或 `.i18n.yaml` 章节哈希未重签发 |
| `doc-links` | `scripts/verify-doc-links.mjs` | Markdown 相对链接或锚点失效、含 `#L123` 行号引用、行内仓库路径不存在、源码 `doc/` 引用失效或入口缺少 `@see` 标注 |
| `doc-catalog` | `scripts/verify-doc-catalog.mjs` | 代码与 `doc/architecture.zh.md` 在 API 路由、HTTP 方法、页面、SQLite 表字段、脚本、题卡数量或源码归属上出现任何偏差 |
| `type-equiv` | `scripts/verify-type-equiv.mjs` | 任意 `ts type-equiv` 代码块与 TypeScript 源码声明或 1:1 清单不一致 |
| `doc-typecheck` | `scripts/verify-doc-typecheck.mjs` | 任意 `ts check` 代码块无法通过 `tsconfig.json` 的 `tsc --noEmit` 类型检查 |
| `doc-code-coupling` | `scripts/verify-doc-code-coupling.mjs` | 改了子系统代码未改配对文档、改了文档未改配对代码，或未重签发 `doc/code-doc-sync.yaml` |

PR 与 main 推送并行运行静态检查、Vitest 与评估、默认生产构建、Webpack 浏览器测试及独立 Python 检查。共享安装步骤使用锁定依赖。文档同步负责行数和双语哈希校验，双语工作流单独检查 PR 文件差异。文档门禁的自测随 Vitest 运行。

Playwright 在 1024px 和 1536px 验证导航与主操作，并用 axe 检查这两处的可访问性。夜间和版本标签额外覆盖 1152px、1280px、1440px。浏览器任务失败时保留七天报告、截图和追踪记录。测试只使用临时数据库与模拟助手。

推送以 v 开头的标签后，全部应用检查与文档验证通过才生成 GitHub Release 草稿，附带源码归档、SHA-256 校验和与自动发行说明。发布前人工核对草稿。兼容性测试覆盖早期无个人笔记表的数据库与旧版备份。

## 3. 开发者协同工作流

会话与调度子系统负责 `src/application/plan-drafts.ts`。核验续练流程时，应检查它是否仍将计划关联到复习目标一致的有效草稿。

新增应用模块时，在 `scripts/doc-code-map.json` 中按行为归属登记。例如，`src/application/transfer.ts` 的首次有效迁移检查归考官与助手子系统。提交后运行 `pnpm verify-doc-code-coupling --diff <base> HEAD` 核对整条 PR 的变更范围。

```bash
# 1. 同步修改源码与配对的中英文文档
# 2. 一键重签发全部 .i18n.yaml 记录与 doc/code-doc-sync.yaml 账本
pnpm run doc:sync:stamp

# 3. 在本地运行与 CI 完全一致的并行门禁图
pnpm run doc:sync
```

若某次提交确属不改变外部行为的纯内部重构或纯文案错别字修正，无需改动另一侧文件时，可在 Git 提交说明末尾添加具名声明，例如 `Doc-Sync-Ack: runner-and-privacy -- internal variable rename with no contract or behavior change`。结构、契约等价、目录双射、链接与代码片段编译门禁不接受任何豁免。

## 4. 可编译调用示例

```ts check
import { SafeIdentifierSchema } from "@/core/contracts/common";

const subsystemId = SafeIdentifierSchema.parse("ci-and-governance");
void subsystemId;
```
