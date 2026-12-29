# Specitect

**Spec + Architect.** Write the spec. Get the architecture.

A library and CLI that draws system architecture diagrams (SVG) from a spec with a fixed grammar (YAML).

![Three-tier web service](examples/out/web-3tier.svg)

The above diagram was generated from [examples/web-3tier.specitect.yaml](examples/web-3tier.specitect.yaml).

```yaml
specitect: 1
title: Order Service
groups:
  - id: vpc
    label: VPC
    kind: network
nodes:
  - id: api
    label: Order API
    icon: aws:ecs
    group: vpc
  - id: db
    label: Order DB
    icon: aws:rds
    group: vpc
    tags: [critical]
edges:
  - from: api
    to: db
    label: Save Order
    kind: data
```

## Features

- **Agent-friendly:** Reading just `specitect guide` allows LLMs to write specs. Validation errors come with location, cause, and fix suggestions, and can also be retrieved in `--json` format.
- **Freely modifiable:** Themes are a single CSS file. All elements can be customized by specifying classes, kinds, tags, or IDs.
- **Flexible sizing:** Font size, icons, margins, and spacing can be changed via CSS variables, which will recalculate the layout accordingly.
- **Well-known assets, and our own:** Provides 871 AWS icons, 40 Kubernetes icons and 28 vendor-neutral concept icons that follow the theme color and can be changed freely. Iconify format packs and company-specific SVG folders are also supported.
- **Consistent results:** The same spec and theme always produce the same SVG.
- **More than boxes and arrows:** Sublabels, instance counts, numbered steps, two-way edges, edges to a group, and markers for a boundary that cuts across the groups. See [examples/feature-tour.specitect.yaml](examples/feature-tour.specitect.yaml).
- **Several diagrams from one spec:** Views draw the same system as a logical diagram (roles, no network) and as a deployment diagram (products, VPC and subnets). See [examples/order-views.specitect.yaml](examples/order-views.specitect.yaml).
- **Any language:** Text in a spec can be in any language. See [examples/localized-korean.specitect.yaml](examples/localized-korean.specitect.yaml).

## Getting Started

Node 20 or later.

```sh
npm install --save-dev specitect @specitect/icons-aws @specitect/icons-k8s @specitect/icons-generic
npm install --save-dev @resvg/resvg-js   # only for PNG output
npx specitect guide                      # how to write specs
npx specitect render app.specitect.yaml  # app.svg
```

The icon packs are optional: install the ones you need.

To run it from this repository instead, Node 22.18 or later and pnpm are required:

```sh
pnpm install
pnpm specitect guide                                   # How to write specs (for LLMs)
pnpm specitect validate examples/web-3tier.specitect.yaml
pnpm specitect render examples/web-3tier.specitect.yaml -o out.svg
pnpm specitect render examples/web-3tier.specitect.yaml -o out.svg --theme dark --set sp-font-size=16px
pnpm specitect render examples/multi-region-dr.specitect.yaml -o out.svg --compact       # groups run across the flow: narrower
pnpm specitect render examples/saas-platform.specitect.yaml -o out.svg --max-width 1200   # picks the first arrangement that fits
pnpm specitect render examples/web-3tier.specitect.yaml -o out.png                        # PNG, needs @resvg/resvg-js
pnpm specitect icons queue                             # Find icon names
pnpm specitect theme > company.css                     # Start a theme
```

When using it as a library:

```ts
import { parse, render } from 'specitect';
import { loadInstalledPacks } from 'specitect/node';

const icons = await loadInstalledPacks();
const { spec, diagnostics } = parse(source, { icons });
if (spec) {
  const { svg } = await render(spec, { icons, theme: ['dark'], vars: { '--sp-font-size': '16px' } });
}
```

## Try it in a browser

`pnpm build`, then open `packages/web/dist/index.html`: an editor that redraws as you type, lists problems with their fixes, and downloads SVG or PNG. See [packages/web](packages/web/README.md).

## Use from an agent

- **With a shell:** give the agent the output of `specitect guide`. It writes the spec, runs `validate` until it is clean, then `render`.
- **Without a shell:** the MCP server in [packages/mcp](packages/mcp/README.md) offers the same steps as tools, and `render` returns a picture the agent can look at.

## Documentation

- [Spec Format](docs/SPEC_FORMAT.md)
- [Themes and Sizing](docs/THEMING.md)
- [Icons and Licenses](docs/ASSETS.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Evaluation with LLMs](docs/EVAL.md)
- [Examples](examples/)
- If you're planning to continue development, see [AGENTS.md](AGENTS.md)

## License

The code is under the [MIT](LICENSE) license. The artwork in the icon packages keeps its own licenses.
AWS icons are under CC-BY-ND 2.0 and cannot be modified; Kubernetes icons are under Apache-2.0 or CC-BY-4.0.
Specitect is an unofficial project not affiliated with AWS or Kubernetes.
