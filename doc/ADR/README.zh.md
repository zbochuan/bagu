# 架构决策记录（ADR）

[English](README.md) | 中文

`Accepted` 表示设计决策已采纳。交付状态见[项目路线图](../../README.zh.md)。ADR-0001 与 ADR-0002 保留原始决策背景。后续记录修订的条款以后续记录为准，其余条款继续有效。

## ADR 索引

| 编号 | 标题 | 状态 | 范围 |
| :--- | :--- | :--- | :--- |
| [ADR-0001](0001-product-shape-and-examiner-centric-workspace.zh.md) | 产品形态与考官侧问难工作台 | 部分由 ADR-0004–0008 及 ADR-0010 替代 | 产品背景与交互设计 |
| [ADR-0002](0002-local-first-dual-store-and-core-architecture.zh.md) | 本地优先双存储与核心系统架构 | 部分由 ADR-0004–0008 替代 | 技术栈、双存储与编辑器 |
| [ADR-0003](0003-bilingual-documentation-parity-contract.zh.md) | 双语文档一致性契约与 CI 校验门禁 | Accepted | 文档治理 |
| [ADR-0004](0004-card-skill-review-item-and-assessment.zh.md) | 题卡、能力、复习项与评估 | Accepted，部分由 ADR-0010 修订 | 领域模型、FSRS 与训练计划 |
| [ADR-0005](0005-session-lifecycle-and-recovery.zh.md) | 训练会话生命周期、引导式复盘与恢复 | Accepted，部分由 ADR-0010 修订 | 模式、状态转移、结算与交付范围 |
| [ADR-0006](0006-runner-trust-boundary-and-data-privacy.zh.md) | 执行器信任边界与本地数据隐私 | Accepted | 代码执行、张量判题与数据访问 |
| [ADR-0007](0007-rubrics-evidence-and-evaluation.zh.md) | 评分标准、证据与评估质量 | Accepted | 评分、验证与校准 |
| [ADR-0008](0008-content-revisions-and-index-sync.zh.md) | 题库版本管理与索引同步 | Accepted | 题卡身份、快照与发布 |
| [ADR-0009](0009-bidirectional-doc-code-sync-and-ci-gates.zh.md) | 代码与文档双向同步契约及 CI 门禁体系 | Accepted | 实时架构目录、契约等价与协同变更 CI |
| [ADR-0010](0010-desktop-english-first-and-goal-oriented-navigation.zh.md) | 桌面端范围、英文优先界面、按目标组织的导航与每日计划 | Accepted | 支持设备、界面语言、导航、训练计划器输入与界面基线 |

## 生命周期规则

- 保留已采纳记录的历史决策背景。重大变更新建 ADR。整体替代时标记 `Superseded by ADR-XXXX`。部分替代时链接新决策，在新旧记录中标明修订范围。
- 遵循[双语对齐契约](../i18n/translation-rules.zh.md)。同步更新 `.md`、`.zh.md` 与 `.i18n.yaml`，并运行 `pnpm run verify-translation-pairing`。
- 领域概念遵循[统一术语表](../i18n/terminology.md)。
