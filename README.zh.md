# bagu

[English](README.md) | 中文

**bagu** 是面向 AI 工程岗位的自托管、本地优先面试训练工作台。你可以独立手写代码、应对考官追问，再用一道变式题检验上次卡住的地方。

> **项目处于设计阶段。** 仓库已包含产品与架构决策，以及可运行的文档校验工具。应用、种子题库与 Python 执行器尚待实现，当前没有 `pnpm dev` 启动入口。

## 一次 Self-Attention 练习

1. **从今日作战台开始。** 继续上次的草稿、打开到期复习项，或选择入门题。需要讲解时选学习模式，检验独立作答时选练习模式。
2. **手写并测试。** 手撕代码工作台采用 CodeMirror 6 与 Vim，编辑器辅助轮可选 L1 复健、L2 笔试、L3 裸写。另可向考官请求思路、关键 API 或伪代码提示。
3. **接受追问或处理卡点。** 测试通过后，考官可能追问为什么要缩放注意力分数。如果填充掩码广播失败，可以结束本轮作答，进入引导式复盘，找出第一个对不上的维度。超时也能复盘。
4. **核对证据。** 查看每项判断对应的回答或测试。未问到的内容标为未考察。只为实际尝试的复习项评回忆等级，掩码专项可另择时间练习。
5. **换题再试。** 下一次不看提示，处理形状不同的掩码。同时关注已确认薄弱点的独立变式通过率和实际复测覆盖率。

纯文字的 AI 八股拷打室沿用同一套证据和复习规则。遇到模糊回答时可追问 2–4 轮，再展示要点对照复盘。语法微操则针对单个 Python 或 PyTorch 操作开展短时训练。

## 版本规划

| 阶段 | 产品范围 |
| :--- | :--- |
| v0.1 | 今日队列、本地编辑与评测、手撕和理论问答、手动复盘、会话恢复与 FSRS。计划精选 20 张题卡，涵盖 AI 手撕 6 道、算法 4 道、理论 6 道、语法 4 道。 |
| v0.2 | 自动推荐语法微操、跨题能力画像、真模拟面模式，以及按可用时间、目标岗位与面试日期制定的每日计划。 |
| v0.3 | 发布前须审核的 AI 一键结构化入库、能力雷达、活跃热力图与负荷预测。 |

项目面需单独决定资料权限与评价方式。详见[交付范围与验收条件](doc/ADR/0005-session-lifecycle-and-recovery.zh.md)。

## 架构与决策

采用 Next.js 与 TypeScript 模块化单体。Markdown/YAML 管理已发布题库，SQLite 与 Drizzle 保存本地作答和复习历史。应用控制状态转移与写入，模型提供追问和评估建议。默认采用仅本地模式。即使没有模型也能手动复盘。

| 决策 | 核心内容 |
| :--- | :--- |
| [ADR-0004](doc/ADR/0004-card-skill-review-item-and-assessment.zh.md) | 题卡承载练习，能力串联多道题，复习项独立排期。 |
| [ADR-0005](doc/ADR/0005-session-lifecycle-and-recovery.zh.md) | 训练模式、失败路径、断点恢复与单次结算。 |
| [ADR-0006](doc/ADR/0006-runner-trust-boundary-and-data-privacy.zh.md) | Python/NumPy/PyTorch 可信本地执行、张量判题与主动启用云端访问。虚拟环境仅隔离依赖。 |
| [ADR-0007](doc/ADR/0007-rubrics-evidence-and-evaluation.zh.md) | 评分标准、证据、用户纠正与评估回归测试。 |
| [ADR-0008](doc/ADR/0008-content-revisions-and-index-sync.zh.md) | 稳定标识、版本快照、归档与候选内容发布。 |

[完整 ADR 索引](doc/ADR/README.zh.md)还收录了[初始产品设计](doc/ADR/0001-product-shape-and-examiner-centric-workspace.zh.md)、[技术架构基线](doc/ADR/0002-local-first-dual-store-and-core-architecture.zh.md)与[双语文档一致性契约](doc/ADR/0003-bilingual-documentation-parity-contract.zh.md)。

## 文档校验

```bash
# 校验所有双语文档及章节哈希
pnpm run verify-translation-pairing

# 同步修改两种语言后重新签发记录并复核
pnpm run verify-translation-pairing --write
pnpm run verify-translation-pairing
```
