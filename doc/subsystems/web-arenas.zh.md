# Web 训练工作台与编辑器子系统

[English](web-arenas.md) | 中文

**web-arenas** 子系统承载今日作战台、手撕代码工作台、AI 八股拷打室、语法微操、历史记录与设置页面的前端交互，以及基于 CodeMirror 6 `Compartment` 热切换三档辅助轮的 Vim 代码编辑器（遵循 [ADR-0001](../ADR/0001-product-shape-and-examiner-centric-workspace.zh.md) 与 [ADR-0002](../ADR/0002-local-first-dual-store-and-core-architecture.zh.md)）。

窄桌面窗口优先显示所有导航文字。宽度不足 1280px 时收紧间距并隐藏装饰图标和快捷键提示，键盘快捷键仍然可用。

## 1. 归属源码范围

- **Next.js 页面与配置**：`src/app/layout.tsx`、`src/app/page.tsx`、`src/app/library/page.tsx`、`src/app/review/page.tsx`、`src/app/coding/page.tsx`、`src/app/coding/[sessionId]/page.tsx`、`src/app/bagu/page.tsx`、`src/app/bagu/[sessionId]/page.tsx`、`src/app/drills/page.tsx`、`src/app/drills/[sessionId]/page.tsx`、`src/app/history/page.tsx`、`src/app/settings/page.tsx`、`next.config.ts`
- **客户端通信与会话状态**：`src/components/lib/api-client.ts`、`src/components/lib/useLaunchScope.ts`、`src/components/lib/usePracticeSession.ts`、`src/components/lib/useStartRelatedSession.ts`、`src/components/lib/ui-types.ts`、`src/components/lib/AssistantProgress.tsx`、`src/components/lib/i18n.tsx`、`src/components/lib/weakness-helpers.ts`、`src/components/lib/weakness-actions.ts`、`src/components/lib/daily-plan-queue.ts`
- **Markdown 与数学公式渲染**：`src/components/ui/MarkdownView.tsx`、`src/components/ui/markdown-math.ts`
- **CodeMirror 6 编辑器**：`src/components/editor/CodeEditor.tsx`、`src/components/editor/python-completions.ts`
- **各工作台与设置视图**：`src/components/library/LibraryView.tsx`、`src/components/command-center/CommandCenterView.tsx`、`src/components/command-center/DailyPlanCard.tsx`、`src/components/command-center/StarterCardPanel.tsx`、`src/components/command-center/PracticeHistory.tsx`、`src/components/coding/CodingArenaView.tsx`、`src/components/coding/CodingToolbar.tsx`、`src/components/coding/ExaminerPane.tsx`、`src/components/coding/DebriefPanel.tsx`、`src/components/coding/DebriefChecklist.tsx`、`src/components/coding/DebriefFeedbackGrid.tsx`、`src/components/coding/CompletionCard.tsx`、`src/components/coding/PersonalTakeawayInput.tsx`、`src/components/coding/WeaknessFollowUpSection.tsx`、`src/components/coding/CompletedWeaknessSection.tsx`、`src/components/coding/EvidencePill.tsx`、`src/components/coding/evidence-labels.ts`、`src/components/coding/GiveUpModal.tsx`、`src/components/coding/EditorOnboardingBanner.tsx`、`src/components/coding/PreCodingAlignmentStrip.tsx`、`src/components/coding/ProblemPanel.tsx`、`src/components/coding/TestCaseViews.tsx`、`src/components/coding/ScratchpadPanel.tsx`、`src/components/coding/editor-preferences.ts`、`src/components/coding/test-case-metadata.ts`、`src/components/coding/scratchpad-runner.ts`、`src/components/coding/scratchpad-snippet.ts`、`src/components/coding/ArenaCardPicker.tsx`、`src/components/coding/TopicRoadmap.tsx`、`src/components/coding/CardFilters.tsx`、`src/components/coding/ArenaCardItem.tsx`、`src/components/coding/QuickIntakeModal.tsx`、`src/components/coding/QuickIntakeCandidateList.tsx`、`src/components/bagu/BaguArenaView.tsx`、`src/components/bagu/BaguAnswerComposer.tsx`、`src/components/bagu/composer-helpers.ts`、`src/components/bagu/speech-helpers.ts`、`src/components/bagu/useVoiceDictation.ts`、`src/components/bagu/ReferenceAnswerPanel.tsx`、`src/components/history/HistoryView.tsx`、`src/components/history/CramModeView.tsx`、`src/components/history/HistoryConfirmModals.tsx`、`src/components/settings/SettingsView.tsx`、`src/components/settings/CustomProvidersPanel.tsx`、`src/components/settings/SubscriptionConnection.tsx`、`src/components/settings/BackupPanel.tsx`、`src/components/settings/DataMaintenancePanel.tsx`

## 2. 权威类型契约

来源：`src/components/lib/ui-types.ts`

```ts type-equiv
interface StartSessionPayload {
  cardId: string;
  mode?: SessionMode;
  strictness?: Strictness;
  assistLevel?: "L1" | "L2" | "L3";
  reviewItemId?: string | null;
  parentSessionId?: string | null;
}

type HintRequestPayload = {
  tier: HintTier;
  draftCode?: string;
  draftAnswer?: string;
  expectedVersion?: number;
};
```

