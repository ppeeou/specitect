# Changelog

All packages share one version. Until 1.0 a minor version may change the spec format, theme variables or class names; such changes are listed here.

## Unreleased

- `--max-width` folds the widest rows into two when no arrangement fits, inside groups too. Diagrams that already fit are drawn as before. `--no-fold` (`fold: false`) turns it off and gives the result of 0.1.0. `render()` returns `folded`, and so does `render --json`.
- A diagnostic can have the severity `info`: a note, which `--strict` ignores. `rows-folded` is the first. It gives the size with and without folding. `too-wide` names the width that folding could reach.
- `render()` takes a `signal` (`AbortSignal`) that stops the work.

## 0.1.0 (2026-12-29)

First release: `specitect`, `@specitect/mcp`, `@specitect/icons-aws`, `@specitect/icons-k8s`, `@specitect/icons-generic`.
