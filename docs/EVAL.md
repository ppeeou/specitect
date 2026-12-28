# Evaluation with LLMs

Question: can an LLM that has only `specitect guide` turn a free-form planning document into a correct spec, and can it repair a broken spec from the error messages alone?

Run on 2026-12-27. Everything needed to run it again is in [eval/](../eval/README.md).

## Method

- Each run is a fresh agent in an empty folder with one brief and a `specitect` command. It may not read anything else, so all it knows comes from `guide`, `--help` and the tool's output.
- The command records every call, its exit code and a copy of the spec. Validity and the number of attempts come from this log, not from what the agent says about itself.
- Faithfulness was checked by reading each spec against its brief. Each brief contains traps: things that are undecided, out of scope, or not architecture.
- The briefs used in the runs were in Korean. The copies in `eval/briefs` are English translations.

## Round 1: first version of the guide

| Brief | Model | Valid on first `validate` | Invented components | Traps avoided | Notes |
|---|---|---|---|---|---|
| Serverless | Haiku | yes | 0 | all | Added an "AWS" group the brief does not mention |
| Microservices | Haiku | yes | 0 | all | |
| Microservices | Sonnet | yes | 0 | all | |
| RAG chatbot | Haiku | yes | 0 | all | Left out the employee who asks; grouped nodes by flow |
| RAG chatbot | Sonnet | yes | 0 | all | Added an "AWS" group |
| Multi-region | Haiku | yes | 0 | all | |

All six specs were valid on the first try, so this round said nothing about the error messages.

What the pictures showed, which the reports alone did not:

- A request and its reply drawn as two edges (Slack to the chatbot and back) made a cycle, and the layout put Slack on the far right with a line around the whole diagram.
- An "AWS" group around everything, with the web app outside it, forced a line around the whole diagram.
- A label broke inside its parentheses.

## Round 2: revised guide

Changes before this round: a "Modeling" section in the guide (what to leave out, groups only for named boundaries, external systems, queues, replies, conditions in labels, missing icons), an `external` tag styled by default, and a layout that keeps the nodes listed first in front when edges form a cycle.

| Brief | Model | Valid on first `validate` | Invented components | Traps avoided | Notes |
|---|---|---|---|---|---|
| Serverless | Haiku | yes | 0 | all | No provider group |
| Microservices | Haiku | yes | 0 | all | Payment provider tagged `external` |
| RAG chatbot | Haiku | yes | 0 | all | No provider group; third-party systems tagged `external`; the employee is present |
| Multi-region | Haiku | yes | 0 | all | Labelled two edges "HTTPS", which the brief does not state |

The four specs in `examples/` marked "Written by an LLM" come from this round, translated to English.

## Repair from error messages only

One Haiku agent got a spec with 16 errors and 2 warnings and could run only `validate` and `render`.

- It reached a valid spec with no warnings in 4 `validate` runs: 16 errors, then 2, then 0 errors with 2 warnings, then clean.
- Enough on their own: unknown field, invalid value, unknown reference with a suggestion, invalid id, unknown icon.
- Not enough:
  - An "empty group" warning that was really caused by a mistyped `parent` elsewhere.
  - A value under a wrong field name (`target: orderdb`) was not checked until the name was fixed, which cost a round.
  - `icon: redis` gave no candidate names, and the agent could not run `icons`.
  - An edge to a group did not say which nodes are inside it. The agent picked one, which duplicated another edge, and it then removed the edge. This is the one place where the author's intent was lost.

## Changes that came out of the evaluation

| Finding | Change |
|---|---|
| Reply edges and provider groups hurt the layout | Guide rules; cycle breaking by spec order (`GREEDY_MODEL_ORDER`). This fixed cycles among nodes outside groups only; see the review below |
| No guidance for external systems, queues, undecided items, missing icons, regions | Guide "Modeling" section; `external` tag; `boundary` documented for regions |
| Protocol labels added without a source | Guide: do not invent protocols |
| Label broke inside parentheses | Wrapping evens out lines and avoids splitting parentheses |
| `--icons` with a file printed a raw Node error | Clear message, exit code 2 |
| Misleading "empty group" | Not reported when a group reference is broken |
| Values under wrong field names unchecked | Read through the wrong name, so one run reports both problems |
| `icon: redis` | The message suggests matching icons |
| Edge to a group | The message lists the nodes inside the group |

Two things tried and dropped, both after looking at the result:

- `MODEL_ORDER` cycle breaking turned back every edge that points to an earlier node, cycle or not, and broke `data-pipeline`.
- Advising `direction: down` for side-by-side regions: with replication edges between them the regions stack instead, and the diagram gets three times as tall.