## 3. 前端与编辑器核心不变量

1. **Compartment 热切换辅助轮**：`CodeEditor.tsx` 通过 CodeMirror `Compartment` 原地切换 `L1`（精选 NumPy/PyTorch/标准库补全与静态检查）、`L2`（关键字与当前缓冲区标识符补全）和 `L3`（纯 Vim 与语法高亮），无需重挂载组件且保留 Vim 寄存器状态。
   - 编辑器底部显示当前键位或 Vim 模式、Python 版本和只读状态。工具栏提供辅助档位选项和**运行代码**按钮。在编辑器中，macOS 用户可按 `Cmd+Enter` 运行代码，Linux 用户可按 `Ctrl+Enter`。
   - 清除证据后继续练习，编辑器保留当前辅助档位。若本次练习曾用过 L1，复盘清单仍会跳过正确性建议的自动预填。
2. **自动 CSRF 握手与过期重放**：`api-client.ts` 按需拉取并复用 `/api/csrf` 令牌，为所有 `POST` 请求附加 `x-bagu-csrf`，并在令牌过期返回 `403` 时自动刷新重试一次。
3. **防抖检查点与流式取消**：`usePracticeSession.ts` 携带乐观并发 `expectedVersion` 防抖保存草稿，在触发状态流转动作前强制刷盘，并支持随时中止进行中的面试助手流而不丢失本地输入。 侧栏和导航快捷键与练习页返回共用保存流程，计入思考时间。保存失败时保留草稿并停在原页。切换面板保留复盘编辑，隐藏面板不能用键盘评分，建议等级需用户主动选择。 学习清单展开时仍以提交答案为主操作，并提供无需评分的结束入口。 模型设置入口等待草稿保存。清除测试建议会保留手动打分与备注。仅可见的完成面板响应回车。复习页在历史数据加载后定位到目标分区。
4. **首次键位引导与透明测试面板**：首次进入 `CodingArenaView.tsx` 时默认启用 Standard 键位并展示非侵入式 `EditorOnboardingBanner`，供用户选择 `Standard (VS Code)` 或 `Vim` 以及默认辅助轮档位（`L1/L2/L3`）。`ProblemPanel.tsx` 在运行后对失败用例结构化高亮 `Expected vs. Actual` 的形状和数值差异，并提供可选折叠的 `PreCodingAlignmentStrip` 与基于 `/api/sessions/[id]/scratchpad` 的不计分本机受信任 Python 试跑面板 `ScratchpadPanel`。
   - 没有可显示的运行记录时，「测试」页先列出公开用例数量和示例，并按用例提供的内容展示输入、预期输出、张量维度和判定标准。隐藏用例只在锁形图标旁显示数量。只读会话也使用相同预览，不显示运行指引或快捷键。
   - 点击 Run Scratchpad 后立即清除上次的判定、输出和请求错误。请求失败时只显示本次错误。重试使用当前片段和编辑器代码，不影响评分。
   - 编辑片段或点击 Reset sample 后，试跑面板会清空输出，可以立即重新运行。上一次运行可能仍在执行，但迟到的结果或错误不会覆盖新结果。切换标签会保留当前片段的运行状态。
   - 练习暂停或完成后，试跑面板为只读状态，仍可展开或折叠，查看代码片段和输出。恢复练习后，可以继续编辑、重置样例（Reset sample）和试跑（Run Scratchpad）。
   - 首次进入时，键位和辅助级别设置默认折叠。保存请求成功后才应用所选偏好。关闭只在本机记录已看过提示，不应用未保存的选项。保存失败时保留选项，方便重试。
   - 编码前思路根据题卡信息和公开测例展示算法或张量提示。实战模式不展示解法示例，学习模式可用 `(B,M,K) @ (B,K,N) → (B,M,N)` 说明批量矩阵乘法。思路按会话保存在本机浏览器中，不参与评分。
   - 在手撕代码和语法微操工作台，可以拖动分隔条，或聚焦分隔条后按左右键调整。双击或按 Enter 恢复两栏默认宽度。`src/components/ui/ResizablePanes.tsx` 按窗口宽度调整本机保存的偏好，在支持的桌面尺寸下为编辑器至少保留 360px。题面可独立收起。速查表临时占用考官位置，关闭后恢复原先的专注状态。运行代码自动展开测试。切换布局时保留编辑器实例。
   - 学习模式下，在作答过程中点击“参考解”标签或“查看参考解”按钮，系统会先保存草稿并记录首次查看，再展示参考解。保存失败时可保留草稿重试。作答阶段和结束原因均保持不变。练习模式下，点击放弃会打开确认框，默认聚焦“继续思考”。按 Escape 取消并将焦点还给原按钮。仅在 `CODING`、`FOLLOW_UP` 和 `GUIDED_REVIEW` 阶段提供运行按钮和对应快捷键。复盘阶段以只读方式保留提交的代码。手动评分、回忆评级和个人笔记按所在面板宽度排版，建议区分离线、人工与模型来源。
