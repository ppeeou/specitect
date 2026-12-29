# Themes and Sizing

A theme is a single CSS file. It's layered over the base theme, so you only need to specify what you want to change.

```sh
specitect theme > company.css          # Start with the full default theme
specitect render a.specitect.yaml --theme company.css
specitect render a.specitect.yaml --theme dark --theme company.css   # Layer multiple themes. Later ones take precedence
specitect render a.specitect.yaml --set sp-font-size=16px            # Change only one variable
```

Examples: [examples/themes/acme.css](../examples/themes/acme.css), output: [examples/out/web-3tier.acme.svg](../examples/out/web-3tier.acme.svg).

The variable names, class names and attribute names below are public API: user CSS depends on them.

## Size Variables

Write them inside the `.specitect { ... }` block. Values are in px or unitless numbers. Changing these variables **recalculates the layout**, so elements won't overlap or overflow.

| Variable | Default | Description |
|---|---|---|
| `--sp-font-size` | 14px | Node label |
| `--sp-title-font-size` | 20px | Title |
| `--sp-group-font-size` | 13px | Group label |
| `--sp-edge-font-size` | 12px | Edge label, step number and count badge |
| `--sp-sublabel-font-size` | 12px | Node sublabel |
| `--sp-edge-label-max-width` | 112px | Edge labels wider than this wrap |
| `--sp-line-height` | 1.35 | Line height multiplier |
| `--sp-text-width-factor` | 1 | Character width correction. Use greater than 1 for wide fonts |
| `--sp-icon-size` | 48px | Node icon |
| `--sp-group-icon-size` | 20px | Group icon |
| `--sp-icon-variant` | none | A suffix tried on every icon name first. The dark theme sets `dark`, so `aws:user` is drawn with `aws:user-dark` when the pack has it |
| `--sp-node-layout` | stack | `stack` puts label below icon, `row` puts label beside icon |
| `--sp-node-padding` | 12px | Inner padding of node |
| `--sp-node-min-width` | 104px | Minimum node width |
| `--sp-node-max-width` | 176px | Labels exceeding this width will wrap |
| `--sp-node-radius` | 10px | Node corner radius |
| `--sp-group-padding` | 20px | Inner padding of group |
| `--sp-group-radius` | 12px | Group corner radius |
| `--sp-gap` | 28px | Spacing between parallel elements |
| `--sp-layer-gap` | 48px | Spacing in flow direction. An edge with a label takes about twice this |
| `--sp-canvas-padding` | 28px | Outer padding of the canvas |
| `--sp-edge-radius` | 8px | Curvature at edge bends |
| `--sp-arrow-size` | 9px | Arrowhead size |
| `--sp-size-sm` | 0.8 | Scale for `size: sm` in spec |
| `--sp-size-lg` | 1.3 | Scale for `size: lg` in spec |

Notes:

- Size variables are only read from within the `.specitect` block. Writing them in narrow selectors like `.sp-node { --sp-font-size: ... }` won't reflect in layout.
- Do not set `font-size` in a CSS rule. Layout cannot see it, so text overflows, and a `theme-font-size` warning is reported.

## Overall Sizing

| Method | Effect |
|---|---|
| `--scale 2` | Double pixel size only. The canvas remains the same |
| `--fluid` | Remove fixed size to fit container width |
| `--compact` | The top level keeps the direction of the diagram and the inside of every group runs across it. Narrower and taller; two regions stand side by side with each one running top-down |
| `--max-width 1200` | If the diagram is wider than this, other arrangements are tried and the first that fits is used: compact, the other direction, the other direction compact, then all of these again with the spacing (`--sp-gap`, `--sp-layer-gap`, `--sp-group-padding`, `--sp-canvas-padding`) at 75% and at 55%. Text, icons and node padding keep their size. If that is not enough, the widest rows are folded into two at the tighter spacing, which makes the diagram taller and takes a few seconds for 20 nodes and more. A `rows-folded` note gives the size with and without folding. If nothing fits, the narrowest unfolded diagram is used and a `too-wide` warning names the row of elements that makes it wide and the width that folding could reach |
| `--no-fold` | With `--max-width`: rows are never folded, so the diagram stays flatter, is drawn faster and may stay too wide. In the library `fold: false` |
| `size: sm \| md \| lg` in spec | Relative size of individual nodes |
| Size variables | Change font, icons, spacing, and recalculate layout |

