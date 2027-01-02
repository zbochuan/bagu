# bagu

[English](README.md) | 中文

**bagu** 是面向 AI 工程岗位的本地优先面试训练工作台。你可以用 NumPy 手写自注意力，运行掩码与张量形状测试，回答追问，再用 FSRS 安排复习。

**v0.1 alpha** 内置 129 张题卡和 4 份速查表。无需模型或 API 密钥就能完成一次训练。应用默认使用内置追问和静态评分标准。[算法题库](http://127.0.0.1:3000/library?tab=algorithms)包含[力扣热题 100](https://leetcode.cn/studyplan/top-100-liked/)，可按题号或中英文题名搜索、按专题和难度筛选，并查看本地练习通过进度。

## 快速开始

在 macOS 或 Linux 上准备好 Node.js 24、pnpm 12、uv 和 Python 3.12，然后在仓库根目录执行以下命令。

```bash
pnpm install --frozen-lockfile
uv sync --project runner --python 3.12 --locked
pnpm sync-content
pnpm dev
```

打开[今日](http://127.0.0.1:3000)。修改 [content/](content/) 中的题卡后，重新执行 `pnpm sync-content` 或在题库中点击 **Sync**。已有训练会话会保留开始时的题卡快照。

> **只运行你信任的代码。** 提交的 Python 代码使用本机账户权限执行。虚拟环境仅隔离依赖，不提供安全沙盒。请让服务只监听本机回环地址。内置题卡使用 Python 和 NumPy。如需 PyTorch，可运行 `uv sync --project runner --locked --extra torch`。

## 第一次练习

1. **选题。** 打开[手撕代码工作台](http://127.0.0.1:3000/coding)，切到 **AI coding**，搜索 `attention.self`，选择练习模式 **Practice**，点击 **Start**。学习模式可以查看参考答案，跳过 FSRS 评级。
2. **手写并测试。** CodeMirror 6 支持 Vim 和三档辅助轮。点击 **Run Code** 查看各个测试用例的结果。保存后刷新页面，代码、回答草稿和测试结果都会恢复。
3. **解释思路。** 测试通过后回答考官追问。遇到卡点时，选择 **Give Up / Reveal Solution** 保存本次作答并进入引导式复盘。
4. **复盘并安排复习。** 选择 **Offline / Static Rubric**，逐项手动评分，未测试的评分点留作未考察。确认回忆等级后会更新 FSRS，也可以跳过评级，保留原有排期。

[AI 八股拷打室](http://127.0.0.1:3000/bagu)支持文字作答与追问。[语法微操](http://127.0.0.1:3000/drills)提供短时 Python 和 NumPy 练习。在[历史记录](http://127.0.0.1:3000/history)中可以重新打开训练会话，或删除原始证据并保留复习排期。

新题首次评级后才进入复习队列。每道算法题有本地用例、Python 参考解法和原题链接。本地用例用于自主练习，部分题目提供节点、原地修改或操作序列的适配代码。

## 面试助手与备份

[设置](http://127.0.0.1:3000/settings)默认选择离线模式 **Offline**。在 **Interview assistant** 中选择 **ChatGPT subscription** 或 **Claude subscription**，分别需要在运行 Bagu 的电脑上安装新版 [Codex CLI](https://developers.openai.com/codex/auth/) 或 [Claude Code](https://code.claude.com/docs/en/setup)。如果工具不在 PATH 中，可设置 `BAGU_CODEX_BIN` 或 `BAGU_CLAUDE_BIN` 后重启。Bagu 会识别已有登录。未登录时点击 **Sign in**，在同一台电脑上打开官方工具提供的链接完成登录，选择允许发送的数据，再点击 **Save Settings**。登录凭据由官方工具管理，模型和额度取决于订阅方案。切换回离线模式会停止分享，保留工具的登录状态。

提示和追问会逐段显示。点击 **Cancel** 取消会保留已保存的草稿，点击 **Retry** 可重试。评分期间显示进度，完整结果通过结构和证据校验后才展示结论。第一档会发送当前题目、评分标准、代码、回答、测试结论和证据标识，第二档还允许发送本次练习的对话和辅助记录。手动评分始终在本地完成。

**Export all records** 会下载未加密的 JSON，包含全部已保存的会话、草稿、运行结果、对话、评估、复习日志和排期、弱点、设置与题卡快照。Markdown 源文件和速查表需另行保存。请先关闭其他练习标签页，再使用 **Import JSON** 预览备份。文件可能含有可运行的 Python 代码，请仅导入可信文件。选择「下载当前工作区备份」，检查文件是否已保存。如果下载被拦截或取消，请重试或取消恢复。保存成功后，勾选确认框并选择「替换工作区」。这会替换本地记录和设置，并将助手切回离线。旧版部分导出缺少恢复所需的快照。

## 当前功能与版本规划

| 阶段 | 产品范围 |
| :--- | :--- |
| v0.1 alpha | 6 道 AI 手撕、100 道算法、6 道理论、5 道语法微操和 12 节 2 小时 Python 语法课程。支持今日队列、本地评测、草稿恢复、手动复盘和 FSRS。 |
| v0.1.x | 四项导航（Today、Library、Review 和 Settings）、按可用分钟数安排且无需面试日期的每日计划，以及界面基线修复。详见 [ADR-0010](doc/ADR/0010-desktop-english-first-and-goal-oriented-navigation.zh.md)。 |
| v0.2 | 自动推荐语法微操、跨题能力画像和真模拟面模式。 |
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
| [ADR-0009](doc/ADR/0009-bidirectional-doc-code-sync-and-ci-gates.zh.md) | 代码与文档双向同步耦合、类型契约等价与并行 CI 门禁。 |

当前完整接口、页面与表结构见[系统架构参考手册](doc/architecture.zh.md)和[子系统参考手册](doc/subsystems/README.zh.md)。[完整 ADR 索引](doc/ADR/README.zh.md)还收录了[初始产品设计](doc/ADR/0001-product-shape-and-examiner-centric-workspace.zh.md)、[技术架构基线](doc/ADR/0002-local-first-dual-store-and-core-architecture.zh.md)与[双语文档一致性契约](doc/ADR/0003-bilingual-documentation-parity-contract.zh.md)。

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

[应用 CI](.github/workflows/ci.yml) 与[代码-文档双向同步 CI](.github/workflows/doc-code-sync.yml) 会在推送和 Pull Request 时运行。每个文本文件最多 500 行，空行和注释都计入。自动生成的锁文件 `pnpm-lock.yaml` 和 `runner/uv.lock` 除外。

## 文档与代码同步校验

```bash
# 并行执行全部 7 项代码-文档双向同步及双语一致性门禁
pnpm run doc:sync

# 同步修改配对代码与中英文文档后重新签发记录并复核
pnpm run doc:sync:stamp
pnpm run doc:sync
```