5. **全局透明在线/离线状态**：`AppShell.tsx` 通过来自 `/api/settings` 的 `AssistantStatusBadge` 展示当前在线模型或离线手动复盘状态；`CustomProvidersPanel.tsx` 提供 API Key 输入、显式外发授权及 `POST /api/settings/test` 连通性测试。选中自定义云端服务后需要单独勾选同意。未同意或撤销同意后保存，系统保留可编辑的配置、清空同意时间并切换到 `local_only`。修改服务地址会立即清除原同意，保存其他偏好时保留原同意时间。`DebriefPanel.tsx` 在离线时禁用并明确标注 `Evaluate (AI)` 并提供跳转 `/settings` 的快捷链接。设置页按服务显示名称对字段分组。点击 Base URL、Model ID 或 API Key 标签会聚焦该组内对应的输入框。密钥保持遮挡，标签与字段 ID 均不包含密钥值。
   - `src/components/settings/useConnectionTests.ts` 分别跟踪各服务的测试。更改地址、模型、授权、共享范围或凭据后，对应反馈立即清空。旧请求的响应不会覆盖新结果。清除已保存的密钥后，需先保存删除操作或输入替代密钥再测试，避免继续使用旧密钥。
   - 移除自定义服务时，设置页会立即丢弃对应的密钥草稿。下次保存成功时，系统会删除该服务已存储的密钥。如果密钥未通过校验，可以移除对应服务后重试，其他服务的密钥草稿和练习偏好会保留。
6. **八股拷打室单一焦点**：`Practice` 模式下，`BaguArenaView.tsx` 在考官开场提问已呈现时隐藏重复的顶部 `Prompt` 卡片与 `### Key Concepts to Cover` 大纲，提供按需触发的 `Outline Hint` 按钮（`tier: "outline"`），并在追问结束或点击 `End & Reveal Checklist` 前锁定 `Checklist Diff`；`Learning` 模式展示题面、清单、`ReferenceAnswerPanel`（直觉图解、90 秒口述范本与踩坑对比）以及挂载的 `CheatsheetDrawer`，经由 `resolveBaguPromptDisplay` 默认折叠 `Key Concepts to Cover` 大纲（纯大纲题卡不重复渲染）并经由 `resolveLearningOutlineVisible` 支持首轮作答后自动展开及再次手动折叠，并在底部提供一键 `Close Reference · Start Blind Practice`（合上参考 · 开始盲测检验）。
   - 保存理论题草稿或揭晓清单失败时，作答内容仍可编辑，可以重试。揭晓成功后，即使恢复练习或刷新页面，也不会再显示「结束并对照清单」按钮。在引导复习中仍可继续作答、重新打开「清单核对」并使用「离线静态清单」。
7. **遮答趁热重做闭环**：`BaguArenaView.tsx` 与 `CodingArenaView.tsx`（经由 `ExaminerPane.tsx`、`DebriefPanel.tsx` 与 `useStartRelatedSession.ts`）在练习模式放弃、暴露答案或出现 `partial`/`fail` 项后展示 `Hide Answer · Redo Now` 按钮，一键发起写入 `parentSessionId` 且重新遮蔽答案的新练习会话；`CheatsheetDrawer.tsx` 同时按 `id` 与 `contentPath` 匹配 `cheatsheet_refs`。
8. **八股双模态作答与 90s 节奏提示**：`BaguAnswerComposer.tsx` 支持在默认 `Freeform`（保留 `"Write your explanation"` 占位文本）与三槽位 `Bullet Schema` 模式（`① One-sentence Conclusion`、`② Core Mechanism & Formula`、`③ Boundaries & Engineering Trade-offs`）间切换，经 `composer-helpers.ts` 序列化为结构化 Markdown 复用既有提交流程。本地优先按住说话（`speech-helpers.ts`）强制要求端侧 `SpeechRecognition`（`processLocally = true`），并提供明确隐私说明、指针捕获松开停止及端侧不可用时的键入方式。点击 **Finish & Submit** 后，只有本次听写正常结束，系统才会连同最后一句一起提交一次。报错或取消听写会撤销这次提交请求，已键入和已确认的文字仍可编辑。下次听写需要重新选择提交。单轮 `90s Golden Window` 计时忽略提示消息（`hintTier != null`）、仅在新提问/新回合重置且跟随暂停态，复盘 `DebriefPanel.tsx` 在 `Expression` 卡片展示结论先行、层次结构与篇幅节奏标签。
   - 输入法组词期间，理论题自由作答、提纲的三个输入框以及编程题和语法微操的追问框都将 `Ctrl+Enter` 和 `Cmd+Enter` 留给输入法处理。组词结束后，两种快捷键均可提交答案，单按 `Enter` 可换行。
   - **Hold to Speak** 旁的语言按钮显示 `EN` 或 `ZH`。悬停提示和无障碍名称使用界面语言说明当前听写语言及切换操作。浏览器语言代码以 `zh` 开头时，听写默认使用中文，其他情况默认使用英语。切换界面语言不会改变听写语言。切换任一语言都会保留草稿。
