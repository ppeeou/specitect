# Roadmap

## Done (2026-12-27)

- [x] M0. Project setup: pnpm workspace, TypeScript, tests, MIT license
- [x] M1. Spec to SVG: schema, validation and messages, text width estimate, ELK layout, SVG rendering, CLI `validate` and `render`
- [x] M2. Assets and themes: AWS and Kubernetes icon packs with aliases, own icon folders, CSS themes with size variables, default, dark and example company themes
- [x] M3. LLM guide: CLI `guide`, `schema`, `icons`, `theme`, `--json` output, and three rounds of evaluation with real LLMs ([EVAL.md](EVAL.md))
- [x] Examples: twelve specs, four of them written by an LLM from a planning document, one with 20 nodes, one that shows every optional feature, one logical view
- [x] From the independent review: `planned` tag, distinct strokes for groups and async edges, theme warnings, object input, narrower defaults, edge label wrapping and placement, first node pinned in cycles, `--max-width`, `--compact`
- [x] Several views from one spec: nodes carry a `role`, and each view chooses role or product icons and what to hide, so one spec gives a logical and a deployment diagram
- [x] Azure and Google Cloud icons: not bundled, because their terms do not clearly allow redistribution. The official downloads work as folders (`--icons <dir>=azure`, or `SPECITECT_ICONS`), with nested folders read and Azure's file numbering dropped. See [ASSETS.md](ASSETS.md)
- [x] Browser editor (`packages/web`): redraws as you type, lists problems, switches views and themes, downloads SVG and PNG, shares a spec in a link
- [x] MCP server (`packages/mcp`): `guide`, `validate`, `render`, `icons`, `theme` as tools, with a picture returned from `render`
- [x] An own icon set: the `generic` pack, 28 concept icons under MIT that follow the theme color
- [x] Edges that return (webhooks, a queue feeding back into a VPC) are laid out like forward edges instead of around the diagram; unconnected nodes sit below it
- [x] `--max-width` tightens spacing after trying the arrangements, and names what makes a diagram wide when nothing fits
- [x] PNG output, icon variants for dark themes, styles tied to the theme so diagrams can share a page, a browser bundle check, file patterns expanded by the CLI

Verified: every example renders in four themes without overlap or overflow, with every label clear of nodes, other labels and other edges' lines (tests). Several were also checked by eye. The same input gives the same SVG.

## Next

### Layout quality
- [x] Compact layout (`--compact`): the inside of every group runs across the flow, and `--max-width` tries it
- [x] `--max-width` folds rows that are too wide into two, inside groups too (2026-12-29). Two test specs of 20 and 32 nodes with nested groups, 1238 and 1218 px at best before, now fit 1000 px
- [x] Compact is wider, not narrower, for diagrams with few groups and many edges between them. `--max-width` skips it then, and `--compact` on its own warns (`compact-wider`)

Open, each tried and not solved. What was tried is in ARCHITECTURE.md, "What did not work":
- [ ] In compact layouts an edge leaves a group on the side that faces the outer flow, which adds a detour inside the group
- [ ] Large diagrams (30 nodes and more) are tall: 32 nodes are 1188 x 2520 at best. Folding rows makes a diagram narrower, not flatter. It needs a long chain of layers wrapped into columns, or a limit on the height
- [ ] In a group barely wider than its title, a line that enters from above passes behind the title. In wider groups the title moves out of the way (2026-12-28). Solving the rest needs wider groups, so a layout change

### Expressiveness
- [x] Text that is visible in an image (`sublabel`), replica counts (`count`), a numbered flow (`step`), edges in both directions (`bidirectional`), edges that end at a group
- [x] Overlapping boundaries: `markers` put a second boundary (an availability zone across subnets, the owning team) on nodes as colored dots with a legend. Groups stay a tree

### M4. Getting ready to publish

Each of these needs the project owner: an approval, or access this work did not have.

- [x] Evaluate with models from other vendors and with briefs not written by the guide's author: six runs, [EVAL.md](EVAL.md) round 8 (2026-12-28). A small sample
- [x] Try the MCP server in a real client: Claude Code, twelve runs with only the MCP tools. What it showed and what changed is in [EVAL.md](EVAL.md), round 7 (2026-12-28)
- [x] Try the MCP server in a client of another vendor: GitHub Copilot CLI, same round
- [x] Run the CI workflow (`.github/workflows/ci.yml`). First run on 2026-12-27: Linux and Windows passed on Node 22 and 24, macOS on Node 22
- [x] Get a green CI run (2026-12-28, all five jobs). In the first three runs five of six macOS jobs were cancelled because GitHub had no arm64 runner free. macOS now runs once, on an Intel runner with Node 24, and does not decide the result. CI no longer covers arm64 macOS; the same steps passed on an arm64 Mac with Node 24
- [x] Prepare the npm packages: metadata, readmes, version 0.1.0, and `pnpm check:packages`, which installs and uses them outside the repository and runs in CI (2026-12-28)
- [x] Publish 0.1.0 to npm (2026-12-29). The GitHub repository is public since 2026-12-27
- [ ] Search the trademark registries for the name. Not recorded as done; see "Name check" in [DECISIONS.md](DECISIONS.md)
