# What was taken from similar tools

Investigated on 2026-12-27. No widely used tool was found that combines a YAML spec, SVG output, CSS themes and LLM agents as the main users. The closest ones are drawthe.net and awslabs/diagram-as-code.

| Tool | Strengths | Applied to Specitect |
|---|---|---|
| [Mermaid architecture](https://mermaid.js.org/syntax/architecture) | Simple model with groups, services, and connections. 200,000 icons through Iconify packs | Same three elements. Adopted Iconify JSON as icon pack format |
| [D2](https://d2lang.com) | Nested containers, themes, errors with line and column, several layout engines | Nested groups, layered themes, errors with line and column, ELK layout |
| [Structurizr](https://docs.structurizr.com/as-code) | Separation of model and representation. Style by tags. Provides MCP server for validation and lookup | Semantics in spec, appearance in themes. Connect styles via `tags`. An MCP server with validation, rendering and a picture of the result |
| [diagrams (mingrammer)](https://diagrams.mingrammer.com) | Built-in icons for AWS, Azure, GCP, Kubernetes | Icon packs with short aliases (`aws:ecs`) |
| [awslabs/diagram-as-code](https://github.com/awslabs/diagram-as-code) | YAML input. Works without browser, suitable for CI | YAML input. SVG generation with Node only |
| [drawthe.net](https://github.com/mishews/drawthe.net) | YAML to SVG. Reports missing icons and overlapping groups | A warning for a missing icon, with similar names suggested. Overlap is checked by tests |
| [LikeC4](https://likec4.dev) | A toolkit for architecture as code | Not looked at closely. Revisit when designing views |

## Directions from Weaknesses in Other Tools

- Mermaid architecture is still in beta and gives little control over layout. Icon packs must be registered at runtime, so they don't appear on static renderers like GitHub. → Specitect embeds icons into SVGs so the same diagram appears everywhere.
- diagrams requires code execution and is hard to style. → Specifications are data, appearance is CSS.
- Most tools report only one error at a time without suggestions for fixes. → Reports all errors at once with hints for corrections.
- In most tools, changing font size causes text overflow. → Layout reads the size variables and places everything again.

## Not Yet Applied

- Creating multiple views from one model (Structurizr, LikeC4)
- Auto-formatter and redrawing on save (D2)
- PNG, PDF output (D2)
- Bidirectional connections, direct group connections (D2, Mermaid)
