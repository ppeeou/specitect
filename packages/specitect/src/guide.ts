import { DIRECTIONS, EDGE_KINDS, GROUP_KINDS, NODE_SIZES, VIEW_ICONS } from './schema.ts';

const FENCE = '```';
const list = (values: readonly string[]) => values.map((v) => `\`${v}\``).join(', ');

export interface GuideOptions {
  /** Loaded icon packs, listed at the end so the reader knows which prefixes work. */
  packs?: { prefix: string; title?: string; count: number }[];
  /** What the reader works with: the command line, or the tools of the MCP server. Default `cli`. */
  audience?: 'cli' | 'mcp';
}

/** The parts of the guide that say how to operate Specitect. Everything else is the same for both audiences. */
const OPERATION = {
  cli: {
    workflow: `1. Write the spec as YAML in a file named \`<name>.specitect.yaml\`.
2. Run \`specitect validate <file>\`. Fix every error it reports and run it again.
3. Run \`specitect render <file>\` to produce the SVG. It can report warnings that only show
   once the diagram is laid out, such as a label with no free spot. Fix those and render again.
   To look at the result yourself, render a PNG: \`specitect render <file> -o diagram.png\`.

Add \`--json\` to any command for machine-readable output.`,
    views: '`specitect render <file> --view <id>` draws one view, `--all-views` draws each to its own file.',
    findIcons: `Find icon names with \`specitect icons <words>\`, for example \`specitect icons queue\`.
\`specitect icons generic:\` lists a whole pack.`,
    ownIcons: '\nA folder of your own SVG files can be added with `--icons <dir>=<prefix>`; `logo.svg` becomes `<prefix>:logo`.',
    look: `- \`specitect render <file> --theme dark\` uses a built-in theme.
- \`specitect render <file> --theme company.css\` uses your own.
- \`specitect render <file> --set sp-font-size=16px\` changes one variable.
- \`specitect render <file> --compact\` keeps the top level in the direction of the diagram and
  lays the inside of every group out across it: narrower and taller, good for nested groups.
- \`specitect render <file> --max-width 1200\` tries compact, the other direction,
  tighter spacing and folding wide rows when the diagram is wider than that. Folding makes it
  taller; \`--no-fold\` turns that off. If nothing fits, the warning names the row of elements
  that makes it wide: split the diagram there.
- \`specitect theme\` prints the base theme with every variable, as a starting point.`,
  },
  mcp: {
    workflow: `1. Write the spec as YAML. Pass it to the tools as \`spec\`, or as \`file\` when it is saved in a file.
2. Call \`validate\`. Fix every error it reports and call it again.
3. Call \`render\` with \`output\` to write the SVG or PNG. It can report warnings that only show
   once the diagram is laid out, such as a label with no free spot. It also returns a picture:
   look at it, and fix the spec and render again if it does not read well.
4. Keep the spec, because it is the source of the diagram. If you cannot write files yourself,
   give \`render\` a \`save_spec\` path such as \`<name>.specitect.yaml\`.

\`output\`, \`view\`, \`theme\` and the other options are arguments of the tool, next to \`spec\`. They are
never written inside the spec.`,
    views: 'Call `render` once for each view, with `view: <id>` and its own `output`.',
    findIcons: `Find icon names with the \`icons\` tool, for example with the query \`queue\`.
The query \`generic:\` lists a whole pack.`,
    ownIcons: '',
    look: `These are arguments of \`render\`:

- \`theme: ["dark"]\` uses a built-in theme.
- \`theme: ["company.css"]\` uses your own, as a path or as CSS text.
- \`vars: {"--sp-font-size": "16px"}\` changes one variable.
- \`compact: true\` keeps the top level in the direction of the diagram and lays the inside of
  every group out across it: narrower and taller, good for nested groups.
- \`max_width: 1200\` tries compact, the other direction, tighter spacing and folding wide rows
  when the diagram is wider than that. Folding makes it taller; \`fold: false\` turns that off.
  If nothing fits, the warning names the row of elements that makes it wide: split the diagram there.

The \`theme\` tool returns the base theme with every variable, as a starting point.`,
  },
};