9. **KaTeX 数学公式隔离与交互式证据溯源**：`MarkdownView.tsx` 与 `markdown-math.ts` 以 `trust: false` 接入 KaTeX 渲染行内 `$...$` 与块级 `$$...$$` 公式，同时严格隔离代码块、转义美元符号、价格区间与 Shell 变量。`evidence-labels.ts` 与 `EvidencePill.tsx` 将原始 `msg_*`/`obs_*` 证据 ID 转换为可点击的轮次/运行锚点，点击即可滚动高亮对应对话消息或测试记录（并支持在 `TestCaseViews.tsx` 中查看历史运行记录）。`i18n.tsx` 通过 `localStorage` 持久化中英文界面切换，批量清空原始证据的入口下沉至设置页的 `DataMaintenancePanel.tsx`。
   - 设置页清空整个工作区的原始证据时，与复盘页共用 `DeleteEvidenceModal`。焦点默认落在取消按钮。按 Escape 或取消会将焦点还给原按钮，不发出请求。仅在确认后清空原始记录，保留 FSRS 复习历史和排期。
   - 侧栏语言按钮在默认英文界面显示 **Chinese**，在中文界面显示 **English**。即使编辑器中只显示图标，悬停提示和无障碍名称也会指明要切换到的语言。点击按钮或聚焦后按 Enter 或空格键即可切换。刷新页面后，浏览器仍会保留语言偏好。
10. **针对性练习。** 将待确认的薄弱点排入复习或直接开练时，按钮明确标出确认操作。从今日或复盘启动针对性练习时，离开当前页面或切到考前冲刺会停止后续步骤。已完成的入队和已创建的草稿仍会保留。迟到的响应不会改写返回位置或跳转至练习。切回复盘概览后可重新启动。时长以题卡为准，题库区分当前独立通过和到期复习。复盘页面展示已完成有效检验的薄弱点数量及已确认总数。历史记录没有单独保存确认时间，因此从首次记录该薄弱点时开始统计。 今日页明确标注历史独立通过数，练习时间不足一分钟时显示小于一分钟。
   - 在已完成练习的复盘明细中，可以为已有薄弱点或新建议启动专项练习。离开页面或收起复盘后，不会再继续开题或跳转，已完成的入队和已创建的草稿都会保留。重新打开复盘后可以再次启动。单独点击「Confirm & queue」时，切换面板也会继续完成入队。
11. **精简复盘结算、峰终收官卡片与草稿管理**：进入 `DEBRIEF` 时，`usePracticeSession.ts` 会自动触发一次评估。`DebriefChecklist.tsx` 展示基于确定性测试证据的可编辑 `SUGGESTED` 预填建议（并保留 `EvidencePill` 与多语言标签），将练习结算收敛为 `1`–`4` + `Enter`。`CompletionCard.tsx` 区分练习已保存和评分结果，分开显示 FSRS 间隔、当前计划进度与待复习数。来自复盘的练习可按 `Enter` 继续下一道到期题；从其他页面进入仍可返回原处。建议中的薄弱点使用「确认并练习」，已确认项使用「练习薄弱点」。当某题存在未完成草稿时，`ArenaCardPicker.tsx` / `ArenaCardItem.tsx` 显示 `Continue`，更多菜单支持保留草稿重新开始或确认丢弃。确认框默认聚焦取消；`HistoryView.tsx`（配合 `HistoryConfirmModals.tsx`）支持恢复或主动丢弃废弃草稿。读取历史记录失败时可直接重试。操作失败时，`src/components/history/HistoryActionError.tsx` 显示失败原因与重试方法。“刷新历史记录”不会重复执行失败的操作。加入队列或打开专项练习报错时，入队操作可能已成功，因此刷新时会一并读取到期复习列表。该列表保留展开状态，读取失败时可单独重试。丢弃草稿或删除证据需要再次确认，丢弃时使用当前页面显示的草稿版本。`CodingArenaView.tsx` 将顶栏与考官面板拆分至 `CodingToolbar.tsx` 与 `ExaminerPane.tsx`。 在复盘页丢弃草稿或清理原始证据时，确认框会说明操作后果，默认聚焦取消按钮并暂停页面快捷键。按 Escape 或点击取消会将焦点还给原按钮，记录保持不变。确认后保留 FSRS 复习历史，丢弃草稿时还会核对版本。
   - 练习评级时可对比各选项对应的实际复习间隔，例如 `1m`、`5m30s` 和 `10m`。已保存的练习只展示当时的间隔和评级，不再提供评级选项。历史记录用相同格式显示短间隔，较长间隔保留确切天数。
   - 练习复盘显示最近的测试结果。必评项的已评数量随编辑更新，包含当前显示的评分建议。清除建议会保留手动评分和备注。展开**评判标准**可查看细则，展开**重新评估**可再次选择评估方式。证据链接、警告和反馈保持可见。保存后显示实际记录的评分，只有确认评级才会安排复习。
   - 在练习复盘中，按 **1–4** 选择评级，焦点会移到 **Confirm & Complete**。若有复习间隔预览，按钮的无障碍描述会包含所选评级对应的间隔。按 **Enter** 确认评级。如需跳过评级，将焦点移回 **Complete without rating** 再按 **Enter**。
   - 学习模式下，在评估前打开复盘，清单上方会显示**结束学习**。无需运行代码、评估或评分即可完成。评估可选，开始评估会结束本次作答。保存后复习间隔不变，复盘保留已有反馈，不再提示补评。
   - 从完成卡片打开计划下一题、到期复习或薄弱点专项时，如果在等待期间离开，迟到的响应不会跳转到练习、绑定计划步骤或改写返回链接。如果离开后才完成薄弱点入队，系统不会继续请求练习会话。已经入队的薄弱点和已经创建的草稿都会保留。留在原卡片时，启动失败后可重试。
   - 在编程练习和语法微操中，打开速查表也会隐藏完成卡并取消等待中的跳转。关闭速查表后，尚未保存的笔记和计划进度都会保留，可以再次启动下一题。