## Independent review and round 3

A separate review wrote four specs by hand (20 and 32 nodes, edge cases, unsupported features) and ran one more agent on a new brief. Its findings were checked and confirmed:

| Finding | Change |
|---|---|
| Diagrams are too wide from about 15 nodes, not 30: 20 nodes were 3676 px | Tighter default spacing, labeled edges share the layer gap, edge labels wrap, `--max-width` draws top-down, and the guide recommends `down` above about ten nodes. See the table below |
| A cycle through a group still sent the first node to the far side | The first node is pinned to the first layer when only cycle edges lead back to it |
| Async edges looked like group borders (both gray and dashed) | Group borders are solid except zones; async dashes are shorter |
| A long edge label covered three other labels, with no warning | Labels wrap, are placed clear of nodes, labels and other lines, and a `label-overlap` warning is reported when no spot is free |
| Leaving undecided items out hides that a decision is pending | A `planned` tag, drawn faded, and a guide rule for it |
| `--set font-size=20` and theme rules outside `.specitect` passed silently | Warnings `unknown-theme-variable` and `theme-unscoped-rule` |
| `render()` threw a TypeError for a plain object | `parse` and `render` accept objects |

Width in px, same specs before and after:

| Spec | Before | After, `right` | After, with `--max-width` |
|---|---|---|---|
| 20 nodes, 5 groups (`examples/saas-platform`) | 3676 x 961 | 2970 x 922 | 1128 x 2214 (`down`) |
| 17 nodes, 3 groups, written by the review's agent | 2628 x 1091 | 1680 x 1329 | no narrower in `down` |
| 32 nodes, 7 groups | 3513 x 1342 | 3157 x 1285 | 1318 x 3059 (`down`) |
| 10 nodes, 6 groups (`examples/eks-microservices`) | 2283 x 803 | 1873 x 783 | 749 x 1702 (`down`) |

Left-to-right diagrams are 10 to 36 percent narrower, which is still too wide for a document. Top-down is what makes them fit.

A compact layout was added afterwards (`--compact`): the top level keeps its direction and the inside of every group runs across it.

| Spec | `right` | `right`, compact | `down` |
|---|---|---|---|
| `examples/multi-region-dr`, 12 nodes | 1929 x 561 | 1189 x 998 | |
| `examples/eks-microservices`, 10 nodes | 1868 x 789 | 1277 x 1248 | 746 x 1738 |
| `examples/saas-platform`, 20 nodes | 2970 x 922 | 1814 x 1931 | 1128 x 2214 |
| 32 nodes, 7 groups | 3157 x 1285 | 1367 x 2944 | |
| 17 nodes, 3 groups, written by the review's agent | 1680 x 1329 | 2043 x 1413 | |

Compact helps most where groups hold chains: two regions end up side by side, each running top-down. It does not help the last spec, which has few groups and many edges between them; there it is wider. Three compact diagrams were looked at; all eleven examples pass the geometric checks in compact mode.

Round 3, Haiku, after these changes:

| Run | Result |
|---|---|
| RAG chatbot | Valid on first `validate`, nothing invented. Redis cache and personal data filtering tagged `planned`, unconnected. Chose `down`: 1060 x 928 |
| Microservices | Valid on first `validate`, nothing invented. Monitoring tagged `planned`, CI/CD left out. Chose `down`: 816 x 1779 |
| Repair from messages only | Clean after 3 `validate` runs instead of 4. One loss of intent remains: an edge to a group whose members could not be determined was removed |

After round 3: an abbreviated value (`net`) now suggests the value it abbreviates, and a duplicate id suggests a new one.

## Round 4: new fields

`sublabel`, `count`, `step`, `bidirectional` and edges to a group were added, with guide rules for each. Two Haiku runs:

| Run | Result |
|---|---|
| Microservices | Valid on first `validate`, nothing invented. Sublabels for products (`Redis` / `ElastiCache`), `planned` monitoring, `external` payment provider. Chose `down`: 866 x 1910. A `label-overlap` warning from `render` led it to shorten the label, after which the render was clean |
| Multi-region | Valid on first `validate`, nothing invented. Sublabels for roles (`writer`, `read-only`, `not replicated`). Did not use `step`, `count` or `bidirectional`, which the brief gives no reason for. Chose `down`: 694 x 1768 |

Two things the runs showed, both then addressed in the guide:

- The microservices run numbered a seven-step chain that the brief does not describe as a sequence. The guide now says to number only an order the source states.
- The multi-region run left out the region "to be reviewed next year" instead of tagging it `planned`. The guide now says that such an item is planned, and that only what the source calls out of scope is left out.

