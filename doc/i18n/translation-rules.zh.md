# 双语文档与翻译对齐规则

[English](translation-rules.md) | 中文

本仓库维护严格同步的**英文**与**简体中文**双语文档，整体机制借鉴自 `deepseek-ai/deepseek-harness` 的双语对齐契约。

## 1. 核心原则

- **同等权威**：中英文版本具有同等效力，不存在主从关系。修改可以从英文或中文任意一侧发起，另一侧必须在同一个提交或 Pull Request 中同步更新。
- **语义完全一致**：中英文必须表达完全相同的产品形态、架构约束、前置条件、边界情况与权衡取舍，严禁在单侧悄悄增删任何主张。
- **术语严格统一**：所有领域核心概念必须遵循 [`terminology.md`](terminology.md) 中定义的标准中英映射。
- **地道技术行文**：避免生硬的逐字直译。英文与中文都应保持精炼、专业的工程规格文风，同时完整保留每一条语义子句。

## 2. 同级三元组文件结构

所有受控文档（除 `doc/i18n/terminology.md` 外的 `doc/` 全部文档，以及根目录 `README`）都由同一目录下的三个同级文件组成：

| 文件模式 | 职责 | 权威性 |
| :--- | :--- | :--- |
| `<name>.md` | 英文文档 | 同等权威 |
| `<name>.zh.md` | 简体中文文档 | 同等权威 |
| `<name>.i18n.yaml` | 逐节 SHA-256 一致性校验记录 | 由脚本自动生成 |

不要拆分独立的 `en/` 或 `zh/` 语言子目录，也不要在单个 ADR 文件内混排中英文段落。

## 3. 结构级 1-to-1 对齐要求

为了确保中英文文档逐节对齐，`scripts/verify-translation-pairing.mjs` 会以机械化方式强制校验以下五项：

1. **三元组完整性**：每个受控文档的三份同级文件必须齐全。
2. **语言切换链接**：一级标题（H1）后的第一行非空内容，英文文档必须为 `English | [中文](<name>.zh.md)`，中文文档必须为 `[English](<name>.md) | 中文`。
3. **标题层级一致**：总章节数量以及每一个标题的层级序列（`H1` 至 `H6`）必须 1-to-1 完全匹配。
4. **块级结构一致**：在每一个章节内部，代码块数量与语言标记、Markdown 表格数量与 `列数 x 行数` 维度、无序列表项数量、有序列表项数量必须完全一致。
5. **章节哈希一致**：`<name>.md` 与 `<name>.zh.md` 每一节的 SHA-256 哈希必须与 `<name>.i18n.yaml` 中记录的值完全吻合。

## 4. 标准编写与同步流程

每当新增或修改任意受控文档时，请按以下步骤执行：

```bash
# 1. 同步修改 <name>.md 与 <name>.zh.md，确保语义与结构严格一致。
# 2. 校验结构并将最新的章节哈希写入 <name>.i18n.yaml：
pnpm run verify-translation-pairing --write doc/ADR/0001-product-shape-and-examiner-centric-workspace.md

# 3. 运行全量只读校验门禁（与 GitHub Actions CI 完全一致）：
pnpm run verify-translation-pairing
```

如果任何改动只修改了单侧语言而未同步另一侧并重新签发 `.i18n.yaml`，`.github/workflows/docs-i18n.yml` 中的 CI 门禁将立即报错拦截。
