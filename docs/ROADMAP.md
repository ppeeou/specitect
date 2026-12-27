# Roadmap

## Done (2026-12-27)

- [x] M0. Project setup: pnpm workspace, TypeScript, tests, MIT license
- [x] M1. Spec to SVG: schema, validation and messages, text width estimate, ELK layout, SVG rendering, CLI `validate` and `render`
- [x] M2. Assets and themes: AWS and Kubernetes icon packs with aliases, own icon folders, CSS themes with size variables, default, dark and example company themes
- [x] M3. LLM guide: CLI `guide`, `schema`, `icons`, `theme`, `--json` output, and three rounds of evaluation with real LLMs ([EVAL.md](EVAL.md))
- [x] Examples: eleven specs, four of them written by an LLM from a planning document, one with 20 nodes, one that shows every optional feature
- [x] From the independent review: `planned` tag, distinct strokes for groups and async edges, theme warnings, object input, narrower defaults, edge label wrapping and placement, first node pinned in cycles, `--max-width`, `--compact`

Verified: every example renders in four themes without overlap or overflow, with every label clear of nodes, other labels and other edges' lines (tests). Several were also checked by eye. The same input gives the same SVG.

## Next

### Layout quality
- [x] Compact layout (`--compact`): the inside of every group runs across the flow, and `--max-width` tries it
- [ ] In compact layouts an edge leaves a group on the side that faces the outer flow, which adds a detour inside the group. Letting ELK choose the side gave straight inner edges and bent outer ones; neither is clean
- [ ] Compact is wider, not narrower, for diagrams with few groups and many edges between them. `--max-width` skips it then, but `--compact` on its own does not warn
- [ ] Large diagrams (30 nodes and more) are still tall or wide: 32 nodes are 1367 x 2944 compact

### Expressiveness
- [x] Text that is visible in an image (`sublabel`), replica counts (`count`), a numbered flow (`step`), edges in both directions (`bidirectional`), edges that end at a group
- [ ] Overlapping boundaries: a node in an availability zone and a subnet, or in a team and a subnet. Groups are a tree, and the layout relies on that, so this needs a different model for the second boundary (for example a colored band or a tag drawn as a marker) rather than a second group

### M4. Getting ready to publish
- [ ] Evaluate with models from other vendors and with briefs not written by the guide's author
- [ ] A node outside a group that both calls into the group and is called from it gets a line around the diagram when it is not the first node (`serverless-thumbnails`, CloudFront to web app)
- [ ] Back edges form large dashed rectangles that can still be read as a boundary (`saas-platform`, Kafka to report worker)
- [ ] Confirm the core runs in a browser (bundle `index.ts`)
- [ ] CSS collisions when diagrams with different themes are inlined in one page
- [ ] Test on Windows and Linux. Set up CI
- [ ] Check the name and trademarks again, then publish to GitHub and npm with the project owner's approval

### Later
- PNG output. Two of six evaluation agents converted the SVG to PNG on their own to look at it, and `--flatten` does not help with macOS `sips`
- MCP server exposing `guide`, `validate`, `render` and `icons` as tools
- An own, freely modifiable icon set for abstract layers. Design notes in [ASSETS.md](ASSETS.md)
- Several views from one spec, designed together with linking abstract and concrete layers
- Automatic `-dark` icon variants in dark themes
- GCP and Azure icon packs
- Web editor