/** A complete, valid spec. Tests parse it, so the guide cannot drift from the format. */
export const GUIDE_EXAMPLE = `specitect: 1
title: Order service
description: Customers place orders; payment is processed asynchronously.
direction: right

groups:
  - id: vpc
    label: VPC
    kind: network
  - id: private-subnet
    label: Private subnet
    kind: zone
    parent: vpc

nodes:
  - id: customer
    label: Customer
    icon: aws:user
  - id: order-api
    label: Order API
    icon: aws:ecs
    group: private-subnet
    size: lg
    count: 3
  - id: order-db
    label: Order DB
    sublabel: PostgreSQL
    icon: aws:rds
    group: private-subnet
    description: Primary store for orders
    tags: [critical]
  - id: order-events
    label: Order events
    icon: aws:sqs
  - id: payment-worker
    label: Payment worker
    icon: aws:lambda

edges:
  - from: customer
    to: order-api
    label: place order
    step: 1
  - from: order-api
    to: order-db
    label: save order
    kind: data
    step: 2
  - from: order-api
    to: order-events
    label: order created
    kind: async
    step: 3
  - from: order-events
    to: payment-worker
    kind: async
`;

/**
 * How to write a Specitect spec. Written for LLMs and people alike: reading this
 * alone is enough to produce a valid spec.
 */
