import { DIRECTIONS, EDGE_KINDS, GROUP_KINDS, NODE_SIZES } from './schema.ts';

const FENCE = '```';
const list = (values: readonly string[]) => values.map((v) => `\`${v}\``).join(', ');

export interface GuideOptions {
  /** Loaded icon packs, listed at the end so the reader knows which prefixes work. */
  packs?: { prefix: string; title?: string; count: number }[];
}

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
  - id: order-db
    label: Order DB
    icon: aws:rds
    group: private-subnet
    description: PostgreSQL, primary store for orders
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
    label: HTTPS
  - from: order-api
    to: order-db
    label: read/write
    kind: data
  - from: order-api
    to: order-events
    label: order created
    kind: async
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

  return `# Writing a Specitect spec

Specitect turns a spec file into a system architecture diagram (SVG).
You describe what the system consists of. Specitect decides positions, sizes and colors.

## Workflow

1. Write the spec as YAML in a file named \`<name>.specitect.yaml\`.
2. Run \`specitect validate <file>\`. Fix every error it reports and run it again.
3. Run \`specitect render <file>\` to produce the SVG.

Add \`--json\` to any command for machine-readable output.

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
- Edges connect nodes, not groups. Point an edge to a node inside the group.
- Direct an edge from the side that initiates the call to the side that receives it.
- Order matters: elements appear in the diagram roughly in the order they are listed.
  List nodes in the order a request travels, starting with whoever starts it.

## Modeling

- **Left out on purpose:** leave out what the source excludes or calls out of scope, and
  anything that is not architecture (schedules, people, costs). Say what you left out when you
  report back.
- **Planned or undecided:** a component the source describes as planned, optional or still to
  be decided is shown with the tag \`planned\` and the open point in its label, such as
  \`Answer cache (Redis, undecided)\`. It is drawn faded. Connect it only if the source says what
  it connects to; a planned node without edges is fine. If the source both mentions it for later and excludes it now, leave it out.
- **When you cannot ask:** leave the unclear part out, and report the question and every
  assumption you made.
- **Groups:** add a group only for a boundary the source names (a VPC, a subnet, a cluster, a
  region, a team). Do not wrap everything in a provider box such as "AWS" unless the source does.
- **Outside every group:** users, third-party systems and global services (DNS, CDN) take no
  \`group\`. Tag third-party systems with \`external\`.
- **Queues, topics and event buses:** edges follow the message: producer to queue, queue to
  consumer, both \`async\`, even though the consumer is the one that polls.
- **Responses:** draw one edge per interaction, in the direction of the request. Do not add a
  second edge for the reply. A later call in the other direction (a webhook, a callback, an
  answer posted back) is its own interaction and gets its own edge.
- **Direction:** \`right\` suits a short request flow. \`down\` is much narrower: use it for
  pipelines, for more than about ten nodes, and whenever the diagram goes into a document.
- **Conditions and order:** put them in edge labels, such as \`on failover\` or \`1. check cache\`.
- **What must be visible:** a \`description\` is only a tooltip, so it is missing from images and
  print. Put what matters in the label: \`Order DB (Aurora)\`.
- **No icon exists:** many products (most SaaS and third-party APIs) have no icon. Leave \`icon\`
  out; a labeled box is the expected result.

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
| \`icon\` | no | \`pack:name\`, for example \`aws:lambda\`. Without it the node is a labeled box |
| \`group\` | no | Id of the group the node is inside |
| \`description\` | no | What the component does. Shown as a tooltip |
| \`size\` | no | ${list(NODE_SIZES)}. Default \`md\`. Use \`lg\` for the main components, \`sm\` for minor ones |
| \`tags\` | no | List of words a theme can style. By default \`critical\` is highlighted, \`external\` gets a dashed border and \`planned\` is drawn faded |

### edges: the connections

| Field | Required | Value |
|---|---|---|
| \`from\` | yes | Id of the node that initiates |
| \`to\` | yes | Id of the node that receives |
| \`label\` | no | What is sent or done. Keep it to a few words |
| \`kind\` | no | ${list(EDGE_KINDS)}. Default \`sync\` |
| \`tags\` | no | List of words a theme can style |

Kinds: \`sync\` for a request that waits for a response, \`async\` for messages, events,
scheduled triggers and replication, \`data\` for reads and writes to a data store.

## Icons

Find icon names with \`specitect icons <words>\`, for example \`specitect icons queue\`.
Use a name exactly as printed; the short aliases it prints, such as \`aws:sqs\`, are valid too.
An unknown icon is a warning and the node is drawn without one.
A folder of your own SVG files can be added with \`--icons <dir>=<prefix>\`; \`logo.svg\` becomes \`<prefix>:logo\`.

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
| An edge to a group id | Point it to a node inside the group |
| A second edge for the reply to a request | Remove it. One edge per interaction |
| An "AWS" or "Cloud" group the source never mentions | Remove the group |
| \`x\`, \`y\`, \`width\`, \`color\`, \`style\` | Remove. Use \`size\`, \`tags\` and a theme |
| A node for something the source never mentions | Remove it, or ask |

## Changing how it looks

The spec stays the same; the look comes from a theme, which is a CSS file.

- \`specitect render <file> --theme dark\` uses a built-in theme.
- \`specitect render <file> --theme company.css\` uses your own.
- \`specitect render <file> --set sp-font-size=16px\` changes one variable.
- \`specitect render <file> --max-width 1200\` draws a wide diagram top-down when that fits better.
- \`specitect theme\` prints the base theme with every variable, as a starting point.

Sizes (fonts, icons, padding, spacing) are variables in the \`.specitect\` block of the theme.
The diagram is laid out again for the new sizes, so nothing overlaps.
`;
}
