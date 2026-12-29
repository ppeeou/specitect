# Architecture

```
YAML/JSON ─ parse ─▶ Spec ─ computeLayout ─▶ Layout ─ toSvg ─▶ SVG
              │               ▲     ▲                    ▲
          diagnostics     Tokens   icons               CSS
                              └──── Theme ───────────────┘
```

## Packages

| Package | Role | License |
|---|---|---|
| `specitect` | Core API and CLI | MIT |
| `@specitect/icons-aws` | AWS icon pack | Icons CC-BY-ND 2.0, code MIT |
| `@specitect/icons-k8s` | Kubernetes icon pack | Icons Apache-2.0 or CC-BY-4.0, code MIT |
| `@specitect/icons-generic` | Vendor-neutral concept icons, drawn for this project | MIT |
| `@specitect/mcp` | MCP server: the CLI's steps as tools, with a picture returned from `render` | MIT |
| `@specitect/web` | Browser editor built on the core's browser entry. Private, built into `dist/` | MIT |

The core does not depend on icon packs. If no pack is present, it draws boxes with only labels. Packs export data only and do not import the core.

## Modules (`packages/specitect/src`)

| File | Role |
|---|---|
| `schema.ts` | zod schema, types, JSON Schema. The source of truth for the format |
| `parse.ts` | YAML parsing, structural validation, checks for references, cycles, duplicates and icons. Produces diagnostics with a location and a hint. Values under commonly mistaken field names (`source` for `from`) are still checked, so one run reports everything |
| `diagnostics.ts` | Diagnostic types, human-readable output, similar name finding |
| `theme.ts` | Default CSS, theme overriding, reading CSS variables, expanding variable references |
| `measure.ts` | Text width estimate and line wrapping. Lines are evened out and parentheses are kept together |
| `layout.ts` | Node and group size calculation, ELK execution, coordinate collection |
| `route.ts` | Shorter ways for edges in compact layouts, after everything is placed |
| `render.ts` | Layout to SVG string |
| `icons.ts` | Icon packs (Iconify JSON, SVG), search, aliases |
| `views.ts` | `applyView`: the spec as one of its views shows it. Runs before layout, so layout and rendering know nothing of views |
| `guide.ts` | Writing guide for LLMs |
| `node.ts` | Everything that needs the file system or a native package: icon folders, installed packs, theme files, PNG conversion |
| `cli.ts` | Command line |
| `index.ts` | Public API usable in browsers. Does not use file system |

## API

```ts
parse(source: string | object, options?: { icons?: IconRegistry | Iterable<IconPack> }): { spec?: Spec; diagnostics: Diagnostic[] }
render(spec: Spec | object, options?: RenderOptions): Promise<{ svg, width, height, direction, layout, diagnostics }>
buildTheme(input?: { layers?: string[]; vars?: Record<string, string> }): Theme
```

`render` takes the spec that `parse` returned, or a plain object, which it validates first and rejects with the same report. The `layout` returned by `render` has the coordinates of every element, so tests, and agents that cannot look at the picture, can check the placement.

## CLI

```
specitect guide | schema | theme [name]
specitect validate <file...> [--json] [--strict]
specitect render <file...> [-o file | --out-dir dir] [--theme name|file]... [--set var=value]...
                           [--compact] [--max-width px] [--no-fold] [--scale n] [--fluid] [--flatten] [--png] [--json] [--strict]
specitect icons [query] [--json] [--limit n]
Common: --icons <dir>=<prefix>, --no-default-icons, use "-" for standard input instead of a file
Exit codes: 0 normal, 1 spec issues, 2 invalid usage
```

## What did not work

Recorded so that it is not tried again without a new idea. All of it was tested on the examples and on two agent-written specs of about 20 nodes.

| Goal | Tried | Result |
|---|---|---|
| Turn back the right edge of a cycle | ELK `MODEL_ORDER` cycle breaking | Turned back every edge that points to an earlier node, cycle or not |
| | ELK `GREEDY_MODEL_ORDER` | Chose well, but ELK routes an edge it has turned back around the whole diagram. Replaced by breaking cycles before ELK |
| | ELK `feedbackEdges` | Made the returning edge enter on the far side |
| Fold a wide layout into rows | ELK `wrapping.strategy` | No effect with nested groups |
| Fewer nodes in one row | ELK layering `STRETCH_WIDTH` | Does not terminate on a 20-node spec with nested groups |
| | ELK layering `COFFMAN_GRAHAM` with `layerBound` | 9% narrower and 15% taller alone; does not terminate inside the `maxWidth` search |
| | ELK layering `MIN_WIDTH`, `LONGEST_PATH` | 6 to 9% narrower, up to 30% taller. Not worth a second code path |
| Narrower with nested groups | A direction per group under `INCLUDE_CHILDREN` | Ignored by ELK. Done instead by laying groups out separately (compact) |
| | Alternating the direction with each level of nesting | Little width saved, edges tangled |
| Straighter edges in compact layouts | Ports on the node, on the side of the group border the edge crosses | Edges leave on the right side, but ELK still runs them along the inner flow first. One example got narrower, the 20-node example 11% wider. Done instead after ELK, in `route.ts` |
| Unconnected nodes after the rest | ELK `considerModelOrder.components` | No effect. They are placed in a row below the diagram instead |