The microservices agent reported that the overlap warning came from `validate`. The call log shows it came from `render`; `validate` does not lay the diagram out.

## Rounds 5 and 6: guide changes and the generic icons

Two Haiku runs on the same briefs, after the guide changes from round 4:

| Run | Result |
|---|---|
| Multi-region | Valid on first `validate`, nothing invented. The region "to be reviewed next year" is now a `planned` node with that note as its sublabel. No `step`, because the brief states no order. Chose `down`: 672 x 1833 |
| Microservices | Valid on first `validate`, nothing invented. `step` on four edges of the order flow instead of seven, reported as its own reading of the brief. Monitoring `planned`, CI/CD left out. Chose `down`: 866 x 1884 |

A sixth run used a new brief that names roles only and no products (`eval/briefs/logical.md`), after the `generic` icon pack and its guide rule were added. Haiku: valid on first `validate`, nothing invented, every icon from the `generic` pack and none from a vendor pack, the phase 2 search tagged `planned`, the external email provider tagged `external`, the budget meeting left out. `step` on the six edges of the booking flow, which the brief describes in order. 1547 x 468.

One finding from round 5: the microservices run tagged the database `critical`, which the brief does not say. The guide now says to use `critical` only for what the source calls critical. It also now says that groups and edges take tags, and gives an example of an edge to a group, both asked for in the multi-region report.

## Second independent review

The review ran the same specs again after the changes above, wrote one more with the new fields, and repeated its agent run. It confirmed the earlier findings as fixed and raised new ones, which were reproduced before acting on them:

| Finding | Change |
|---|---|
| `--max-width 1000` gave 1470 px, and tightening six spacing variables by hand still gave 1333 px | `--max-width` now tightens spacing itself, to 75% and then 55%, after trying the arrangements |
| The hint on failure said "shorten labels" when the cause was elsewhere, and the output said "drawn down to fit" although it did not fit | The warning names the widest row of elements and any lines outside the boxes; the output says "narrowest is ..." when it does not fit |
| Returning edges (a webhook, a queue feeding back into the VPC) ran around the whole diagram | Cycles are broken before layout, per container, and the returning edge is laid out as a forward edge and drawn reversed |
| In a PNG a label with an emoji became a row of empty boxes | Color emoji are left out of PNG output with a `png-emoji` warning. The cause is in the converter: one emoji breaks its whole line |
| Planned edges were almost invisible | Planned edges are dotted at full strength; only planned boxes are faded |
| An unconnected planned node sat beside the entry point and read as one | Unconnected top-level nodes are placed in a row below the diagram |
| No hint for `kind: bidirectional`, `status: planned`, `bidirectional: yes` | Each now says what to write instead |
| "Several" instances could not be written | `count: many` |
| A shared step number was allowed but not explained | The guide says that edges forming one step share its number |

Width in px for the review's specs, before and after this round:

| Spec | Before | After | After, `--max-width 1000` |
|---|---|---|---|
| 20 nodes, written by the review's agent (`down`) | 1635 x 1816 | 1353 x 1782 | 1235 x 1612, does not fit: the VPC beside the image store is 1187 px |
| 17 nodes, the first review's agent run (`right`) | 1680 x 1329 | 1694 x 1307 | 1322 x 1591, does not fit |
| `examples/saas-platform`, 20 nodes | 2970 x 922 | 3016 x 887 | 976 x 1914, fits (`down`, spacing 55%) |
| 32 nodes, 7 groups, `--max-width 1200` | 1318 x 3059 | | 1188 x 2520, fits (compact, spacing 55%) |

Without options the widths are about the same as before; the gain there is that returning edges no longer circle the diagram. With `--max-width`, one of the two agent-written 20-node diagrams still does not reach 1000 px.

Not addressed from this review: overlapping boundaries. Marking new against existing parts is left to a tag of the author's own and a theme rule, which the guide and THEMING.md now show.

## Round 7: the MCP server (2026-12-28)

Claude Code ran as a fresh process with only the five MCP tools: no shell, no files, no project instructions. The prompt gives the document and asks for an SVG. It names no tool and does not mention the guide, so the order of work can only come from the server. `eval/run-mcp.ts` runs it and records every call. Twelve runs: eleven Haiku, one Sonnet.

Every run called `guide` first, looked up icons, and ended with a rendered diagram. No run invented a component. Where `validate` was called, the first spec was valid; Sonnet went straight to `render`, also without an error. The returned picture was used: two runs reported crossing lines from it.

`eval/briefs/two-diagrams.md` is new and asks for a proposal and an operations diagram of one system with two availability zones. Haiku and Sonnet both answered with one spec, two `views`, a `role` on the nodes and `markers` for the zones, which no run had exercised before.

