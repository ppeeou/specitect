# Changelog

All packages share one version. Until 1.0 a minor version may change the spec format, theme variables or class names; such changes are listed here.

## 0.2.1 (2026-12-29)

The spec format, theme variables and class names are unchanged. Diagrams that are not compact are drawn as before.

- Compact layouts (`--compact`, or chosen by `--max-width`): lines that cross a group border take the short way, from any side of a node, instead of following the flow inside the group first. Elements stay where they are; lines and their labels move.

## 0.2.0 (2026-12-29)

The spec format, theme variables and class names are unchanged. Update all installed packages together: `npm install specitect@latest @specitect/icons-aws@latest` and so on.

- `--max-width` folds the widest rows into two when no arrangement fits, inside groups too. Diagrams that already fit are drawn as before. `--no-fold` (`fold: false`) turns it off. `render()` returns `folded`, and so does `render --json`.
- A diagnostic can have the severity `info`: a note, which `--strict` ignores. `rows-folded` is the first. It gives the size with and without folding. `too-wide` names the width that folding could reach.
- Fixed: in a `down` diagram a group with a long name could be narrower than the name and much too tall.
- A line no longer passes behind the name of a narrow group: the group is made wider so that the name fits beside the line. Diagrams where this happened change a little.
- `render()` takes a `signal` (`AbortSignal`) that stops the work.

## 0.1.0 (2026-12-29)

First release: `specitect`, `@specitect/mcp`, `@specitect/icons-aws`, `@specitect/icons-k8s`, `@specitect/icons-generic`.