## MCP server (`packages/mcp`)

A thin layer over the public API, built with the official SDK (`@modelcontextprotocol/sdk`) so that the protocol is not ours to keep up with. `tools.ts` registers five tools; their text output is the same as the CLI's, except that the guide and the hints name the tools instead of commands. `render` adds one thing the CLI cannot: it returns the result as a PNG image, scaled to at most 1600 px on its longest side, so an agent can look at the diagram and correct the spec. It writes only what it is asked to: the picture with `output` (`.svg` or `.png`), and the spec with `save_spec` (`.specitect.yaml`), for agents that cannot write files. Models sometimes write these arguments as the last lines of the spec text, so `render` takes them out from there and says so. The server's `instructions` tell the client the order of work: `guide`, `validate`, `render`.

It is a separate package because the SDK brings a web server stack that the core should not depend on, and because `npx -y @specitect/mcp` should work without further installs. It imports the built core (`specitect`, `specitect/node`), so the core is built before this package is type-checked or tested.

## Size and Layout

Layout requires all element sizes to be known before drawing. Therefore, it is divided as follows:

- Size variables in the `.specitect` block of themes are read by `theme.ts` and made into `Tokens`.
- `layout.ts` calculates node sizes with tokens and lays out with ELK.
- `render.ts` writes positions, sizes, and font sizes as SVG attributes. CSS handles only colors and lines.

A `font-size` set in a CSS rule is invisible to layout, so text overflows. A `theme-font-size` warning is reported for it.

## Notes

