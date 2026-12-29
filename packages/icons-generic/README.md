# @specitect/icons-generic

Vendor-neutral concept icons for [Specitect](https://github.com/ppeeou/specitect#readme): `generic:database`, `generic:queue`, `generic:service` and so on. Use them for logical diagrams, where the source names a role and not a product.

They are drawn for this project and MIT licensed, so they can be changed freely, unlike the AWS icons.

- One color, drawn with `currentColor`. Specitect draws them into the diagram, so they follow the theme (`--sp-icon-color`).
- 24 x 24, strokes only, 1.6 wide, round caps and joins. Keep new icons to shapes that still read at 20 px.
- The artwork is in `icons.js`, one line per icon. Short names are in `aliases.json`.
- `node --test` checks that every alias points to an icon and that no icon carries a color, a script or a link.
