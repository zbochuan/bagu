# Terminology Glossary (`bagu`)

This file is the single source of truth for canonical English ↔ Simplified Chinese domain vocabulary across `bagu`. Because it maps both languages side by side, it is intentionally exempt from the sibling triplet contract.

| English Term | Canonical Chinese Term | Usage Notes | Avoid Translating As |
| :--- | :--- | :--- | :--- |
| Socratic Examiner | 苏格拉底考官 | The AI interviewer that probes, challenges, and guides without spoiling answers. | 聊天机器人、AI 助手 |
| Examiner-Centric Grilling | 考官侧问难 / 考官拷打 | Core product paradigm where the examiner actively tests depth and boundaries. | 问答功能 |
| Command Center | 今日作战台 / 暗色指挥舱 | Home workspace for resuming practice, reviewing due items and starting a new exercise. | 仪表盘主页 |
| Coding Arena | 手撕代码工作台 | Left-problem, right-editor workspace with Vim bindings and local execution. | 写代码页面 |
| Bagu Grilling Arena | AI 八股拷打室 | Pure-text multi-turn deep-probing workspace for CS & AI theory questions. | 背题页面 |
| Syntax Drills | 语法微操 | Short 3-minute muscle-memory drills for Python and PyTorch syntax recovery. | 语法练习题 |
| Training Wheels | 辅助轮（L1 复健 / L2 笔试 / L3 裸写） | Hot-swappable editor assistance tiers controlling autocomplete hints. | 代码提示开关 |
| The Trilogy | 全链路轨迹 | Full time-ordered telemetry trail of runs, tracebacks, diffs, lookups, and grilling turns. | 日志记录 |
| Weakness Profile | 痛点画像 | Evidence-backed view of confirmed gaps, improvement and verified recovery. | 错题本 |
| FSRS Due Queue | FSRS 今日待复习队列 | Spaced-repetition queue scheduled by `ts-fsrs`. | 待办列表 |
| Dual-Store Local-First | 本地优先双存储 | Plain-text `content/` Markdown/YAML + runtime `data/bagu.db` SQLite split. | 混合数据库 |
| Mock Interview Mode | 真模拟面模式 | Optional timed mode enforcing pre-coding explanation before unlocking coding. | 考试模式 |
| Checklist Diff | 要点对照复盘 | Criterion-level outcomes of Pass, Partial, Fail or Unassessed. | 参考答案对比 |
| Intake | 一键结构化入库 | AI prepares a candidate from pasted material. Publication to `content/` requires approval. | 自动发布 |
| Card | 题卡 | Versioned exercise with a stable ID. | 记忆状态 |
| Skill | 能力 | An ability assessed across multiple cards. | 题目分数 |
| Review Item (`ReviewItem`) | 复习项 | A repeatable task with its own FSRS schedule. | 能力标签 |
| Session | 训练会话 | One attempt, including pauses and debrief. | 聊天记录 |
| Observation | 观察记录 | An event or message that may serve as evidence. | 能力判定 |
| Assessment | 评估 | Judgment against a criterion, linked to observations. | FSRS 评级 |
| Rubric | 评分标准 | Versioned criteria and success conditions. | 标准答案 |
| Criterion | 评分点 | One independently assessed part of a rubric. | 整题评分 |
| Learning Mode | 学习模式 | Guided study with free access to help. | 模拟考试 |
| Practice Mode | 练习模式 | Independent attempt with optional assistance. | 学习模式 |
| Guided Review | 引导式复盘 | Stepwise help after the original attempt is frozen. | 自动揭题 |
| Evaluator | 评估器 | Reviews evidence against the frozen rubric. | 排期器 |
| Planner | 训练计划器 | Fits due items and new exercises into a time budget. | FSRS 引擎 |
| Trusted Local Execution | 可信本地执行 | Single-user execution with host permissions and dependency isolation. | 安全沙盒 |
| Local Only | 仅本地 | No remote model calls. | 自动云端回退 |
| Cloud Minimal | 云端精简 | Selected current-task context only. | 全量上下文 |
| Cloud Full | 云端扩展 | Approved additional context subject to source and privacy restrictions. | 无限制上传 |
| Bilingual Pairing Contract | 双语对齐契约 | Sibling triplet rule (`.md` + `.zh.md` + `.i18n.yaml`) enforced by CI. | 翻译规范 |