- **Character widths are estimates.** Calculated using average width per character type without DOM (`measure.ts`). Hangul and CJK characters count as 1em. Unusual fonts can be corrected with `--sp-text-width-factor`.
- **ELK spacing options are not inherited.** Every group repeats them.
- **A labeled edge shares the layer gap.** ELK gives a label a layer of its own with a full gap on both sides, so a 24 px label used to cost 168 px. ELK is told a smaller size, and the label, which is drawn on the line, uses part of the gaps.
- **Edge labels are placed where they hide nothing.** A label goes onto the nearest straight segment of its own edge (`snapToLine`). If it would cover a node, another label or another edge's line there, other spots along the edge are tried (`labelSpots`), then the room ELK reserved beside the line. If nothing is free, `render` lays the diagram out again with 16 px more room for the labels concerned, up to four times (`labelRoom`), and keeps the layout with the fewest overlaps that stays within `maxWidth`. Only what is left then gets a `label-overlap` warning. Shortening a label does not make room, because ELK narrows the gap with it. Long labels wrap at `--sp-edge-label-max-width`.
- **Spec order drives the result.** `considerModelOrder` follows the order of the spec.
- **Cycles are broken before ELK sees them.** ELK lays an edge it has turned back around the outside of the diagram, because the edge still leaves on the output side and arrives on the input side. So `computeLayout` finds the edges that close a cycle itself, hands them to ELK the other way round, and reverses their points afterwards: they are laid out like any forward edge and drawn as written. Cycles are looked for among the children of each container, with the ends of an edge lifted to the child that holds them, so "service in the VPC, queue outside, worker in the VPC" counts as a cycle between the VPC and the queue. Children are visited in spec order, so the edge that returns to something listed earlier is the one turned. ELK's own strategies were tried first: `MODEL_ORDER` turned back every edge that points to an earlier node, cycle or not, and `GREEDY_MODEL_ORDER` chose well but still routed the edge around the diagram.
- **Markers cost no layout.** A second boundary is not a second box, which the tree of groups could not hold, but a dot on the top border of each node and a legend row under the diagram. Node sizes and positions are the same with and without markers.
- **Unconnected nodes go below.** A top-level node that no edge touches, usually a planned item, is not given to ELK, which would draw it first, beside the entry point. Such nodes are placed in a row under the diagram.
- **Width.** With groups in the same direction as the diagram (`INCLUDE_CHILDREN`), groups joined by an edge are placed one after the other along the flow, so a `right` diagram grows wide with nesting: 20 nodes in five groups are about 3000 px. Tight default spacing and the label change above take 10 to 36 percent off.
- **`maxWidth`** tries arrangements in a fixed order and takes the first that fits: the one asked for, compact, the other direction, the other direction compact; then the same four with the spacing tokens at 75% and at 55% (`tighten`). Rearranging comes first because it keeps the look of the theme. When nothing fits, `widthReason` says why: the widest row of elements that sit side by side, followed into a group while one group is the whole row, plus any lines that run outside the boxes.
- **ELK swaps the minimum size of a group** when groups are part of the parent's layout (`INCLUDE_CHILDREN`) and the flow is top-down: the first number limits the height. `computeLayout` passes the two in that order. Without it a group could be narrower than its name.
- **Folding wide rows.** When no arrangement fits `maxWidth`, `foldToFit` splits the widest rows into two, at 75% and then 55% spacing. ELK has no working way to limit the width of a layer when groups are nested (see "What did not work"), but it keeps an order given as an edge. So `computeLayout` takes `later`, pairs of siblings of which the second belongs in a later layer, and gives each to ELK as an edge that is never drawn. A row is what one horizontal line passes through, so no two of its elements are joined by a path and the added order cannot close a cycle. Each round tries several splits of the three widest rows (every other element, halves, one element) and keeps the narrowest result, with a little weight on height so that lines are not sent far around. The number of layouts is limited to 120 per spacing, which keeps the result the same on every machine; a time limit would not. Diagrams that fit without folding are not affected, and a folded diagram that still does not fit is not used: it would be taller for nothing. `render` takes an `AbortSignal`, checked before every layout, so the editor can drop work for text that has changed.
- **Compact layout** (`computeLayout(..., { groups: 'cross' })`, `--compact`). ELK cannot give groups their own direction while it routes edges through group borders, so in this mode each group is laid out on its own and every edge that passes a group border is cut there: one piece inside, one outside, joined at a zero-size port on the border. The port sits on the side that faces the flow outside the group. The pieces are joined back into one line, and the label goes on the piece in the container that both ends share. The top level keeps the direction of the diagram and every group runs across it. Alternating the direction with each level of nesting was tried first: it saved little width and tangled the edges. ELK's own wrapping of a layered layout into rows does nothing with nested groups.
- **Shorter lines in compact layouts** (`route.ts`). A group is laid out without knowing where its edges go outside, so an edge leaves a node along the inner flow and then turns to the border, even when the target is straight to the side. After ELK, every edge that was cut at a border is routed again as a whole: A* over the lines on which a route can turn, from any side of one node to any side of the other. Nodes, groups the edge does not belong to, labels and parallel lines are obstacles; bends, crossings and borders cost length. The new route is taken only when it is clearly better and its label has a free spot. Nothing but edges and their labels moves, so the size stays the same and the pass runs once, after the arrangement is chosen. The room that lines leave empty is not taken back.
- **Group names are drawn above the edges** on a backdrop, in a second `.sp-group` element, because in compact layouts a line that enters a group from above would otherwise run through its name. A name that a line crosses moves right to the first free part of the strip kept clear along the top of its group. When no part is long enough, `crossedNames` says how wide the group would have to be, and `render` lays the diagram out again with that width, in the same rounds that make room for labels and within `maxWidth`. If that does not help, the line passes behind the backdrop.
- **A long edge still goes around a group it does not belong to.** An edge from a node before a group to a node after it cannot pass through the group, so it runs along its border.
- **Security:** All text in specs is escaped. Icons are inserted as `<image>` so scripts inside cannot execute. Icons from a pack marked `themable` are drawn into the document instead, after scripts, styles, links, ids and event attributes are removed (`inlineIcon`). Theme CSS is wrapped in CDATA.
- **Several diagrams in one page.** Every rule in the SVG is rewritten from `.specitect` to `.specitect[data-theme="<id>"]`, where the id is a hash of the theme. Diagrams with different themes can be inlined in one page without styling each other; diagrams with the same theme carry the same rules. Themes are still written with plain `.specitect`.
- **Browser.** `index.ts` uses no Node-only module. `pnpm --filter specitect check:browser` bundles it for a browser and fails if that changes. The bundle was run in Chrome on 2026-12-27: parse, a dark compact render and the inlined SVG all worked. It is about 4 MB before minification, most of it ELK.
- **PNG.** `svgToPng` in `node.ts` converts with the optional package `@resvg/resvg-js`. The converter knows no CSS variables, so the CLI renders with values written out. It picks fonts from the system, so weights can differ from a browser. Color emoji are removed from the text first (`withoutColorEmoji`): the converter cannot draw them, and a single one makes it draw the whole line as empty boxes.
