# ADR-0002：本地优先双存储、评测执行器与核心系统架构

[English](0002-local-first-dual-store-and-core-architecture.md) | 中文

| 字段 | 内容 |
| :--- | :--- |
| 状态 | 部分由 ADR-0004–0008 替代 |
| 日期 | 2026-12-28 |
| 范围 | 技术栈、系统拓扑、数据模型、编辑器、Python 执行器与 AI 管线 |

> **适用范围** 本地 Web 技术栈、编辑器与双存储方向保留。当前版本以 [ADR-0004](0004-card-skill-review-item-and-assessment.zh.md) 的模块与数据模型、[ADR-0005](0005-session-lifecycle-and-recovery.zh.md) 的会话事务、[ADR-0006](0006-runner-trust-boundary-and-data-privacy.zh.md) 的可信本地执行与隐私、[ADR-0007](0007-rubrics-evidence-and-evaluation.zh.md) 的评估及 [ADR-0008](0008-content-revisions-and-index-sync.zh.md) 的同步规则为准。

## 1. 背景

`bagu` 运行于 Apple Silicon macOS 本地开发工作站（当前环境为 Node.js v26、pnpm v12、系统 Python 3.15 与 `uv` 0.13），需要同时满足四项相互制衡的工程目标：

- **零摩擦单命令启动**：一条 `pnpm dev` 即可拉起完整工作台，无需编排 Docker Compose、外部数据库或处理多服务跨域问题。
- **Git 友好内容维护 + 结构化聚合查询**：题目、AI 八股笔记与语法速查表应为人类可读、支持 Git 版本控制的 Markdown/YAML 明文文件；而全链路轨迹、FSRS 调度状态与痛点聚合则需要强类型的关系型查询能力。
- **真实 Python/NumPy/PyTorch 运行能力**：AI 核心手撕题必须运行在真实的 Python 科学计算栈（`numpy`，可选 `torch`）中，具备毫秒级启动与结构化报错捕获，且不能被系统前沿版本 Python 3.15 的 wheel 缺失问题卡住。
- **清晰的领域解耦边界**：核心引擎（`content`、`fsrs`、`telemetry`、`runner`、`ai`）必须与 UI 组件解耦，以便未来扩展 CLI、桌面壳或 Phase 2 项目面卡片时无需重写核心逻辑。

## 2. 决策

### 2.1 技术栈选型

| 层次 | 选型 | 理由 |
| :--- | :--- | :--- |
| 全栈 Web 应用 | Next.js (App Router) + TypeScript + Tailwind CSS | 单进程 UI + BFF 路由处理，零跨域开销，极速迭代。 |
| 代码编辑器 | CodeMirror 6 + `@replit/codemirror-vim` | Vim 键位还原度高，且可通过 `Compartment` 丝滑热切换 3 档辅助轮。 |
| 本地状态存储 | SQLite (`data/bagu.db`) + Drizzle ORM | 零运维本地关系型数据库，兼具类型安全查询与原子事务能力。 |
| 间隔重复调度 | `open-spaced-repetition/ts-fsrs` | 新一代 FSRS 算法，原生支持记忆保持率曲线且经 Anki 生态验证。 |
| Python 执行器 | `uv` 管理的独立 Python 3.12 虚拟环境（`runner/`） | 完整兼容 `numpy`/`torch` wheel，零全局污染，毫秒级子进程执行。 |
| AI 接入层 | 模型无关 OpenAI-compatible / Vercel AI SDK | 兼容任意用户自配模型 API 或本地 Ollama，原生支持 Zod 结构化输出。 |

