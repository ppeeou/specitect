# Roadmap

## Done (2026-12-27)

- [x] M0. Project setup: pnpm workspace, TypeScript, tests, MIT license
- [x] M1. Spec to SVG: schema, validation and messages, text width estimate, ELK layout, SVG rendering, CLI `validate` and `render`
- [x] M2. Assets and themes: AWS and Kubernetes icon packs with aliases, own icon folders, CSS themes with size variables, default, dark and example company themes
- [x] M3. LLM guide: CLI `guide`, `schema`, `icons`, `theme`, `--json` output, and an evaluation with real LLMs ([EVAL.md](EVAL.md))
- [x] Examples: nine specs, four of them written by an LLM from a planning document

Verified: every example renders without overlap or overflow in four themes (tests). The default, dark and company themes were also checked by eye. The same input gives the same SVG.

## Next

### M4. Getting ready to publish
- [ ] Run the repair test again with the revised error messages (see EVAL.md, "Not verified")
- [ ] Evaluate with models from other vendors and with briefs not written by the guide's author
- [ ] Layout quality of large diagrams (30 nodes and more). Diagrams with six nested groups are already about 2300 px wide for 10 nodes
- [ ] A label can cover a neighbouring edge when edges run close together ("look up tables" in `data-pipeline`)
- [ ] A node outside a group that both calls into the group and is called from it gets a line around the whole diagram (`serverless-thumbnails`, CloudFront to web app)
- [ ] Confirm the core runs in a browser (bundle `index.ts`)
- [ ] CSS collisions when diagrams with different themes are inlined in one page
- [ ] Test on Windows and Linux. Set up CI
- [ ] Check the name and trademarks again, then publish to GitHub and npm with the project owner's approval

### Later
- PNG output. Two of six evaluation agents converted the SVG to PNG on their own to look at it, and `--flatten` does not help with macOS `sips`
- MCP server exposing `guide`, `validate`, `render` and `icons` as tools
- An own, freely modifiable icon set for abstract layers. Design notes in [ASSETS.md](ASSETS.md)
- Several views from one spec, designed together with linking abstract and concrete layers
- Edges in both directions, edges to a group
- A way to mark planned or undecided elements (asked for by three evaluation agents)
- Automatic `-dark` icon variants in dark themes
- GCP and Azure icon packs
- Web editor
