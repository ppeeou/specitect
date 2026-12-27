# Assets

A spec refers to an icon as `pack:name`, for example `aws:rds` or `k8s:pod`. Short aliases are kept in the pack.

The packs are in `packages/icons-aws` and `packages/icons-k8s`. Each package README records the version, commit and hash of its source.

## Sources in use (terms read on 2026-12-27)

| Pack | Source | License |
|---|---|---|
| `aws` | [awslabs/aws-icons-for-plantuml](https://github.com/awslabs/aws-icons-for-plantuml) v23.1, `dist/aws-icons-mermaid.json` (871 SVGs) | Icons CC-BY-ND 2.0, code MIT |
| `k8s` | [kubernetes/community/icons](https://github.com/kubernetes/community/tree/master/icons) | Apache-2.0 or CC-BY-4.0, at your choice |
| `generic` | Drawn for this project, `packages/icons-generic/icons.js` (28 icons) | MIT |

## Terms for distributing the AWS icons

CC-BY-ND 2.0 allows redistribution with attribution and without modification. It does not forbid commercial use.

- Ship them in a separate package, `@specitect/icons-aws`, with the license `CC-BY-ND-2.0`. Do not relicense them under the code license.
- Include the full license text, the source and the version.
- Do not modify the originals: no recoloring, no shape edits, no cropping, no SVGO. Only scale them, keeping the aspect ratio.
- Apply theme CSS only outside the icon (node background, border, text). Embedding with `<image>` keeps outside CSS from reaching inside and avoids id collisions.
- Do not suggest endorsement by or affiliation with AWS. The README says the project is unofficial. Do not use the AWS name in a product name.

### Sources to avoid

- **Redistributing the archive downloaded from aws.amazon.com:** that page allows use for making diagrams only, and the [AWS IP License](https://aws.amazon.com/legal/aws-ip-license-terms) forbids distributing or modifying AWS Content that has no separate license.
- **npm `aws-icons`:** a third party labels it MIT and its build optimizes the SVGs. No evidence was found that AWS allows MIT.

### Remaining risk

- A copyright license and trademark rights are separate things. The [AWS trademark guidelines](https://aws.amazon.com/trademark-guidelines) count service logos as AWS Marks.
- That wrapping the original in a data URI is not a modification is our reading. It has not had legal review.

Core does not depend on this package, so `icons-aws` can be withdrawn on its own if a problem comes up. Without icons, nodes are drawn as labeled boxes.

## Kubernetes icons

They may be modified and redistributed. State the license and the source. The Kubernetes logo is a registered trademark of The Linux Foundation; follow its trademark guidelines.

Resources and infrastructure components use the `unlabeled` variants. The six control plane components exist only as `labeled` upstream, so those are used.

## Other icon packs

A pack is either Iconify JSON (`format: 'iconify'`) or SVG documents by name (`format: 'svg'`). The JSON of an `@iconify-json/*` package can be passed to `createPack`. Single-color Iconify icons use `currentColor`, which comes out black when the icon is embedded as an image. Mark such a pack `themable` (see below) to have it follow the theme.

## Company icons

`--icons ./icons=acme` adds a folder with a prefix, so `logo.svg` becomes `acme:logo`. In the library, use `directoryPack` from `specitect/node`.

## Own icon set: `generic`

`packages/icons-generic` holds 28 vendor-neutral concept icons drawn for this project: `generic:database`, `generic:queue`, `generic:service`, `generic:gateway`, `generic:user` and so on. They are for logical diagrams, where the source names a role and not a product, and for products that have no icon.

- **License:** MIT. Unlike the AWS icons they may be changed freely. The artwork is one line per icon in `icons.js`.
- **Theme colors:** they are one color, drawn with `currentColor`, and the pack is marked `themable`. A themable icon is drawn into the diagram as a nested `<svg>` instead of an embedded image, so it takes `--sp-icon-color`. Scripts, styles, links, ids and event attributes are removed first, because the icon becomes part of the document. The AWS and Kubernetes packs stay embedded images.
- **Other one-color packs:** pass `themable: true` to `createPack` for artwork that uses `currentColor` and may be modified, for example an Iconify pack under a permissive license.

Not done: showing one node as `generic:database` in an abstract diagram and as `aws:rds` in a concrete one. That needs several views from one spec; see the roadmap. Today the two are separate specs, as in `examples/logical-order-flow` and `examples/event-driven-order`.

## Icons in dark themes

- A theme can name an icon variant with `--sp-icon-variant`. The dark theme sets `dark`, so `aws:user` is drawn with `aws:user-dark`, which the source provides for its line icons. An icon without that variant is used as it is. This selects another original; it does not modify one.