12. **个人避坑笔记、考前冲刺视图与备份预览**：`PersonalTakeawayInput.tsx` 在 `DebriefPanel.tsx` 中提供绑定当前题卡与 `skill_id` 的轻量一句话避坑笔记输入框，并通过 `refreshTakeaways()` 局部刷新以保留未保存的评分编辑。`HistoryView.tsx` 支持在 `History` 与 `CramModeView.tsx` 之间切换，提供支持快捷键折叠展开（`e`/`c`）、快速遮挡回忆翻面（`h`）、关键词过滤、证据已删项 `UNVERIFIABLE` 标记与一键导出 Markdown（`m`）的一页式冲刺清单。`BackupPanel.tsx` 支持恢复无 `takeaways` 字段的旧版备份。恢复期间无法保存设置。导入成功后，原表单、密钥草稿和共享授权立即失效，重新读取设置时工作区显示助手离线。读取失败后仍显示恢复结果，点击重试只会重新读取设置。导入失败时保留原有编辑内容。 在考前冲刺与复盘面板中，`src/components/ui/DeleteTakeawayButton.tsx` 在删除单条笔记前要求确认。默认聚焦取消按钮，按 Escape 或点击取消会保留笔记。确认框打开期间暂停页面快捷键。已遮挡的笔记仅显示其列表位置与题目名称。删除失败后可重试，编辑内容会保留。
   - 点击「个人笔记（可选）」即可聚焦笔记框。即使面板调到最窄，已输入的字符数和 280 字符上限也会在同一行完整显示。保存失败时，笔记内容和所选技能都会保留，方便重试。
   - 完成练习后，可以在编程或语法微操中切换到考官，也可以在理论题中收起「清单核对」。重新展开复盘面板时，会保留当前会话尚未保存的笔记和所选技能或「整道题」选项。面板隐藏时不会触发完成卡快捷键。点击保存或在笔记框按回车即可保存笔记。
   - 在考前冲刺中，点击个人避坑笔记或 Again / Hard 列表中的题名，会打开对应题库分类。题目加载后，焦点移到目标行。点击题名不会开始练习或恢复草稿。从这个临时展开、未筛选的列表开始练习或恢复草稿后，点击「返回题库」会聚焦到实际选择的题目。选择分类标签后会恢复此前的筛选、折叠状态和滚动位置。
   - 考前冲刺已有记录时，搜索只显示有匹配项的分组。没有匹配项时，页面只提示一次「没有匹配结果」。从未保存过记录时，页面保留入门提示。「全部折叠」「全部展开」及对应的 `c`、`e` 快捷键只作用于当前显示的分组。没有匹配结果时，这些操作不可用。点击「清空搜索」会将焦点移回搜索框并恢复完整列表，同时保留答案遮挡和分组折叠状态。导出的 Markdown 只包含匹配项。
   - 在考前冲刺中，将鼠标悬停在工具栏按钮上，或用 Tab 键聚焦按钮，图标位置就会显示快捷键。**Quick-Flip** 和 **Reveal All** 对应 `H`，**Collapse All** 对应 `C`，**Expand All** 对应 `E`，**Export Markdown** 对应 `M`。显示快捷键时，按钮文字和位置保持不变。
   - 考前冲刺的快捷键每次按下只执行一次。长按 `h` 时，笔记会保持首次按键后的遮挡或显示状态。长按 `m` 只下载一份 Markdown 文件。松开按键后再按即可再次执行。输入文字或打开对话框时，快捷键暂停响应。
   - 确认恢复前，预览会显示导出时间，以及题卡、练习、消息、复习记录和笔记的数量。英文标签仅在数量为 1 时使用单数。旧备份缺少笔记字段时显示 0。预览和取消都不会触发下载或替换工作区。
   - 「下载当前工作区备份」只会发起下载。请检查文件是否已保存，再勾选确认框并选择「替换工作区」。如果下载被拦截，可以重试或取消。下载和确认期间，保存设置、同步题库和清空证据均暂停。重新下载、预览新文件、取消或导入失败都会清除确认状态。
   - 在同一浏览器标签页中，恢复工作区期间仍可离开设置页。如果在恢复完成前返回，设置页会等这次操作结束后再读取偏好。等待期间不能保存或再次导入。恢复失败后，原工作区仍可使用。之后再进入设置页不会重复显示恢复提示。
   - 恢复期间打开「今日」，页面会等导入结束后再加载计划。导入成功后，即使重新读取设置失败，也会清除原计划进度、草稿绑定和暂缓项，保留计划时长和界面语言。取消导入或导入失败时，原计划保持不变。