### 2.2 系统拓扑（四个解耦平面）

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                   Next.js App Router (localhost:3000)                   │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌─────────────┐  │
│  │ 暗色指挥舱    │  │ 手撕工作台    │  │ 3min语法微操  │  │ 八股拷打室   │  │
│  │ (Overview)   │  │ (CM6 + Vim)  │  │ (Drills)     │  │ (Grilling)  │  │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘  └──────┬──────┘  │
│         └─────────────────┴────────┬────────┴─────────────────┘         │
│                                    ▼                                    │
│                     Next.js Route Handlers (BFF API)                    │
├──────────────────┬──────────────────┬──────────────────┬────────────────┤
│  Content Plane   │ Execution Plane  │ Scheduling Plane │   AI Plane     │
│  Markdown/YAML   │ uv + Python 3.12 │    ts-fsrs       │ Context Builder│
│  解析 & 索引同步  │ JSON 评测Harness │  保持率/负荷计算  │ 状态机 & 结算   │
└────────┬─────────┴────────┬─────────┴────────┬─────────┴───────┬────────┘
         ▼                  ▼                  ▼                 ▼
   ./content/*.md    ./runner/.venv     ./data/bagu.db      LLM Provider
```

所有领域服务集中于 `src/core/`（`content/`、`fsrs/`、`telemetry/`、`runner/`、`ai/`），对外暴露纯 TypeScript 接口供 Next.js Route Handlers 调用。

### 2.3 双存储数据模型（7 张 SQLite 核心表）

`content/` 下的明文文件是题库内容的唯一真相源，启动时按 `content_hash` 增量同步索引入库；动态状态与全周期轨迹持久化于 `data/bagu.db` 的七张职责单一的数据表中：

| 数据表 | 职责 | 核心字段 |
| :--- | :--- | :--- |
| `cards` | 从 `content/` 同步的题库索引元数据 | `id`、`slug`、`type`（`leetcode \| ai_coding \| syntax_drill \| bagu \| project_deep_dive`）、`title`、`domain`、`difficulty`、`tags_json`、`content_path`、`content_hash` |
| `fsrs_states` | 每张卡片当前的 `ts-fsrs` 调度状态 | `card_id`、`state`、`due`、`stability`、`difficulty`、`elapsed_days`、`scheduled_days`、`reps`、`lapses`、`last_review` |
| `sessions` | 单次手撕或八股拷打会话记录 | `id`、`card_id`、`mode`、`strictness`、`assist_level`、`stage`、`started_at`、`ended_at`、`ai_suggested_rating`、`user_final_rating`、`debrief_json` |
| `telemetry_events` | **全链路轨迹（The Trilogy）**时间序行为事件流 | `id`、`session_id`、`card_id`、`event_type`（`code_run \| syntax_lookup \| hint_request \| assist_change \| code_snapshot`）、`payload_json`、`created_at` |
| `examiner_messages` | 苏格拉底考官多轮对话记录 | `id`、`session_id`、`stage`、`role`、`content`、`meta_json`、`created_at` |
| `weakness_items` | 动态加权与衰减的痛点画像 | `id`、`category`、`tag_key`、`title`、`evidence_count`、`severity_score`、`last_seen_at`、`status`（`active \| improving \| resolved`） |
| `fsrs_review_logs` | 不可变复习流水，驱动热力图与记忆曲线 | `id`、`card_id`、`session_id`、`rating`、`state`、`scheduled_days`、`elapsed_days`、`reviewed_at` |

### 2.4 三大关键子系统

#### A. CodeMirror 6 + 基于 `Compartment` 的 3 档辅助轮

前期不引入沉重的本地语言服务器，而是通过 CodeMirror 6 的 `Compartment` 扩展在不重建编辑器实例、不丢失 Vim 状态的前提下热切换补全级别：

- **`L1 复健`**：Python 语法高亮 + 括号自动闭合 + 定制 AI/算法高频 API 补全词典（`collections`、`heapq`、`bisect`、`itertools`、`numpy`、`torch.nn.functional` 及常用张量方法，附参数签名与一行说明）。
- **`L2 笔试`**：仅保留 Python 关键字 + 当前文件内局部变量补全 + 括号闭合（卸载标准库与 PyTorch API 提示）。
- **`L3 裸写`**：卸载全部 `autocompletion` 扩展，仅保留纯粹 Vim 键位与语法高亮。

#### B. 隔离的本地 Python 评测执行器（`runner/execute.py`）

Next.js Route Handlers 以受控子进程（5 秒超时 + stdout 截断保护）调用 `uv run --directory runner python execute.py`，在独立 Python 3.12 虚拟环境中运行用户代码与题目测试套件，输出严格结构化 JSON：

- 汇总判定（`AC | WA | TLE | RE | SYNTAX_ERROR`）与逐用例的 `passed / input / expected / actual / stdout / runtime_ms`。
- 结构化异常元数据（`exception_type`、`line_no`、`message`、`traceback`），直接写入 `telemetry_events`，使 AI 考官与痛点画像可以定量追踪高频失误模式。

#### C. AI 考官管线（Context Assembler + 状态机 + 结构化结算）

1. **Context Assembler（上下文组装器）**：按 token 预算动态拼装题目正文、隐藏考官 Rubric、编辑器实时代码、近期运行报错/Diff 摘要、本题历史会话摘要，以及当前知识域下 Top-K 活跃 `weakness_items`。
2. **状态机驱动的流式考官**：
   - 手撕状态机：`PRE_BRIEF`（仅真模拟面开启）-> `CODING`（按需 L1/L2/L3 提示）-> `FOLLOW_UP`（AC 后自动触发 1–2 轮追问）-> `DEBRIEF`。
   - 八股状态机：`PROMPT` -> `DRILL_DOWN`（按严苛度连环深挖 2–4 轮）-> `CHECKLIST_DIFF`（`✅ / ⚠️ / ❌` 要点对照复盘）-> `DEBRIEF`。
3. **结构化结算提炼器**：会话结束时通过 Zod 校验的结构化输出生成 `suggested_fsrs_rating (1–4)`、评分理由、要点覆盖度、`detected_weaknesses` 及候选语法微操。用户按 `1/2/3/4` 确认后，事务化提交 `fsrs_states`、`fsrs_review_logs` 与 `weakness_items`。

### 2.5 仓库目录结构

```text
bagu/
├── content/                  # Git 管理的明文题库与语法速查表
│   ├── leetcode/
│   ├── ai-coding/
│   ├── syntax-drills/
│   ├── bagu/
│   └── cheatsheets/
├── runner/                   # uv 管理的 Python 3.12 评测沙盒
│   ├── pyproject.toml
│   └── execute.py
├── data/                     # Git 忽略的本地 SQLite 运行时数据库
│   └── bagu.db
├── src/
│   ├── app/                  # Next.js App Router 页面与 BFF API 路由
│   ├── core/                 # 纯领域引擎（content/fsrs/telemetry/runner/ai）
│   ├── db/                   # Drizzle ORM 表结构与连接
│   └── components/           # 暗色指挥舱 UI、CM6+Vim 编辑器、图表
├── scripts/                  # 工程维护与 CI 校验脚本
└── doc/                      # 双语 ADR 与 i18n 规范
```

## 3. 影响与权衡

### 正面收益

- 单条 `pnpm dev` 命令即可启动且无外部服务依赖，同时在 Apple Silicon 上原生支持真实的 `numpy` / `torch` 手撕运行。
- 将 Git 托管的知识资产（`content/`）与本地行为数据（`data/bagu.db`）分离，既避免合并冲突噪音，又保留完整数据分析能力。
- `src/core/` 纯领域层解耦设计，便于单元测试与 Phase 2 项目面的平滑演进。

### 权衡与风险

- **本地执行信任边界**：面向单人自托管场景采用本地子进程替代 Docker 沙盒可换取极佳性能与开发体验，但 `bagu` 必须限定绑定于 `localhost`，在引入容器隔离前不得直接暴露为多租户公网判题服务。
- **Node v26 下的 SQLite 原生驱动兼容性**：脚手架初始化阶段需实测验证 Drizzle SQLite 驱动（`better-sqlite3` 或 `@libsql/client` 本地文件模式），确保在 Node v26 + Apple Silicon 环境下零报错编译安装。
