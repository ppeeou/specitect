# Specitect handoff

A library and CLI that draws system architecture diagrams from a spec with a fixed grammar. Start here.

## Current state (2026-12-28)

- Works: spec parsing and validation, layout (normal and compact), views, markers, SVG and PNG output, CSS themes, AWS, Kubernetes and generic icon packs, CLI, MCP server, browser editor, guide for LLMs
- Checked: 196 tests, type check and build pass. The guide, error messages and MCP server were tried with real LLMs from three vendors ([docs/EVAL.md](docs/EVAL.md))
- Public at https://github.com/ppeeou/specitect. CI runs on pushes to `main` and on pull requests
- Not there yet: npm release (0.1.0 is prepared, see [docs/RELEASING.md](docs/RELEASING.md)). What is left needs the project owner; see the roadmap
- Next: [docs/ROADMAP.md](docs/ROADMAP.md)

## Commands

```sh
pnpm install
pnpm build && pnpm typecheck && pnpm test    # run after every change. The MCP package uses the built core
pnpm --filter specitect check:browser        # the core must bundle for a browser
pnpm specitect <command>                      # runs the CLI from source, no build needed
pnpm check:packages                           # packs, installs and uses the npm packages (after a build)
pnpm examples                                 # regenerates examples/out
```

Node 22.18 or later. Node runs the `.ts` sources directly, so do not use syntax that needs more than type removal (no `enum`, no parameter properties).

## Layout of the repository

```
packages/specitect/src   core and CLI (schema -> parse -> layout -> render; theme, icons, guide, cli)
packages/specitect/test  tests
packages/icons-aws       AWS icon pack (CC-BY-ND 2.0, artwork must not be modified)
packages/icons-k8s       Kubernetes icon pack
packages/icons-generic   vendor-neutral concept icons drawn for this project (MIT, change freely)
packages/mcp             MCP server: guide, validate, render, icons, theme as tools
packages/web             browser editor, built into packages/web/dist (private, not published)
examples                 example specs, an example theme, rendered output (out)
eval                     briefs and prompts for testing the guide with an LLM
docs                     documentation
```

## Documents

| Document | Contents |
|---|---|
| [docs/DECISIONS.md](docs/DECISIONS.md) | Confirmed requirements, design decisions, open questions. **Read first** |
| [docs/SPEC_FORMAT.md](docs/SPEC_FORMAT.md) | The spec format and validation rules |
| [docs/THEMING.md](docs/THEMING.md) | Theme variables, classes, sizing. The public API that user CSS depends on |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Pipeline and modules |
| [docs/ASSETS.md](docs/ASSETS.md) | Icon sources and license terms |
| [docs/PRIOR_ART.md](docs/PRIOR_ART.md) | What was taken from similar tools |
| [docs/EVAL.md](docs/EVAL.md) | LLM evaluation of the guide and error messages |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Remaining work |
| [docs/RELEASING.md](docs/RELEASING.md) | How to publish to npm |

## Rules

1. Keep the "Project requirements" in DECISIONS.md. "Design decisions" may change with a reason; update the document when they do.
2. **Everything in the repository is in English:** code, comments, docs, examples, CLI output. This keeps token use low for agents reading it. The language of a diagram is chosen where the tool is used: text in a spec can be in any language. The only non-English text is `examples/localized-korean.specitect.yaml` and a few CJK strings in tests, which exist to test CJK layout.
3. A spec carries meaning only. No coordinates, pixel sizes, colors or fonts. Size is set with `size` (sm, md, lg) and theme variables.
4. The same spec and theme always give the same output.
5. A validation message has a location, a cause and a fix. An LLM must be able to repair the spec from the message alone.
6. When the format changes, update `schema.ts`, `guide.ts`, SPEC_FORMAT.md and the examples together. `guide.test.ts` fails if the guide and the schema disagree.
7. Theme variables and class names are public API. When they change, update THEMING.md and note the compatibility impact.
8. Add icons only from the sources and under the terms in ASSETS.md. Never modify AWS icons.
9. Commit, push or publish to npm only when the project owner asks. The repository is public, so a push is visible to everyone.

## Checking the picture

Tests check overlap and overflow geometrically. They cannot tell whether a diagram reads well. After changing layout or themes, look at it:

```sh
pnpm specitect render examples/web-3tier.specitect.yaml -o /tmp/a.png
```

Then open the PNG. Fonts differ a little from a browser; for the exact look, open the SVG in a browser. Check a spec with a cycle (`examples/rag-chatbot.specitect.yaml`), one without (`examples/data-pipeline.specitect.yaml`) and a large one (`examples/saas-platform.specitect.yaml`): layout options that fix one have broken another before. Look at a `--compact` render too.