export function guide(options: GuideOptions = {}): string {
  const packs = options.packs?.length
    ? options.packs.map((p) => `- \`${p.prefix}\`: ${p.title ?? p.prefix}, ${p.count} icons`).join('\n')
    : '- No icon packs are loaded. Nodes are drawn as labeled boxes.';

  const operation = OPERATION[options.audience ?? 'cli'];

  return `# Writing a Specitect spec

Specitect turns a spec file into a system architecture diagram (SVG).
You describe what the system consists of. Specitect decides positions, sizes and colors.

## Workflow

${operation.workflow}

## Rules

- Describe only what the source material states. Do not invent components, connections,
  technologies or protocols. If something needed is unclear, ask instead of guessing.
- Write titles, labels and descriptions in the language of the source material, unless the
  user asks for another. Ids, tags and field names are always English.
- Never write coordinates, pixel sizes, colors or fonts. They are not part of the format.
- Unknown fields are errors. Use only the fields listed below.
- An id uses lowercase letters, digits and hyphens and starts with a letter: \`order-db\`.
  Ids are unique across groups and nodes.
- Every \`group\`, \`parent\`, \`from\` and \`to\` must name an id that exists.
- An edge ends at a node. It may end at a group when it concerns everything in the group, such
  as a monitor that scrapes a whole cluster, but it may not join a group and something inside
  that group.
- Direct an edge from the side that initiates the call to the side that receives it.
- Order matters: elements appear in the diagram roughly in the order they are listed.
  List nodes in the order a request travels, starting with whoever starts it.

## Modeling

- **Left out on purpose:** leave out what the source excludes or calls out of scope, and
  anything that is not architecture (project dates, staffing, costs). A scheduler that starts a
  job is architecture. Say what you left out when you report back.
- **Planned or undecided:** a component the source describes as planned, optional or still to
  be decided is shown with the tag \`planned\` and the open point in its label, such as
  \`Answer cache (Redis, undecided)\`. It is drawn faded. Connect it only if the source says what
  it connects to; a planned node without edges is fine. "To be reviewed next year" is planned.
  Leave an item out only when the source says it is out of scope or not to be drawn.
- **When you cannot ask:** leave the unclear part out, and report the question and every
  assumption you made. When the source names a component but not what it connects to, draw the
  component without edges and report the gap.
- **Groups:** add a group only for a boundary the source names (a VPC, a subnet, a cluster, a
  region, a team). Do not wrap everything in a provider box such as "AWS" unless the source does.
- **A second boundary:** a node is in one group. When the source also describes a boundary
  that cuts across the groups, such as an availability zone across subnets or the team that
  owns a component, define it under the top-level \`markers\` (each with an \`id\` and a
  \`label\`) and list it on the nodes with \`markers: [az-a]\`. It is drawn as a colored dot on
  the node, with a legend. Pick the boundary the diagram is mainly about for the groups.
- **Outside every group:** users, third-party systems and global services (DNS, CDN) take no
  \`group\`. Tag third-party systems with \`external\`.
- **Queues, topics and event buses:** edges follow the message: producer to queue, queue to
  consumer, both \`async\`, even though the consumer is the one that polls.
- **Responses:** draw one edge per interaction, in the direction of the request. Do not add a
  second edge for the reply. A later call in the other direction (a webhook, a callback, an
  answer posted back) is its own interaction and gets its own edge. Use \`bidirectional: true\`
  only when both sides start exchanges over one connection, such as a WebSocket or peers.
- **Direction:** \`right\` suits a short request flow. \`down\` is much narrower: use it for
  pipelines, for more than about ten nodes, and whenever the diagram goes into a document.
- **Conditions and order:** a condition goes in the edge label, such as \`on failover\`. When
  the source describes a sequence, put it in \`step\`: number those edges 1, 2, 3 instead of
  writing numbers in labels. Edges that together make one step share its number. Do not number
  edges whose order the source does not state.
- **What must be visible:** a \`description\` is only a tooltip, so it is missing from images and
  print. Keep the label to the role, and put the product or one key fact in \`sublabel\`:
  label \`Order DB\`, sublabel \`Aurora PostgreSQL\`.
- **Several identical instances:** set \`count\`, for example \`count: 3\` for three replicas or
  \`count: many\` for "several", instead of repeating the node or writing it in the label.
- **Tags:** nodes, groups and edges all take \`tags\`. Use \`critical\` only for what the source
  calls critical or a single point of failure, not for whatever seems important. For another
  distinction the source makes, such as new versus existing parts, use a tag of your own
  (\`tags: [new]\`) and say so: a theme can style it.
- **Which icon:** use a vendor icon (\`aws:\`, \`k8s:\`) when the source names that product. When
  the source names only a role (a database, a queue, a service), or the product has no icon,
  use the vendor-neutral \`generic:\` pack: \`generic:database\`, \`generic:queue\`,
  \`generic:service\`. If nothing fits, leave \`icon\` out; a labeled box is fine.

## Format

Write the sections in this order: groups, then nodes, then edges.

### Top level

| Field | Required | Value |
|---|---|---|
| \`specitect\` | yes | Always \`1\` |
| \`title\` | yes | Diagram title |
| \`description\` | no | One or two sentences about the system |
| \`direction\` | no | ${list(DIRECTIONS)}. Default \`right\` |
| \`groups\` | no | List of groups |
| \`nodes\` | yes | List of nodes, at least one |
| \`edges\` | no | List of edges |
| \`markers\` | no | List of markers, for a boundary that cuts across the groups. See "A second boundary" |
| \`views\` | no | List of views, when one spec should give several diagrams. See "Views" |

### groups: boundaries that contain nodes

| Field | Required | Value |
|---|---|---|
| \`id\` | yes | Unique id |
| \`label\` | yes | Text shown on the group |
| \`kind\` | no | ${list(GROUP_KINDS)}. Default \`boundary\` |
| \`parent\` | no | Id of the group this group is inside |
| \`icon\` | no | \`pack:name\`, shown next to the label |
| \`description\` | no | Shown as a tooltip |
| \`tags\` | no | List of words a theme can style |

Kinds: \`network\` for a VPC or virtual network, \`zone\` for a subnet or availability zone,
\`cluster\` for a Kubernetes or compute cluster, \`boundary\` for anything else (a region, an
account, a namespace, a team, a domain).

### nodes: the components

| Field | Required | Value |
|---|---|---|
| \`id\` | yes | Unique id |
| \`label\` | yes | Text shown on the node. Keep it short |
| \`sublabel\` | no | A second, smaller line under the label: the product, engine or one key fact |
| \`icon\` | no | \`pack:name\`, for example \`aws:lambda\`. Without it the node is a labeled box |
| \`role\` | no | What kind of thing the node is, whatever the product: \`database\`, \`queue\`, \`service\`, \`gateway\`, \`user\`. A name from the \`generic\` pack. A node with a role and no icon is drawn with the icon of the role |
| \`group\` | no | Id of the group the node is inside |
| \`description\` | no | What the component does. Shown as a tooltip |
| \`size\` | no | ${list(NODE_SIZES)}. Default \`md\`. Use \`lg\` for the main components, \`sm\` for minor ones |
| \`count\` | no | Number of identical instances, 2 or more, or \`many\` when the source gives no number. Drawn as a stack |
| \`markers\` | no | Ids of the markers this node carries |
| \`tags\` | no | List of words a theme can style. By default \`critical\` is highlighted, \`external\` gets a dashed border and \`planned\` is drawn faded |

### edges: the connections

| Field | Required | Value |
|---|---|---|
| \`from\` | yes | Id of the node (or group) that initiates |
| \`to\` | yes | Id of the node (or group) that receives |
| \`label\` | no | What is sent or done. Keep it to a few words |
| \`kind\` | no | ${list(EDGE_KINDS)}. Default \`sync\` |
| \`step\` | no | Position of this edge in a numbered flow: 1, 2, 3. Drawn as a numbered badge |
| \`bidirectional\` | no | \`true\` for an arrow at both ends. Default \`false\` |
| \`tags\` | no | List of words a theme can style |

Kinds: \`sync\` for a request that waits for a response, \`async\` for messages, events,
scheduled triggers and replication, \`data\` for reads and writes to a data store.

## Views

Use views only when one system needs more than one diagram, for example a logical diagram for
a proposal and a deployment diagram for the team. Give every node both an \`icon\` (the product)
and a \`role\` (what it is), then describe each diagram under \`views\`:

| Field | Required | Value |
|---|---|---|
| \`id\` | yes | Unique id of the view |
| \`title\` | no | Title of this diagram. Default: the spec's title |
| \`description\` | no | Default: the spec's description |
| \`direction\` | no | Default: the spec's direction |
| \`icons\` | no | ${list(VIEW_ICONS)}. \`role\` draws every node with the icon of its role instead of its product. Default \`product\` |
| \`sublabels\` | no | \`false\` leaves the sublabels out. Default \`true\` |
| \`hide\` | no | Ids of nodes, groups or markers to leave out. A hidden node is stepped over: what called it is joined to what it called. A hidden group is dissolved: what was inside stays. A hidden marker loses its dots and its legend entry |

A logical view is typically \`icons: role\`, \`sublabels: false\`, and hides the network groups
and any marker that is about the deployment, such as an availability zone.
${operation.views}

## Icons

${operation.findIcons}
Use a name exactly as printed; the short aliases it prints, such as \`aws:sqs\`, are valid too.
An unknown icon is a warning and the node is drawn without one.${operation.ownIcons}

${packs}

## Example

${FENCE}yaml
${GUIDE_EXAMPLE}${FENCE}

## Common mistakes

| Mistake | Fix |
|---|---|
| \`name: Order API\` | Use \`label\` |
| \`source\` / \`target\` on an edge | Use \`from\` / \`to\` |
| \`parent\` on a node | Use \`group\`. \`parent\` is for groups |
| \`id: OrderDB\` or \`id: order_db\` | \`id: order-db\` |
| An edge between a group and a node inside it | Point it to another node in the group |
| \`label: 1. check cache\` | \`step: 1\` and \`label: check cache\` |
| \`label: Order DB (Aurora PostgreSQL, 3 replicas)\` | \`label: Order DB\`, \`sublabel: Aurora PostgreSQL\`, \`count: 3\` |
| A second edge for the reply to a request | Remove it. One edge per interaction |
| An "AWS" or "Cloud" group the source never mentions | Remove the group |
| \`x\`, \`y\`, \`width\`, \`color\`, \`style\` | Remove. Use \`size\`, \`tags\` and a theme |
| A node for something the source never mentions | Remove it, or ask |

## Changing how it looks

The spec stays the same; the look comes from a theme, which is a CSS file.

${operation.look}

Sizes (fonts, icons, padding, spacing) are variables in the \`.specitect\` block of the theme.
The diagram is laid out again for the new sizes, so nothing overlaps.
`;
}
