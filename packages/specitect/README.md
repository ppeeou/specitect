# Specitect

Write the spec. Get the architecture. A library and CLI that draws system architecture diagrams (SVG or PNG) from a spec with a fixed grammar (YAML). You describe what the system consists of; Specitect decides positions, sizes and colors.

![Three-tier web service](https://raw.githubusercontent.com/ppeeou/specitect/main/examples/out/web-3tier.svg)

## Install

```sh
npm install --save-dev specitect @specitect/icons-aws @specitect/icons-k8s @specitect/icons-generic
npm install --save-dev @resvg/resvg-js   # only for PNG output
```

The icon packs are separate packages because their artwork has its own licenses. Install the ones you need. Without a pack its icons are left out and nodes are labeled boxes. Node 20 or later.

## Use

```yaml
# order.specitect.yaml
specitect: 1
title: Order service
nodes:
  - id: api
    label: Order API
    icon: aws:ecs
  - id: db
    label: Order DB
    icon: aws:rds
edges:
  - from: api
    to: db
    label: save order
    kind: data
```

```sh
npx specitect validate order.specitect.yaml
npx specitect render order.specitect.yaml                 # order.svg
npx specitect render order.specitect.yaml -o order.png --theme dark
npx specitect icons queue                                 # find icon names
npx specitect guide                                       # the whole format, written for LLMs and people
```

As a library:

```ts
import { parse, render } from 'specitect';
import { loadInstalledPacks } from 'specitect/node';

const icons = await loadInstalledPacks();
const { spec, diagnostics } = parse(source, { icons });
if (spec) {
  const { svg } = await render(spec, { icons, theme: ['dark'] });
}
```

`specitect` itself uses no Node-only module and can be bundled for a browser. `specitect/node` holds what needs files.

## Use from an agent

Give an agent with a shell the output of `specitect guide`. For an agent without one there is an MCP server, [@specitect/mcp](https://github.com/ppeeou/specitect/tree/main/packages/mcp#readme).

## Documentation

- [Spec format](https://github.com/ppeeou/specitect/blob/main/docs/SPEC_FORMAT.md)
- [Themes and sizing](https://github.com/ppeeou/specitect/blob/main/docs/THEMING.md)
- [Icons and licenses](https://github.com/ppeeou/specitect/blob/main/docs/ASSETS.md)
- [Examples](https://github.com/ppeeou/specitect/tree/main/examples)

## License

MIT. The icon packages keep the licenses of their artwork. Specitect is an unofficial project, not affiliated with AWS or Kubernetes.
