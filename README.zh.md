# bagu

[English](README.md) | 中文

**bagu** 是面向 AI 工程岗位的本地优先面试训练工作台。你可以用 NumPy 手写自注意力，运行掩码与张量形状测试，回答追问，再用 FSRS 安排复习。

**v0.1 alpha** 内置 20 张题卡和 3 份速查表。无需模型或 API 密钥就能完成一次训练。应用默认使用内置追问和静态评分标准。设置页可以保存模型服务商配置，考官和评估器暂未使用这些配置。

## 快速开始

在 macOS 或 Linux 上准备好 Node.js 24、pnpm 12、uv 和 Python 3.12，然后在仓库根目录执行以下命令。

```bash
pnpm install --frozen-lockfile
uv sync --project runner --python 3.12 --locked
pnpm sync-content
pnpm dev
```

打开[今日作战台](http://127.0.0.1:3000)。修改 [content/](content/) 中的题卡后，重新执行 `pnpm sync-content` 或点击 **Sync Content**。已有训练会话会保留开始时的题卡快照。

> **只运行你信任的代码。** 提交的 Python 代码使用本机账户权限执行。虚拟环境仅隔离依赖，不提供安全沙盒。请让服务只监听本机回环地址。内置题卡使用 Python 和 NumPy。如需 PyTorch，可运行 `uv sync --project runner --locked --extra torch`。

## 第一次练习

1. **选题。** 打开[手撕代码工作台](http://127.0.0.1:3000/coding)，搜索 `attention.self`，选择练习模式 **Practice**，点击 **Start**。学习模式可以查看参考答案，跳过 FSRS 评级。
2. **手写并测试。** CodeMirror 6 支持 Vim 和三档辅助轮。点击 **Run Code** 查看各个测试用例的结果。保存后刷新页面，代码、回答草稿和测试结果都会恢复。
3. **解释思路。** 测试通过后回答考官追问。遇到卡点时，选择 **Give Up / Reveal Solution** 保存本次作答并进入引导式复盘。
4. **复盘并安排复习。** 选择 **Offline / Static Rubric**，逐项手动评分，未测试的评分点留作未考察。确认回忆等级后会更新 FSRS，也可以跳过评级，保留原有排期。

[AI 八股拷打室](http://127.0.0.1:3000/bagu)支持文字作答与追问。[语法微操](http://127.0.0.1:3000/drills)提供短时 Python 和 NumPy 练习。在[历史记录](http://127.0.0.1:3000/history)中可以重新打开训练会话，或删除原始证据并保留复习排期。

## 当前功能与版本规划

| 阶段 | 产品范围 |
| :--- | :--- |
| v0.1 alpha | 6 道 AI 手撕、4 道算法、6 道理论和 4 道语法微操。支持今日队列、本地评测、草稿恢复、手动复盘和 FSRS。 |
| v0.2 | 自动推荐语法微操、跨题能力画像、真模拟面模式，以及按可用时间、目标岗位与面试日期制定的每日计划。 |
| v0.3 | 发布前须审核的 AI 一键结构化入库、能力雷达、活跃热力图与负荷预测。 |

项目面需单独决定资料权限与评价方式。详见[交付范围与验收条件](doc/ADR/0005-session-lifecycle-and-recovery.zh.md)。

## 架构与决策

应用使用 Next.js 和 TypeScript，题卡由 `content/` 中的 Markdown 和 YAML 定义。Drizzle 将训练会话、评估和复习历史写入 SQLite 数据库 `data/bagu.db`。可通过 `BAGU_DB_PATH` 指定其他数据库路径。隐私策略默认为仅本地。工作区导出文件可能包含代码和回答，请妥善保管。

| 决策 | 核心内容 |
| :--- | :--- |
| [ADR-0004](doc/ADR/0004-card-skill-review-item-and-assessment.zh.md) | 题卡承载练习，能力串联多道题，复习项独立排期。 |
| [ADR-0005](doc/ADR/0005-session-lifecycle-and-recovery.zh.md) | 训练模式、失败路径、断点恢复与单次结算。 |
| [ADR-0006](doc/ADR/0006-runner-trust-boundary-and-data-privacy.zh.md) | Python/NumPy/PyTorch 可信本地执行、张量判题与主动启用云端访问。虚拟环境仅隔离依赖。 |
| [ADR-0007](doc/ADR/0007-rubrics-evidence-and-evaluation.zh.md) | 评分标准、证据、用户纠正与评估回归测试。 |
| [ADR-0008](doc/ADR/0008-content-revisions-and-index-sync.zh.md) | 稳定标识、版本快照、归档与候选内容发布。 |

[完整 ADR 索引](doc/ADR/README.zh.md)还收录了[初始产品设计](doc/ADR/0001-product-shape-and-examiner-centric-workspace.zh.md)、[技术架构基线](doc/ADR/0002-local-first-dual-store-and-core-architecture.zh.md)与[双语文档一致性契约](doc/ADR/0003-bilingual-documentation-parity-contract.zh.md)。

## 开发与 CI

完成安装后，可运行以下检查。Playwright 使用 Webpack 构建生产版本，在 3197 端口启动服务，并使用独立的 SQLite 数据库。在已安装 Google Chrome 的 macOS 上，测试会使用 Chrome。

```bash
pnpm check:lines
pnpm typecheck
runner/.venv/bin/python -m pytest runner
pnpm test
pnpm eval:check
pnpm exec playwright install chromium
pnpm test:e2e
```

[应用 CI](.github/workflows/ci.yml) 会在推送和 Pull Request 时运行。每个文本文件最多 500 行，空行和注释都计入。自动生成的锁文件 `pnpm-lock.yaml` 和 `runner/uv.lock` 除外。

## 文档校验

```bash
# 校验所有双语文档及章节哈希
pnpm run verify-translation-pairing

# 同步修改两种语言后重新签发记录并复核
pnpm run verify-translation-pairing --write
pnpm run verify-translation-pairing
```
