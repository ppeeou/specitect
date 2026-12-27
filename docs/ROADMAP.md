# Roadmap

## Done (2026-12-27)

- [x] M0. Project setup: pnpm workspace, TypeScript, tests, MIT license
- [x] M1. Spec to SVG: schema, validation and messages, text width estimate, ELK layout, SVG rendering, CLI `validate` and `render`
- [x] M2. Assets and themes: AWS and Kubernetes icon packs with aliases, own icon folders, CSS themes with size variables, default, dark and example company themes
- [x] M3. LLM guide: CLI `guide`, `schema`, `icons`, `theme`, `--json` output, and three rounds of evaluation with real LLMs ([EVAL.md](EVAL.md))
- [x] Examples: twelve specs, four of them written by an LLM from a planning document, one with 20 nodes, one that shows every optional feature, one logical view
- [x] From the independent review: `planned` tag, distinct strokes for groups and async edges, theme warnings, object input, narrower defaults, edge label wrapping and placement, first node pinned in cycles, `--max-width`, `--compact`
- [x] Several views from one spec: nodes carry a `role`, and each view chooses role or product icons and what to hide, so one spec gives a logical and a deployment diagram
- [x] MCP server (`packages/mcp`): `guide`, `validate`, `render`, `icons`, `theme` as tools, with a picture returned from `render`
- [x] An own icon set: the `generic` pack, 28 concept icons under MIT that follow the theme color
- [x] Edges that return (webhooks, a queue feeding back into a VPC) are laid out like forward edges instead of around the diagram; unconnected nodes sit below it
- [x] `--max-width` tightens spacing after trying the arrangements, and names what makes a diagram wide when nothing fits
- [x] PNG output, icon variants for dark themes, styles tied to the theme so diagrams can share a page, a browser bundle check, file patterns expanded by the CLI

Verified: every example renders in four themes without overlap or overflow, with every label clear of nodes, other labels and other edges' lines (tests). Several were also checked by eye. The same input gives the same SVG.

## Next

### Layout quality
- [x] Compact layout (`--compact`): the inside of every group runs across the flow, and `--max-width` tries it
- [ ] In compact layouts an edge leaves a group on the side that faces the outer flow, which adds a detour inside the group. Letting ELK choose the side gave straight inner edges and bent outer ones; neither is clean
- [x] Compact is wider, not narrower, for diagrams with few groups and many edges between them. `--max-width` skips it then, and `--compact` on its own warns (`compact-wider`)
- [ ] About 20 nodes with many edges between groups still do not fit 1000 px: an agent-written spec reaches 1235 px at best, because its VPC is 1187 px wide on its own. Laying out the inside of a group in several rows would be the next step
- [ ] Large diagrams (30 nodes and more) are tall: 32 nodes are 1188 x 2520 at best

### Expressiveness
- [x] Text that is visible in an image (`sublabel`), replica counts (`count`), a numbered flow (`step`), edges in both directions (`bidirectional`), edges that end at a group
- [ ] Overlapping boundaries: a node in an availability zone and a subnet, or in a team and a subnet. Groups are a tree, and the layout relies on that, so this needs a different model for the second boundary (for example a colored band or a tag drawn as a marker) rather than a second group

### M4. Getting ready to publish
- [ ] Evaluate with models from other vendors and with briefs not written by the guide's author
- [ ] Try the MCP server in real clients. It is tested with the SDK's own client, in memory and as a process, but no agent has used it yet, so whether the tool descriptions lead an agent well is unknown
- [ ] Run the CI workflow. It is written (`.github/workflows/ci.yml`: Linux, macOS and Windows, Node 22 and 24) but has never run, because the repository has no remote. Windows and Linux are untested until it does
- [ ] Check the name and trademarks again, then publish to GitHub and npm with the project owner's approval

### Later
- GCP and Azure icon packs
- Web editor
