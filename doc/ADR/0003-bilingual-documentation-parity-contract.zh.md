# ADR-0003：双语文档一致性契约与 CI 校验门禁

[English](0003-bilingual-documentation-parity-contract.md) | 中文

| 字段 | 内容 |
| :--- | :--- |
| 状态 | Accepted |
| 日期 | 2026-12-28 |
| 范围 | 文档治理、双语对齐校验与 GitHub Actions CI |

## 1. 背景

`bagu` 的全部架构决策记录（`doc/ADR/`）、文档治理规则（`doc/i18n/`）以及仓库入口文档（`README`）均同步维护**英文**与**简体中文**两个版本。如果没有机械化的自动化约束，双语仓库在高频迭代中必然出现静默漂移：一侧文档已经更新了产品形态或架构约束，而另一侧仍停留在过期描述。

为了以确定性手段杜绝这一问题，我们调研并采用了已在 `deepseek-ai/deepseek-harness` 中经过验证的**双语对齐契约（Bilingual Pairing Contract）**。

## 2. 决策

### 2.1 同级三元组契约

除并排对照中英术语的 [`doc/i18n/terminology.md`](../i18n/terminology.md) 外，每一个受控文档单元均以三个同级文件的形式存放于同一目录：

- `<name>.md` — 具备同等权威的英文文档。
- `<name>.zh.md` — 具备同等权威的简体中文文档。
- `<name>.i18n.yaml` — 由脚本自动生成的一致性校验记录，保存整篇文档与每一个章节的中英文 SHA-256 哈希。

中英文具有**同等权威**。改动可从任意一侧发起，但合并前必须将另一侧同步至语义完全一致，并重新签发 `<name>.i18n.yaml`。

### 2.2 机械化校验脚本（`scripts/verify-translation-pairing.mjs`）

零外部依赖的 Node.js CLI（`pnpm run verify-translation-pairing`）对全部受控文档对强制执行五项确定性检查：

1. **三元组完整性**：任意 `.md`、`.zh.md` 或 `.i18n.yaml` 缺失或出现孤立文件时立即报错。
2. **标准语言切换链接**：一级标题 H1 后紧邻的第一行非空文本必须为 `English | [中文](<name>.zh.md)` 或 `[English](<name>.md) | 中文`。
3. **章节层级 1-to-1 对齐**：中英文的总章节数与每一个标题层级序列（`H1`–`H6`）必须完全一致。
4. **块级结构 1-to-1 对齐**：在每一章节内部，代码块数量与语言标记、Markdown 表格数量与 `列数 x 行数` 维度、无序列表项数量、有序列表项数量必须严格一一对应。
5. **逐节 SHA-256 漂移检测**：将每一节规范化后的内容哈希与 `<name>.i18n.yaml` 比对。若仅修改单侧而未同步另一侧并执行 `pnpm run verify-translation-pairing --write`，脚本将立即失败并精确指出发生漂移的章节序号与标题。

### 2.3 GitHub Actions CI 门禁（`.github/workflows/docs-i18n.yml`）

每次向 `main` 分支 `push` 或在 `pull_request` 中触及 `doc/`、`README*` 或校验脚本时，都会自动触发 **Docs Bilingual Parity CI** 工作流：

- 以只读模式运行 `node scripts/verify-translation-pairing.mjs`，强制校验三元组完整性、结构对齐与逐节哈希一致。
- 在 Pull Request 阶段执行三元组守卫，拦截任何修改了 Markdown 却未更新 `.i18n.yaml` 的提交，并在 diff 中仅出现单侧语言文件时显式输出告警。

## 3. 影响与权衡

### 正面收益

- 从工程机制上杜绝中英文产品形态与架构决策在提交或 PR 中静默脱节。
- 校验脚本零外部依赖，CI 执行仅需数秒，且本地与云端行为完全一致。
- 逐节哈希能精确定位发生漂移的具体章节，大幅降低人工与 AI Agent 双语复核成本。

### 权衡与风险

- **机械校验与语义等价的边界**：哈希与结构校验能确保双方同步修改且结构完全一致，而真正的语义等价仍需依赖 [`doc/i18n/translation-rules.zh.md`](../i18n/translation-rules.zh.md)、[`doc/i18n/terminology.md`](../i18n/terminology.md) 与 PR 评审共同保障。
- **显式签发步骤**：每次修改双语文档后都必须执行 `pnpm run verify-translation-pairing --write` 更新哈希；若遗漏此步，CI 将按设计主动拦截。