13. **桌面视觉规范**：`src/app/globals.css` 使用深色画布、`#989fab` 辅助文字和 `#a6a0ff` 焦点色。使用本地 Geist 字体，正文对比度至少 4.5:1。全站组件的正文、辅助说明与标签最小字号统一为 `12px`（`text-xs`，清除非键帽的 `text-[9px]`/`text-[10px]`/`text-[11px]` 覆盖，仅 `.kbd` 键帽保留小字号），`PreCodingAlignmentStrip.tsx` 使用不透露解题细节的辅助提示并允许折叠提示自然换行，`CodeEditor.tsx` 底部状态栏采用 `min-h-6` 支持窄桌面窗口换行不裁剪。
14. **单一主操作**：`CommandCenterView.tsx` 和 `StarterCardPanel.tsx` 优先显示续练或首次推荐题，其他情况下由 `DailyPlanCard.tsx` 突出开始计划。今日侧栏显示近七天汇总与 13 周学习日历。每次完成课程或练习都计入本地结束日期。各方向按题分别统计学过与独立通过的数量。点选日期或选择「查看学习记录」，可按 26 周翻页并重访已保存的练习。按钮直接使用可见文字作为无障碍名称。长期未练时默认打开上次学习所在的时间段。没有记录时提供 Python 热身入口。按 Esc 关闭后焦点回到原入口。题库只高亮最近更新的可见草稿。`BaguArenaView.tsx` 配合 `DebriefPanel.tsx` / `RatingPanel.tsx` 在作答阶段将 `Finish Session` 设为次级（`secondaryFinishAction={!isCompleted}`），且仅在 `isCompleted && !showDebrief` 时突出 `Close Reference · Start Blind Practice`。
   - 左右方向键按周移动。相邻周没有可选的同一星期几时，焦点留在原日期。Home 和 End 分别跳到首个和最后一个可选日期。
   - 查看较早的学习记录时，选择「最近 26 周」会取消单日筛选，显示前 25 周和本周截至今天的全部记录。
   - 翻页或重试后，若原按钮消失或不可用，焦点移到可用的翻页按钮。选择「显示全部日期」后焦点回到日历。
   - 本地跨日后，今日页刷新时，已打开的学习记录会显示新日期。选中的日期即使移入上一周期也会保留。
   - 今日和学习记录中的日历用颜色深浅表示完成次数。勾号表示当天至少独立通过了一道题。将鼠标悬停在日期上或用键盘聚焦日期即可查看结果。再次独立通过同一道题会增加完成次数，独立通过题数保持不变。
   - 「今日」「复盘」、题库草稿详情、编辑器保存状态和备份预览中的日期与时间按界面语言和设备时区显示。切换语言后，当前显示的时间格式立即更新，原始时间戳、草稿和备份数据保持不变。
15. **练习偏好**。`SettingsView.tsx` 仅保留一个保存按钮。AI 手撕、算法、理论和语法微操按已保存的 `defaultMode` 新建会话。编码和语法微操还会读取已保存的 `defaultAssistLevel`。用户在 `ArenaCardPicker.tsx` 中手动选择的值优先，即使设置响应较晚也不会覆盖。设置加载中或加载失败时，选题器省略尚未确定的偏好，由服务端应用保存的值。继续草稿保留原有模式。数据库、契约和设置仓库均将 `vimEnabled` 默认设为 `false`，与首次进入编辑器时的 Standard 键位一致。
   - 在同一标签页离开设置时，保存会继续进行。如果在保存期间返回，设置页会等待本次操作结束，再读取最新偏好，即使保存失败也会重新读取。读取成功后才能再次保存或恢复工作区。保存成功时，工作区会立即刷新助手状态和隐私标识，不受后续读取失败的影响。
   - 题库在有草稿的题目旁显示「学习」或「练习」。「继续」按保存时的模式打开最新草稿，链接的无障碍名称包含模式和题目名称。要保留原草稿并另开一次作答，请打开「详情」。模式已确定时，开始按钮会显示所选模式。
