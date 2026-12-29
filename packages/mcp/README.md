# @specitect/mcp

An [MCP](https://modelcontextprotocol.io) server for [Specitect](https://github.com/ppeeou/specitect#readme). It gives an agent the tools to write an architecture diagram without a shell: read the guide, check a spec, draw it and look at the result.

## Tools

| Tool | What it does |
|---|---|
| `guide` | Returns the complete guide to the spec format. The server's instructions tell the agent to call it first |
| `validate` | Checks a spec (`spec` text or `file` path) and reports every problem with its location, cause and fix |
| `render` | Draws a valid spec. Writes `output` (`.svg` or `.png`) when given, and returns a PNG of the result so the agent can look at it. Options: `save_spec`, `view`, `theme`, `vars`, `compact`, `max_width`, `fold`, `preview` |
| `icons` | Lists the icon packs, or finds icon names by words |
| `theme` | Returns the CSS of a built-in theme to start a theme from |

`render` writes only files ending in `.svg` or `.png`, and with `save_spec` the spec itself, to a file ending in `.specitect.yaml`. Existing files are replaced. The picture it returns is scaled so its longest side is at most 1600 px; `preview: false` leaves it out.

File paths are relative to the project folder (see Setup). The server uses the icon packs installed in that project first, then the three that come with this package (`aws`, `k8s`, `generic`).

## Setup

Register the server with your MCP client. Most clients take this shape, for example in a project's `.mcp.json`:

```json
{
  "mcpServers": {
    "specitect": {
      "command": "npx",
      "args": ["-y", "@specitect/mcp"]
    }
  }
}
```

From a checkout of the repository, run `pnpm install && pnpm build` and use `"command": "node"` with `"args": ["/path/to/specitect/packages/mcp/dist/server.js"]`.

The repository has such a file, [.mcp.json](https://github.com/ppeeou/specitect/blob/main/.mcp.json), so that the server can be tried here after `pnpm build`. It uses `${CLAUDE_PROJECT_DIR:-.}` instead of an absolute path.

Icon folders can be added with the environment variable `SPECITECT_ICONS`, as `<dir>=<prefix>` entries separated by commas, for a company's own icons or a vendor set that may not be redistributed (Azure, Google Cloud).

File paths in tool calls are relative to the project folder: `SPECITECT_ROOT` if set, else `CLAUDE_PROJECT_DIR`, which Claude Code sets for the servers it starts, else the folder the server was started in.

The picture needs the optional package `@resvg/resvg-js`, which is installed with this package when the platform has a build for it. Without it `render` still works and says that no picture is available.

## Development

`src/tools.ts` builds the server, `src/server.ts` connects it to standard input and output. The tests join a client and the server in memory, and one test starts the server as a process. The package uses the built core, so run `pnpm --filter specitect build` before its tests; `pnpm test` at the root does that.
