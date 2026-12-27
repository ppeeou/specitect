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
| `render.ts` | Layout to SVG string |
| `icons.ts` | Icon packs (Iconify JSON, SVG), search, aliases |
| `guide.ts` | Writing guide for LLMs |
| `node.ts` | Everything that needs the file system: icon folders, installed packs, theme files |
| `cli.ts` | Command line |
| `index.ts` | Public API usable in browsers. Does not use file system |

## API

```ts
parse(source: string, options?: { icons?: IconRegistry }): { spec?: Spec; diagnostics: Diagnostic[] }
render(spec: Spec, options?: RenderOptions): Promise<{ svg, width, height, layout, diagnostics }>
buildTheme(input?: { layers?: string[]; vars?: Record<string, string> }): Theme
```

The `layout` returned by `render` has the coordinates of every element, so tests, and agents that cannot look at the picture, can check the placement.

## CLI

```
specitect guide | schema | theme [name]
specitect validate <file...> [--json] [--strict]
specitect render <file...> [-o file | --out-dir dir] [--theme name|file]... [--set var=value]...
                           [--scale n] [--fluid] [--flatten] [--json] [--strict]
specitect icons [query] [--json] [--limit n]
Common: --icons <dir>=<prefix>, --no-default-icons, use "-" for standard input instead of a file
Exit codes: 0 normal, 1 spec issues, 2 invalid usage
```

## Size and Layout

Layout requires all element sizes to be known before drawing. Therefore, it is divided as follows:

- Size variables in the `.specitect` block of themes are read by `theme.ts` and made into `Tokens`.
- `layout.ts` calculates node sizes with tokens and lays out with ELK.
- `render.ts` writes positions, sizes, and font sizes as SVG attributes. CSS handles only colors and lines.

A `font-size` set in a CSS rule is invisible to layout, so text overflows. A `theme-font-size` warning is reported for it.

## Notes

- **Character widths are estimates.** Calculated using average width per character type without DOM (`measure.ts`). Hangul and CJK characters count as 1em. Unusual fonts can be corrected with `--sp-text-width-factor`.
- **ELK spacing options are not inherited.** Every group repeats them.
- **Edge labels are moved onto the line.** ELK reserves room for a label beside its edge; the label is then moved onto the nearest straight segment (`snapToLine`).
- **Spec order drives the result.** `considerModelOrder` follows the order of the spec. When edges form a cycle, `GREEDY_MODEL_ORDER` cycle breaking keeps the nodes listed first in front and turns back the edge that returns. Plain `MODEL_ORDER` was tried and rejected: it turns back every edge that points to an earlier node, cycle or not. Tests cover both cases.
- **Group-level cycles cannot be drawn well.** A node outside a group that both calls into the group and is called from it gets a line around the whole diagram. The guide steers authors away from the usual cause, a provider-wide group such as "AWS".
- **Security:** All text in specs is escaped. Icons are inserted as `<image>` so scripts inside cannot execute. Theme CSS is wrapped in CDATA.
- **One page, multiple diagrams with different themes:** Since all rules start with `.specitect`, inline insertion affects each other. Using `<img>` avoids this issue. This is not yet resolved.
