# @specitect/web

A browser editor for [Specitect](../../README.md): type a spec on the left, see the diagram and its problems on the right.

```sh
pnpm install && pnpm build
open packages/web/dist/index.html      # or serve packages/web/dist with any static server
```

`dist/` is three files that need nothing else: the page, a stylesheet and one script that holds the core, the three icon packs and the examples. Nothing is fetched at run time, so the page works opened straight from the file system. The script is about 5 MB, most of it the layout engine and the AWS icons.

What it does:

- Redraws as you type. Problems are listed with line, cause and fix; clicking one selects the line.
- Examples, the views of the spec, light and dark theme, your own theme CSS, compact layout, a maximum width, fit to pane.
- Downloads the SVG, or a PNG drawn by the browser at twice the size, so it has the browser's fonts and emoji.
- "Copy link" puts the spec and theme CSS into the address, so a diagram can be shared without a server. The settings are in the address too: `index.html#example=order-views&view=logical&theme=dark`.
- Keeps what you are editing in the browser's local storage.

It is a plain `<textarea>`, without syntax highlighting or completion. The package is private: it is built, not published.

`build.mjs` gathers the icon packs and the examples at build time and bundles `src/app.ts` with esbuild. `node --test` builds it and checks that the result is self-contained. To check it in a real browser without opening a window:

```sh
chrome --headless=new --virtual-time-budget=9000 --dump-dom "file://$PWD/packages/web/dist/index.html#example=order-views&view=logical"
```
