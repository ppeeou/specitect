# Spec format (v1)

Specitect accepts only this fixed grammar. Free-form documents such as planning notes are converted to it by the user's LLM, which reads `specitect guide`. The tool itself calls no LLM API.

File names are `*.specitect.yaml`. JSON is also accepted. The source of truth is [schema.ts](../packages/specitect/src/schema.ts), and you can get the JSON Schema with `specitect schema`.

```yaml
specitect: 1
title: Order Service
direction: right
groups:
  - id: vpc
    label: VPC
    kind: network
nodes:
  - id: api
    label: Order API
    icon: aws:ecs
    group: vpc
    size: lg
  - id: db
    label: Order DB
    icon: aws:rds
    group: vpc
    tags: [critical]
edges:
  - from: api
    to: db
    label: save order
    kind: data
```

## Fields

| Location | Field | Required | Description |
|---|---|---|---|
| Top-level | `specitect` | yes | Format version. Always `1` |
| | `title` | yes | Diagram title |
| | `description` | | System description |
| | `direction` | | `right`(default) or `down` |
| | `groups`, `edges` | | Default is empty list |
| | `markers` | | A second boundary that cuts across the groups: `id` and `label` each. See "Markers" |
| | `views` | | Several diagrams from this one spec. See "Views" |
| | `nodes` | yes | 1 or more |
| groups | `id`, `label` | yes | |
| | `kind` | | `boundary`(default), `network`, `zone`, `cluster` |
| | `parent` | | Parent group id |
| | `icon` | | `pack:name`. Displayed next to label |
| | `description` | | Tooltip display |
| | `tags` | | Tags for theme reference |
| nodes | `id`, `label` | yes | |
| | `sublabel` | | A second, smaller line under the label: the product, engine or one key fact. Visible in images, unlike `description` |
| | `icon` | | `pack:name`: the product. Box with only label if neither `icon` nor `role` is given |
| | `role` | | What the node is, whatever the product: `database`, `queue`, `service`. A name from the `generic` pack. Without an `icon` the node is drawn with the icon of its role |
| | `group` | | Group id it belongs to |
| | `description` | | Tooltip display |
| | `size` | | `sm`, `md`(default), `lg`. Relative size based on importance |
| | `markers` | | Ids of the markers the node carries |
| | `count` | | Number of identical instances, 2 or more, or `many` when the source gives no number. Drawn as a stack of cards, with a badge for a number |
| | `tags` | | Tags a theme can style. The base theme highlights `critical`, gives `external` a dashed border and draws `planned` faded |
| edges | `from`, `to` | yes | Ids of nodes, or of groups when the edge concerns everything in the group. From the side that starts the request to the side that receives it |
| | `label` | | Content being transmitted |
| | `kind` | | `sync`(default), `async`, `data` |
| | `step` | | Position in a numbered flow: 1, 2, 3. Drawn as a numbered badge. Edges that together make one step share a number |
| | `bidirectional` | | `true` for an arrow at both ends |
| | `tags` | | Tags for theme reference |

A spec has no coordinates, pixel sizes, colors or fonts. The order of the lists carries over to the diagram. Titles, labels and descriptions can be in any language; ids, tags and field names are English.

## Markers

Groups are a tree: a node is in one group. For a second boundary that cuts across them, such as an availability zone across subnets or the team that owns a component, define markers and list them on the nodes:

```yaml
markers:
  - id: az-a
    label: Availability zone A
nodes:
  - id: db
    label: Orders DB
    group: private-subnet
    markers: [az-a]
```

A marker is drawn as a colored dot on the top border of each node that carries it, and a legend under the diagram says what each color stands for. The base theme has eight colors; a ninth marker starts again at the first. See [examples/availability-zones.specitect.yaml](../examples/availability-zones.specitect.yaml).

## Views

A spec may describe several diagrams of the same system. Each node names both its product (`icon`, `sublabel`) and its `role`, and each entry of `views` says how to draw one diagram:

| Field | Required | Description |
|---|---|---|
| `id` | yes | Unique id of the view |
| `title`, `description`, `direction` | | Default: the spec's own |
| `icons` | | `product`(default) or `role`. `role` draws every node with the icon of its role |
| `sublabels` | | `false` leaves the sublabels out |
| `hide` | | Ids of nodes, groups and markers to leave out. A hidden node is stepped over: what called it is joined to what it called. A hidden group is dissolved: what was inside moves to the group around it. A hidden marker loses its dots and its legend entry. An id that names both an element and a marker means the element |

`specitect render <file> --view <id>` draws one view, `--all-views` draws each. Without either the whole spec is drawn. See [examples/order-views.specitect.yaml](../examples/order-views.specitect.yaml).

## Validation Rules

Errors (not rendered):

- id and tag names follow `^[a-z][a-z0-9-]*$`. Ids must be unique across groups and nodes.
- `group` and `parent` point to existing groups. `from` and `to` point to existing nodes or groups.
- An edge cannot join a group to itself or to something inside it (`edge-inside-group`).
- Group's `parent` does not create cycles.
- Unknown fields are not allowed. A value under a commonly mistaken field name (`source` for `from`) is still checked, so one run reports both problems.

Warnings (the spec still renders; with `--strict` they fail the run):

- Nonexistent icons or icon packs. Draw without icon.
- Empty groups (not reported while a group reference is broken, since that is the likelier cause) and duplicate edges.
- Found while drawing: a label with no free spot (`label-overlap`), a diagram wider than `--max-width` in every arrangement (`too-wide`, which names the row that makes it wide and the width that folding rows could reach), `--compact` giving a wider diagram (`compact-wider`), and emoji left out of a PNG (`png-emoji`).

Notes (`info`; nothing is wrong, and `--strict` ignores them):

- Wide rows were folded into two to meet `--max-width` (`rows-folded`, with the size before and after).

All issues are reported at once. Each entry has location, fixed code, cause, and fix suggestion.

```
order.specitect.yaml:5:5 error unknown-field nodes[0].name
  Unknown field "name".
  hint: Use "label" instead.
order.specitect.yaml:6:11 warning unknown-icon nodes[0].icon
  Icon "aws:lamda" does not exist, so it is drawn without an icon.
  hint: Did you mean "aws:lambda"?
order.specitect.yaml:12:9 error unknown-reference edges[0].to
  Node "orderdb" does not exist.
  hint: Did you mean "order-db"?
```

With `--json`, same content is returned in `{ ok, results: [{ file, ok, diagnostics: [{ severity, code, message, path, line, column, hint }] }] }` format.

Error codes: `syntax`, `invalid-type`, `missing-field`, `unknown-field`, `invalid-value`, `invalid-id`, `invalid-tag`, `invalid-icon`, `empty-list`, `empty-value`, `duplicate-id`, `unknown-reference`, `edge-inside-group`, `unknown-view`, `empty-view`, `group-cycle`.
Warning codes: `unknown-icon`, `unknown-icon-pack`, `unknown-role`, `unused-marker`, `empty-group`, `duplicate-edge`, `label-overlap`, `too-wide`, `compact-wider`, `png-emoji`, `invalid-theme-value`, `theme-font-size`, `unknown-theme-variable`, `theme-unscoped-rule`.

## LLM Writing Guide

`specitect guide` prints it. The source is [guide.ts](../packages/specitect/src/guide.ts). Contents include:

1. Workflow: Write, `validate`, fix errors, `render`
2. Rules: do not invent components that the source does not state, do not write coordinates or colors, write text in the language of the source
3. Modeling: what to leave out, when to add a group, external systems, queues, replies, conditions and order
4. Field tables and allowed values
5. How to find icon names, and the packs that are loaded
6. A complete example and common mistakes
7. How to change the look

Tests check that the example in the guide is valid and that every field and allowed value appears in the guide. The guide was also tried with real LLMs; see [EVAL.md](EVAL.md).
