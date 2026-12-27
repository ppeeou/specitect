#!/usr/bin/env node
// Serves the Specitect tools over standard input and output, which is how MCP clients start a local server.
import { readFileSync } from 'node:fs';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createServer } from './tools.ts';

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string };

// File paths in tool calls are relative to the project. A client may start the server in another
// folder, so the project folder is taken from the environment when the client provides it.
const cwd = process.env.SPECITECT_ROOT ?? process.env.CLAUDE_PROJECT_DIR ?? process.cwd();

try {
  const server = await createServer({ version, cwd });
  await server.connect(new StdioServerTransport());
} catch (error) {
  // Standard output carries the protocol, so problems go to standard error.
  process.stderr.write(`specitect-mcp: ${(error as Error).stack ?? String(error)}\n`);
  process.exitCode = 1;
}