16. **辅助轮档位名称与说明。** `Badges.tsx` 中的 `AssistLevelMeta` 将三档命名为 `L1 · Full Hints`、`L2 · OA Mode` 和 `L3 · Whiteboard`。在编程题和专项练习中，`CodingToolbar.tsx` 显示当前档位的编号和名称。展开 **编辑器设置** 即可对比三档说明。`ArenaCardPicker.tsx`、`EditorOnboardingBanner.tsx` 和 `SettingsView.tsx` 在选择器旁显示当前档位的说明。
17. **英文优先界面文案规范**：英文模式下，`TopicRoadmap.tsx`、`CardFilters.tsx`、`ArenaCardItem.tsx` 与 `CommandCenterView.tsx` 通过 `formatHot100Topic()` 展示英文力扣专题名并通过 `formatDomainLabel()`（使用 `Object.hasOwn` 防御 `constructor` / `__proto__` 等原型键）格式化领域标识。`BaguAnswerComposer.tsx` 仅在 `locale === "zh"` 时显示 `slot.zhLabel`，`ReferenceAnswerPanel.tsx`、`BaguArenaView.tsx` 与 `DebriefFeedbackGrid.tsx` 在英文模式下保持纯英文，并在中文模式下保留计时与重试引导。
   - 英文界面中，无论练习正在进行还是已经完成，题面标签页都与题库使用相同的简短来源链接，例如 **LeetCode #1 ↗**。切换到中文界面后，题面中的链接会附上中文题名。两种界面语言下都可以在题库中用中文题名搜索。
18. **按目标组织的 4 项导航**：`AppShell.tsx` 提供 `Today`（`/`）、`Library`（`/library`）、`Review`（`/review`）与 `Settings`（`/settings`）四个顶层入口及 `g t` / `g l` / `g r` / `g s` 快捷键。`LibraryView.tsx` 通过 URL 同步标签统一 AI 手撕、力扣算法、2 小时 Python 课程（`?tab=python-course`，筛选 `python_basics`，默认使用 `learning` 模式、`L1` 辅助和题卡的 `10:00` 倒计时）、理论八股与语法微操（排除 `python_basics`），仅在继承默认辅助档位的标签页启用 `useSavedAssistDefault`（避免理论页继承 `L3` 锁定速查表）。`ArenaCardItem.tsx`、`CardFilters.tsx` 与 `TopicRoadmap.tsx` 将掌握进度和题目合并到可折叠分组中，保留 `Studied` 状态和筛选。行内详情菜单使用 `src/components/ui/Options.tsx`。`ArenaCardPicker.tsx` 仅在混合选题台显示嵌套轨道切换器，并为单类型标签派生准确的路线图标题。Today 中的 Hot 100 与 Python 2h Course 入口以次级按钮直达 `/library?tab=algorithms` 与 `/library?tab=python-course`，旧选题路由（`/coding`、`/drills`、`/bagu`、`/history`）平滑重定向，训练会话工作台保留原路由。 左侧导航在练习时收窄，工作区菜单收纳模型、隐私和快捷键。
   - 无论左侧导航是否收窄，工作区菜单中通往设置的盾牌链接都会完整显示共享范围。链接的无障碍名称与可见文字一致，分别为「仅本机」「仅当前作答」或「含本轮对话」。
   - 题库恰好匹配一题时，英文界面显示 **1 card**，零题或多题时使用 **cards**。切换到中文后，数量单位改为「题」，搜索内容和筛选条件保持不变。
   - 在题库中，可以直接搜索题目详情里的技能名称。例如，在中英文界面下搜索 `Memory Bandwidth` 和 `systems.memory_bandwidth` 都能找到相同的理论题。
   - 从题库启动练习时，如果在请求完成前离开该分类，迟到的响应不会跳转页面、改写返回来源或题卡焦点，也不会滚动新页面。服务端仍可能创建草稿。留在原分类时，启动失败后可以重试。
   - 在题库中用鼠标或键盘打开 Add question 时，焦点移到关闭按钮。Tab 和 Shift+Tab 在弹窗内可用的控件间循环，页面导航快捷键暂停。按 Escape、取消或关闭后，焦点回到 Add question。提取或保存过程中，Escape 不会关闭弹窗。
   - 在题库的「添加题目」中，提取或保存期间暂停编辑、切换页签、关闭弹窗和重复提交。请求失败后，表单恢复可编辑状态，保留原有输入和候选题的勾选状态，方便修改后重试。
   - 「添加题目」中的问题、评分标准、参考笔记和原始笔记均可点击标签来聚焦对应输入框。辅助技术可以分别读取评分标准的字段名与当前条数。
19. **无需面试日期的每日计划与连续训练动线**：`CommandCenterView.tsx` 渲染 `DailyPlanCard.tsx`，由 `/api/command-center?budgetMinutes=&exclude=&resume=` 调用核心排程器 `buildDailyPlan()`（`src/core/scheduling/daily-plan.ts`），记住 `15/30/45/60m` 预设时长并支持不修改原到期日的换题与暂缓。`daily-plan-queue.ts` 仅在创建会话成功后将当前队列绑定至 `activeStepId` 与服务端返回的 `activeSessionId`；`CompletionCard.tsx` 幂等地仅消费匹配的步骤（查看无关历史记录不影响队列），并在计划会话中将 `Next in Daily Plan →` 作为唯一主操作及 `Enter` 快捷键目标。 主卡始终对应计划第一道未完成的题。换题只替换当前行，启动后才保存队列。当天返回时校验剩余题目，保留顺序、已完成数量及预计用时。暂缓记录保存在本地，至本地午夜过期。更改预算或主动再建一组会重新规划，旧草稿仍保留。完成后刷新仍显示完成态，直到重建计划或跨天。
   - 尚未完成第一题时，如果当前计划的草稿仍与首题匹配，「撤销暂缓」会保留该草稿与计划的关联。开始计划前后暂缓的题目，只要仍可练习且剩余时间足够，都会恢复到现有题目之后。刷新后，「继续计划」仍打开计划中的草稿，「继续单独练习」会打开单独练习的草稿。计划既没有关联草稿也没有完成记录时，撤销暂缓会重排计划。
   - 计划已有完成记录时，暂缓最后一道待做题会保留已完成数量、预计用时和原预算。刷新今日页后仍显示当前进度，计划不会自动完成或补题。撤销暂缓时，先扣除已完成和当前计划中题目的预计用时，再恢复仍可练习且剩余时间足够的题目。点击「继续计划」可以恢复匹配的草稿。
   - 启动计划或单题练习后，若在会话打开前离开今日页，迟到的响应不会改变当前页面、计划队列或返回链接。服务端已创建的草稿仍可继续练习。
