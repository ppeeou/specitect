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
| Reply edges and provider groups hurt the layout | Guide rules; cycle breaking by spec order (`GREEDY_MODEL_ORDER`) |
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

## Not verified

- The revised error messages have not been tried with an LLM. The same broken file now reports 18 errors and 1 warning in the first run instead of 16 and 2, because more is checked at once.
- Ten runs and one repair run are a small sample, from two models of one vendor.
- The briefs and the guide have the same author, so the briefs may be easier than real documents.
- Five of the ten diagrams from the runs were looked at; the rest were only validated and read.
- `--flatten` output is wrong in macOS `sips`: it ignores attribute selectors such as `[data-kind="async"]`. Other converters were not tried.
