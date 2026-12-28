# How this was built

SNVTB Enhancer is a personal project I started to learn how to build software with AI. The extension itself contains no AI. I've built it with AI coding tools. I decide what to build, review what the agents produce, and test it on real boards before it ships.

## The problem

My target users are agile coaches (and their teams) who wanted Kanban flow metrics on their ServiceNow Visual Task Boards. They are the people I built it for, and their feedback has shaped it ever since. The first metric they asked for was work item age: how long each card has been in progress. ServiceNow does not show it on the card.

We tried custom fields, Flow Designer, SLA definitions, manual labels and separate reports first. Each one either customized the platform beyond its standard configuration or couldn't get the age visibly on the card. Then I had the idea to do it client-side in the browser instead: an Edge extension that reads the board and draws the age on each card, with no change to ServiceNow at all.

## From prototype to store

- **March 2025, the prototype.** I wrote the first prompt, pasted the code ChatGPT gave me into VS Code, tested it, and had a working prototype in about an hour. I kept iterating that way with the first agile coaches using it, before it had a repository: finding the right element on the page, placing the badge, handling errors.
- **March 2025, the repository.** The [first code commit](https://github.com/mikesnowbie/SNVTBEnhancer/commit/74e13d0) on 2025-03-06 added what already worked. The first feature request from a user, [custom day ranges and colors](https://github.com/mikesnowbie/SNVTBEnhancer/issues/1), was opened on 2025-03-11 and closed two days later.
- **2025 and 2026, the feedback loop.** The agile coaches using it told me what they needed, and I turned their requests into issues. Each became a feature:

| Issue | Request | Shipped |
| --- | --- | --- |
| [#3](https://github.com/mikesnowbie/SNVTBEnhancer/issues/3) | Different age ranges and colors per board | 2025-08 |
| [#4](https://github.com/mikesnowbie/SNVTBEnhancer/issues/4) | Stop counting age on completed cards | 2025-08 |
| [#16](https://github.com/mikesnowbie/SNVTBEnhancer/issues/16) | Service level expectation per board | v1.0.0 |
| [#19](https://github.com/mikesnowbie/SNVTBEnhancer/issues/19) | Export and import board settings so a team shares one setup | v1.0.0 |
| [#20](https://github.com/mikesnowbie/SNVTBEnhancer/issues/20) | Freshness indicators only on work in progress, not the backlog | v1.0.0 |
| [#27](https://github.com/mikesnowbie/SNVTBEnhancer/issues/27) | Non-US date formats, from a store review that said it only worked with US dates | v1.0.0 |
| [#41](https://github.com/mikesnowbie/SNVTBEnhancer/issues/41) | A toolbar popup with a board health dashboard | v1.2.0 |

## Usage

From Microsoft Partner Center, through 2026-11-29:

- 16 weekly users in the first week (March 2025), more than 100 every week since March 2026, and a peak of 122 in November 2026.
- 163 installs from the Edge Add-ons store.
- No marketing. People find it by word of mouth.

Partner Center counts a weekly user as an Edge browser that opened the extension in the past 7 days, including browsers where it is turned off.

## The tools, in order

I wrote it with three generations of AI coding tools:

1. **ChatGPT** (from March 2025): ChatGPT wrote blocks of code, and I pasted them into VS Code, tested them on a board, and committed what worked. That is how the prototype and the first version were built.
2. **Codex** (August to December 2025): Codex worked on its own branches, and I reviewed and merged pull requests from 12 of them, from [#5](https://github.com/mikesnowbie/SNVTBEnhancer/pull/5) to [#18](https://github.com/mikesnowbie/SNVTBEnhancer/pull/18). They covered features, a bug hunt, and fixes to the release pipeline.
3. **Claude Code** (May 2026 to now): Claude Code works in the repository under the rules in [`CLAUDE.md`](CLAUDE.md), which was added on 2026-05-26, the day of the first Claude co-authored commit. More than 100 commits carry a Claude co-author line.

Once the code was on GitHub, code scanning also helped. In August 2025 it flagged a prototype-pollution risk, and the [fix](https://github.com/mikesnowbie/SNVTBEnhancer/commit/ce9503e) is co-authored by GitHub Copilot Autofix.

## How a change ships now

1. **Request.** A GitHub issue (enhancement request), usually from an agile coach's request.
2. **Plan.** I agree on the approach with the agent before any code changes.
3. **Branch.** The agent works on its own branch, and the first commit bumps the version.
4. **Review.** I review the diff, and a separate review pass looks for bugs.
5. **Test.** A [Playwright suite](test/TESTING.md) drives Microsoft Edge with the extension loaded against a real ServiceNow instance.
6. **Pull request.** The agent opens it only after I confirm the tests passed.
7. **Release.** Merging to `main` runs [GitHub Actions](.github/workflows/release.yaml), which builds the store package and creates a versioned GitHub release.

## AGENTS.md: the spec and the guardrails

[`AGENTS.md`](AGENTS.md) is what every agent session reads first. The rules started out in [`CLAUDE.md`](CLAUDE.md), which now just imports this file so Codex and Claude Code follow the same instructions. `AGENTS.md` holds:

- **The rules:** never push to `main`, bump the version first, wait for my test results before opening a pull request, and add no dependencies.
- **The architecture:** which file does what, and the five places code runs (content script, popup, options page, shared module, version script).
- **The traps:** facts about how ServiceNow builds its boards that look wrong until you see them. Each one is there because an agent, or I, got it wrong once.

That last part is where most of the value is. Without it, a new session makes the same reasonable assumption about the page and reintroduces a bug that was already fixed.

## Worked example: freshness counts on large boards

[Issue #20](https://github.com/mikesnowbie/SNVTBEnhancer/issues/20) asked for freshness indicators that only count work in progress. The first version worked on small boards. On large boards the totals came out low.

1. **Guessing (2026-06-03 to 06-04).** A [counting fix](https://github.com/mikesnowbie/SNVTBEnhancer/commit/b665282) was [reverted](https://github.com/mikesnowbie/SNVTBEnhancer/commit/c4f8486) the next day. As a stopgap, the popup [told users to scroll every lane](https://github.com/mikesnowbie/SNVTBEnhancer/commit/d99df35) to get a complete total.
2. **A harness (2026-06-20).** I had the agent build a [Playwright harness](https://github.com/mikesnowbie/SNVTBEnhancer/pull/46) that loads the extension into Edge against a real board, so we could inspect the actual page instead of reasoning about it.
3. **Diagnosis (2026-06-25).** The harness showed the real cause. ServiceNow keeps off-screen cards on the page but hidden, and the code matched cards to lanes by their position on screen. A hidden card has no position, so every off-screen card was silently dropped from the work-in-progress count.
4. **Fix.** The [fix](https://github.com/mikesnowbie/SNVTBEnhancer/commit/2d8b071) matches cards to lanes through the page structure, which works whether a card is visible or not. Two regression tests ([07](test/cases/07-freshness-count-complete.js) and [08](test/cases/08-wip-freshness-hidden.js)) lock it in. The [scroll hint was removed](https://github.com/mikesnowbie/SNVTBEnhancer/commit/f5ddb14), and the board structure was [written into `CLAUDE.md`](https://github.com/mikesnowbie/SNVTBEnhancer/commit/662e4f0) so no later session repeats the mistake. It shipped in [pull request #48](https://github.com/mikesnowbie/SNVTBEnhancer/pull/48) as v1.3.1.

The lesson: once the agent could test against the real page, a cycle of guessing and reverting turned into a diagnosis.  Having a testing harness vastly accelerated development.