20. **返回练习**。今日计划的每行显示题目、时长和箭头。鼠标悬停或键盘聚焦时显示「单独练习」或「继续单独练习」，读屏软件始终可以读出该操作。有可单独继续的练习时，题目旁会显示「草稿」。单题练习会排除计划绑定的会话，恢复同一题卡、模式和复习目标下最近更新的匹配草稿。选择重新开始会保留所有草稿，另开一次练习。两种操作均保留原计划队列。继续计划会重新打开绑定的会话。结算显示剩余数量和下一题标题，末题提供返回今日的入口。通过工具栏返回来源页时先等待草稿保存成功。题库按分类在会话存储中记住搜索、筛选、折叠分组和滚动位置，原题仍可见时恢复键盘焦点。
21. **桌面工作区**。复盘页先展示到期任务和薄弱项，再展示历史。设置页按训练、模型和隐私分区，顶部固定统一保存入口，保存失败后保留编辑内容。编写代码时可以收起考官栏进入专注模式。速查表与考官共用一栏，遵守 L3 限制。编写阶段突出运行，追问阶段突出回复。
   - 编写代码时，空白的考官对话区会提示测试通过后的下一步。AI 手撕和算法题进入追问，语法微操直接进入复盘。首条消息出现后，提示随即消失。在其他阶段（包括练习完成后），空白对话区仅显示「暂无消息」。
   - 编写代码时，点击**提问**或按 Ctrl/⌘+Enter 发送问题，编辑器仍可用。若要直接提交作答而不运行测试，输入说明后选择**提交回答**。测试通过进入追问后，点击**发送**或使用相同快捷键回复考官。输入法组词期间不会触发快捷键。
   - 到期复习独立加载。仅在历史记录读取成功后，复盘页才显示会话与薄弱项数量、空列表提示和考前冲刺入口。后续刷新失败时保留最近一次成功加载的列表。
   - 打开到期练习时，若离开复盘页或切换至考前冲刺，迟到的响应不会改变当前页面或草稿的返回链接。留在概览时，若请求失败，可在原行重试。

在题库中打开 **Add question** 后，当前页面分别保留手动录入草稿和粘贴的笔记。保存手动题不会清空笔记和候选题。保存勾选的候选题后，手动草稿、未勾选的候选题及其编辑内容仍会保留。只有保存最后一道候选题且笔记自提取后未改动，才会清空原文。保存失败时可以用原草稿重试。

在 Python 课程中切换到练习模式时，默认选中 L2，保留用户已手选的辅助档位。学习模式展示示例过程，保持 FSRS 不变。练习模式展示任务、输入输出示例和必要的函数接口。评分项标签会说明何时可查看细则。

完成 Python 第 04 课后可独立练习 Two Sum，练习完成后可尝试 3 分钟的配对计数变式。从题库进入并完成练习，或从今日的“最近一次”、“查看学习记录”或“最近练习”重开已完成的会话，都能看到这些可选操作。从“最近练习”继续草稿时，仍会打开原会话并可返回今日。后续练习可返回原题库标签或今日，并优先恢复最近匹配的独立编码草稿，包括从编码阶段暂停的草稿。已绑定计划、进入追问或复盘的草稿另行保留。如果重开的会话还有计划下一题，则优先提供该题。今日和复盘队列仍按原有顺序继续。

打开 Two Sum 或配对计数变式时，如果离开当前会话或收起题面，稍后返回的结果不会触发跳转、改变返回链接或今日计划，也不会显示过时的错误。服务器已创建的草稿仍可继续使用。题面保持展开时，若打开失败，可再次点击原按钮重试。

## 4. 可编译调用示例

```ts check
import { translate } from "@/components/lib/i18n";
import { cardTypeRoute, formatDuration, type StartSessionPayload } from "@/components/lib/ui-types";

const payload: StartSessionPayload = {
  cardId: "attention.self",
  mode: "practice",
  assistLevel: "L2",
};
const route = cardTypeRoute("ai_coding", "sess_01");
const timerText = formatDuration(125);
const badge = translate("en", "privacy.local_only");
void payload;
void route;
void timerText;
void badge;
```