| Finding | Change |
|---|---|
| The guide told an agent without a shell to run `specitect validate <file>` | `guide({ audience: 'mcp' })` describes the tools instead. The hints in messages name the tools too |
| The spec was lost: the agent could not write files, so only the SVG remained | `render` takes `save_spec`. Every later run used it |
| `Wrote a.svg.` did not say where, and both agents reported being unsure | The full path is printed |
| A view could not hide markers, so the client's diagram showed the availability zones | `hide` takes marker ids. Both later runs used it |
| "Leave out schedules" made an agent drop the EventBridge schedule that starts a job | The guide says project dates, and that a scheduler is architecture. All five later runs drew it |
| `aws:ecs fargate` found no icon although each word does | The answer lists what the single words match |
| Haiku wrote `output` as the last line of the spec text instead of as an argument, and repeated it up to three times | See below |

The misplaced `output` took three attempts. A hint that names the mistake did not stop the repetition (2 of 3 Haiku runs still did it). Listing `spec` as the last argument did not either (2 of 4). Now `render` takes the lines out, uses them as arguments and says so. In the two runs after that, one made the mistake and still finished with a single `render`. `validate` stays strict.

Also reported:

- A line that enters a group from above passed behind the title of the group. Changed the same day: the title moves to a free place when the group is wide enough. See the roadmap for the rest.
- A view cannot drop a tag or change a label, so `critical` also shows in a proposal.
- An undecided item without a place in the flow (personal data filtering) was drawn as `planned` in one of six runs and only reported in the others.

## Round 8: another client, other vendors, documents by others (2026-12-28)

`eval/run-mcp.ts` also runs GitHub Copilot CLI (`copilot`). Copilot chose the model itself (`auto`): GPT-6 Luna (OpenAI) or MAI Code 2 Flash (Microsoft). Two new briefs were not written by the author of the guide: the architecture sections of two open-source READMEs, unchanged except for links and images.

| Brief | Client, model | Result |
|---|---|---|
| Voting app (Docker) | Copilot, GPT-6 Luna | Valid on first `validate`, rendered once. Short prompt without a report. The spec was not saved |
| RAG chatbot | Copilot, MAI Code 2 Flash | Valid, nothing invented, schedule drawn, Redis cache `planned`. Left out the employee who asks |
| Two diagrams | Copilot, GPT-6 Luna | One YAML indentation error, repaired from the message in one step. Two views, markers hidden in the proposal. Put the database writer and reader into a group "Ticket database", which the brief does not name as a boundary. Six `render` calls, see below |
| Online Boutique (Google) | Copilot, GPT-6 Luna | Valid on first `validate`. All 11 services, Redis and the European Central Bank |
| Online Boutique (Google) | Claude Code, Haiku | Valid. All 11 services and Redis, a user added as an assumption and reported |

Every run called `guide` first without being told to. No run invented a connection: the Online Boutique text does not say what the frontend calls, and both models left those services unconnected and reported it.

| Finding | Change |
|---|---|
| GPT-6 Luna reworded and shortened labels twice because of `label-overlap`, as the hint said, and then deleted two of them. Shortening cannot work: the layout narrows the gap by the same amount | `render` now makes room itself. Over 168 renders (the examples and agent-written specs, both directions, compact or not, two font sizes) overlapping labels went from 72 to 1. Those diagrams grew by at most 86 px; diagrams without an overlap did not change. The hint no longer says to shorten. A second run of the brief with the same model needed two `render` calls instead of six and kept its labels |
| Haiku: the guide does not say what to do with a component whose connections are not stated | The guide says to draw it without edges and to report it |

## Not verified

- Round 8 is six runs, with models Copilot chose. How much results vary between runs of one brief is unknown.


- None of the changes from the second review were tried with an LLM.
- `role`, `views` and `markers` were used in three runs, all on one brief (round 7).
- The two message changes made after round 3 and the guide changes made after round 5 have not been tried with an LLM.
- `count`, `bidirectional` and edges to a group were not used by any run, so only the tests and the feature-tour example exercise them.
- Added after round 3, see round 4 below: `sublabel`, `count`, `step`, `bidirectional`, and edges that end at a group.
- Not addressed from the review: overlapping boundaries. A node still belongs to one group.
- The runs with the CLI are a small sample, from two models of one vendor.
- All briefs except the two of round 8 have the same author as the guide, so they may be easier than real documents.
- Five of the ten diagrams from the runs were looked at; the rest were only validated and read.
- `--flatten` output is wrong in macOS `sips`: it ignores attribute selectors such as `[data-kind="async"]`. Other converters were not tried.
