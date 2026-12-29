# ADR-0010: Desktop scope, English-first interface, goal-oriented navigation and daily plan

English | [中文](0010-desktop-english-first-and-goal-oriented-navigation.zh.md)

| Field | Value |
| :--- | :--- |
| Status | Accepted |
| Date | 2026-12-29 |
| Revises | [ADR-0001](0001-product-shape-and-examiner-centric-workspace.md) sections 2.1–2.2, [ADR-0004](0004-card-skill-review-item-and-assessment.md) section 3 item 4 and [ADR-0005](0005-session-lifecycle-and-recovery.md) section 1 |

## 1. Context

A product review of v0.1 alpha on 2026-12-29 found that the learning engine is sound but the interface exposes too many internal mechanics at once. The next round of interface work needs recorded answers to four questions:

- Which devices bagu supports.
- Which language the interface uses.
- How top-level navigation is organized.
- What the daily plan needs from the user.

## 2. Decision

### 2.1 Desktop only

bagu targets desktop browsers on macOS and Linux. Phones and tablets are out of scope.

- No mobile navigation, touch layout or phone-specific breakpoint is planned.
- Layouts may assume a keyboard, a pointer and a three-pane coding workspace.
- Narrow desktop windows from 1024px to 1280px wide must stay usable, with no clipped primary action and no hidden navigation item.
- Issues that only affect phones or tablets are closed as out of scope.

### 2.2 English-first interface

English is the default interface language and the source of truth for UI copy. Technical interviews for AI engineering roles are often conducted in English. Reading prompts, rubric terms and examiner probes in English rehearses the vocabulary a candidate must later say aloud.

- The interface opens in English regardless of the browser locale.
- New UI copy is written in English first. The Chinese toggle remains an optional aid. Missing Chinese strings fall back to English and do not block a release.
- In English mode the interface chrome contains no Chinese text. Chinese LeetCode titles stay searchable and may appear only in the leetcode.cn link.
- Card content, examiner prompts and reference answers are authored in English.
- Project documentation keeps the bilingual pairing contract of [ADR-0003](0003-bilingual-documentation-parity-contract.md). This decision covers the application interface only.

### 2.3 Goal-oriented navigation

Top-level navigation follows what the user wants to do, not the card type. The six items become four:

| Item | Purpose | Replaces |
| :--- | :--- | :--- |
| Today | Daily plan, draft resume and a single primary action | Command Center |
| Library | All cards, with tabs for Algorithms, AI Coding, Theory and Syntax Drills | Coding Arena, Syntax Drills and Bagu Grilling pickers |
| Review | Session history, Weakness Profile and Cram Mode | History |
| Settings | Assistant, privacy, backups and practice defaults | Settings |

- Session workspaces keep their routes (`/coding/[id]`, `/drills/[id]` and `/bagu/[id]`). The old picker routes redirect to the matching Library tab.
- Keyboard chords become `g t`, `g l`, `g r` and `g s`.

### 2.4 Daily plan without an interview date

The Planner moves forward from v0.2 to v0.1.x. It does not ask for an interview date. Many candidates start preparing before they know the date, and a required date would block the first session.

- The only input is the minutes available today. The default is 30, with presets of 15, 30, 45 and 60. The last choice is remembered.
- The plan fills the budget with due review items first, then confirmed weaknesses, then new cards. Card types are interleaved.
- Today lists each task with its estimated time and offers one Start plan action. Finishing a task opens the next one.
- The user may swap or defer a task. Deferring keeps the original due date, as in ADR-0004.
- Target role is optional and deferred. Cram Mode remains the tool for a known deadline.

### 2.5 Interface baseline

These rules apply to every new or changed screen:

- Text meets WCAG 2.1 AA contrast, which is 4.5:1 for body text. The minimum font size is 12px, except for keyboard key caps.
- Each screen has at most one filled primary button.
- Training Wheels tiers show a readable name and a one-line description wherever they can be selected. L1, L2 and L3 remain as short codes. This revises the label rule in ADR-0005 section 1.

## 3. Consequences

### Positive

- Layout work focuses on a single form factor.
- The English interface doubles as interview vocabulary rehearsal.
- Four navigation items and one primary action per screen reduce choices before a session starts.
- A plan that needs only the available minutes removes setup friction on the first day.

### Trade-offs & Risks

- Users who prefer Chinese get a partial translation.
- Merging three pickers into Library touches routes, end-to-end tests and the architecture catalog.
- Without an interview date the Planner cannot pace toward a deadline. Cram Mode covers the final days.
- Short theory reviews on a phone, such as during a commute, are not supported.