## Color and Shape Variables

| Variable | Description |
|---|---|
| `--sp-font-family` | Font family |
| `--sp-bg`, `--sp-text`, `--sp-muted` | Background, text, and muted text |
| `--sp-icon-color` | Color of themable icons, such as the `generic` pack |
| `--sp-node-bg`, `--sp-node-border` | Node |
| `--sp-group-bg` | Group background |
| `--sp-group-boundary`, `--sp-group-network`, `--sp-group-zone`, `--sp-group-cluster` | Border and label color per group kind |
| `--sp-edge`, `--sp-edge-data`, `--sp-edge-label-bg` | Edge |
| `--sp-critical` | Highlight color for `critical` tag |
| `--sp-marker-1` to `--sp-marker-8` | Colors of the markers, in the order the spec lists them |

## Element Selection

When variables aren't enough, use standard CSS rules. All rules must start with `.specitect`. In the SVG each rule is tied to its theme (`.specitect[data-theme="..."]`), so diagrams with different themes can be inlined in one page.

| Element | Class | Attributes |
|---|---|---|
| Entire canvas | `svg.specitect` | `data-direction` |
| Background, title | `.sp-bg`, `.sp-title` | |
| Group | `.sp-group` > `.sp-group-box`; and a second `.sp-group`, drawn above the edges, > `.sp-group-label-bg`, `.sp-group-label`, `.sp-icon` | `data-id`, `data-kind`, `data-depth`, `data-tags` |
| Node | `.sp-node` > `.sp-node-box`, `.sp-label`, `.sp-sublabel`, `.sp-icon`; for `count` also `.sp-node-stack`, `.sp-count-bg`, `.sp-count-text` | `data-id`, `data-size`, `data-icon`, `data-group`, `data-count`, `data-tags` |
| Marker | `.sp-marker` (a dot on a node and in the legend), `.sp-legend` > `.sp-legend-label` | `data-marker`, `data-index`; nodes carry `data-markers` |
| Edge | `.sp-edge` > `.sp-edge-line`, `.sp-edge-arrow`, `.sp-edge-label`, `.sp-edge-label-bg`; for `step` also `.sp-step-badge`, `.sp-step` | `data-from`, `data-to`, `data-kind`, `data-bidirectional`, `data-tags` |

```css
/* By tag: nodes with tags: [deprecated] in the spec */
.specitect .sp-node[data-tags~="deprecated"] .sp-node-box { stroke-dasharray: 2 3; }
/* By kind */
.specitect .sp-edge[data-kind="async"] .sp-edge-line { stroke: #9333ea; }
/* Specific element */
.specitect .sp-node[data-id="order-db"] .sp-node-box { fill: #fef3c7; }
```

Tag names are yours to choose: `tags: [new]` in the spec and `.specitect .sp-node[data-tags~="new"] .sp-node-box { stroke: #16a34a; }` in the theme mark what is new. The base theme styles three: `critical` (highlighted border), `external` (dashed border) and `planned` (nodes and groups faded with a dotted border; edges dotted but at full strength, because a thin line fades much faster than a box). Group borders are solid except for zones, so a dashed gray line is always an asynchronous edge.

A variable that does not exist (`unknown-theme-variable`) and a rule that does not start with `.specitect` (`theme-unscoped-rule`) are reported as warnings.

## Limitations

- **Embedded icons cannot be restyled.** The AWS and Kubernetes icons are embedded as images, so CSS can't affect them. The `generic` pack is different: it is drawn into the diagram and follows `--sp-icon-color`. The AWS icon license also forbids modifying them. For different artwork, add your own SVG folder with `--icons ./icons=acme`.
- **PNG:** `specitect render a.specitect.yaml -o a.png` (or `--png`) writes a PNG. It needs the optional package `@resvg/resvg-js`. Fonts come from the system, so weights can differ from a browser. Color emoji are left out, with a `png-emoji` warning, because the converter cannot draw them and one emoji would turn its whole line into empty boxes; text symbols such as ✔ ★ → are kept.
- **Other converters:** use `--flatten`, which writes variable values out, because many converters do not support `var()`. Variables redefined in narrower selectors are not followed, so write the property directly there, as in `stroke: #dc2626`. macOS `sips` ignores attribute selectors such as `[data-kind="async"]` and applies their rules to every element (checked on 2026-12-27), so it cannot be used.
