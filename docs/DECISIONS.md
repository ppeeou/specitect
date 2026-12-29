# Decision record

## Project requirements (confirmed)

- Build a library that draws system architecture from a spec.
- The tool teaches how to write the spec in a way that suits LLMs.
- The diagram can be styled with CSS, so each company using it can make it its own.
- AWS and other infrastructure assets come from existing, well-known sets.
- Ship several examples.
- The name is `specitect`.
- **Input is a format with a fixed grammar only.** Free-form planning documents are not accepted directly. (2026-12-27)
- **Build and validate the library and CLI first.** A web editor comes later. (2026-12-27)
- **Open source, MIT license for the code.** (2026-12-27)
- **AWS and Kubernetes assets first.** GCP and Azure after that. (2026-12-27)
- **Learn from similar tools.** Summary in [PRIOR_ART.md](PRIOR_ART.md). (2026-12-27)
- **Freely modifiable, flexible in size, agent-friendly.** (2026-12-27)
- **AWS icons cannot be modified, and that limit is accepted.** "Freely modifiable" applies to everything outside the icon. (2026-12-27)
- **An own, freely modifiable icon set**, for connecting to abstract layers. Built as the `generic` pack: 28 concept icons, MIT, colored by the theme. (2026-12-27)
- **Everything inside the library is in English** (code, docs, examples), to use fewer tokens. The language is chosen where the library is used. (2026-12-27)
- **CLI messages and the guide are English only.** No translations are needed. (2026-12-27)

How "freely modifiable, flexible in size, agent-friendly" was implemented:

| Requirement | Implementation |
|---|---|
| Freely modifiable | A theme is one CSS file. Every element has stable classes and `data-id`, `data-kind`, `data-tags`, so anything can be targeted. `specitect theme` prints the base theme to start from. |
| Flexible in size | Fonts, icons, padding and spacing are CSS variables, and changing them lays the diagram out again. Per node there is `size` (sm, md, lg); for the whole picture `--set`, `--scale` and `--fluid`. Long labels wrap. |
| Agent-friendly | `guide`, `schema`, `--json`, standard input, stable error codes with fix hints, all problems reported at once, fixed exit codes, deterministic output. |

How "the language is chosen where the library is used" is read: text in a spec (titles, labels, descriptions) can be in any language, and the guide tells the author to follow the language of the source material. CLI messages and the guide exist in English only, which is confirmed to be enough.

## Design decisions (implemented; may change with a reason)

| Item | Decision | Reason |
|---|---|---|
| Language | TypeScript, ESM | The core is shared by browser and CLI |
| Spec format | YAML; JSON also accepted | Easy for people to read, reliable for LLMs to write |
| Schema | zod; the JSON Schema is generated from it | One source for types, validation and the schema given to LLMs |
| Output | SVG | Takes CSS, scales, embeds in documents |
| Layout | elkjs | Handles nested groups |
| Theme | One CSS file; sizes are CSS variables too | One thing for the user to deal with. Layout reads the size variables in the `.specitect` block |
| Sizes in the output | Sizes are SVG attributes, colors are CSS | Layout and picture cannot drift apart |
| Icon formats | Iconify JSON and folders of SVG files | Reuses Iconify packs and company icons as they are |
| Icon embedding | `<image>` with a data URI; packs marked `themable` are drawn into the diagram | Leaves licensed artwork untouched and isolated; lets our own icons follow the theme |
| Cycles | `GREEDY_MODEL_ORDER` cycle breaking | Nodes listed first stay in front; flows without a cycle are left alone. See ARCHITECTURE.md |
| Width | Tight default spacing, labeled edges share the layer gap, a compact layout where groups run across the flow, and `--max-width`, which picks the first arrangement that fits | Nested groups make a left-to-right diagram wide, and ELK alone can neither fold it nor turn the groups. See ARCHITECTURE.md |
| Visible detail | `sublabel`, `count` and `step` are fields, not label text | Labels had grown long because `description` is invisible in an image, and numbers written in labels cannot be styled or checked |
| Abstract and concrete | One spec with `role` on nodes and a list of `views`; a view chooses role or product icons and what to hide | Two separate specs drift apart. A hidden node is stepped over rather than cut out, because the things worth hiding in a logical view (load balancers, NAT) sit in the middle of the flow |
| A second boundary | `markers`: a colored dot on the node and a legend | Groups are a tree and the layout relies on it, so an availability zone across subnets cannot be a second box |
| Planned items | A `planned` tag, drawn faded | Leaving undecided items out hid the fact that a decision is pending |
| Agent access | A CLI and an MCP server with the same steps and the same text output | Agents with a shell use the CLI; agents without one use the tools. The guide is one text; only the parts that say how to operate differ, because agents without a shell were told to run commands |
| Packages | pnpm workspace, five packages | Core and icons have different licenses |
| Tests | `node --test` running the `.ts` sources | No extra tooling |

Optional: `@resvg/resvg-js` 2.6.2 (MPL-2.0), only for PNG output and only when installed. The MCP package also depends on `@modelcontextprotocol/sdk` 1.32.3 (MIT). Development only: `esbuild` (MIT), for the browser bundle check.

Dependencies: `elkjs` 0.12.2 (EPL-2.0 OR GPL-3.0-or-later), `yaml` 2.9.1 (ISC), `zod` 4.6.7 (MIT). elkjs is used unmodified as a dependency, which we take to be compatible with MIT code. This has not had legal review.

## Name check (2026-12-27)

- npm, PyPI, GitHub account: all unused. No other GitHub repository with this name.
- `specitect.com`, `specitect.dev`: no registration found. `.io`: not determined.
- Trademark registries: **not checked**. A web search on 2026-12-28 found no product, company or trademark called "Specitect". It is not a search of the registries (USPTO, EUIPO, KIPRIS, WIPO), which someone has to do by hand. One similar name in software turned up: SpeciTec SA (Geneva), private banking software, which claims "SpeciTec" as a trademark.
- The name has not been reserved on npm or PyPI. The five npm names were still free on 2026-12-29. Check again right before publishing.
- The JSON Schema `$id` in `schema.ts` is under the GitHub repository. It is a name, not a page. It used `specitect.dev` before, a domain the project does not own (changed 2026-12-28).

## Open

- When to publish to npm. Needs the project owner's approval.
- ~~The copyright holder named in LICENSE.~~ Decided 2026-12-29: it stays "Specitect contributors".
- Whether `role` should also drive anything besides icons, for example default styling per role.
