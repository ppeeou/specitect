// Runs one brief through Claude Code with only the Specitect MCP tools, and records every call.
//   node eval/run-mcp.ts <brief.md> <output folder> [model]
// The agent has no shell and no file access, so all it knows comes from the server.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const [briefPath, outArg, model = 'haiku'] = process.argv.slice(2);
if (!briefPath || !outArg) throw new Error('Usage: node eval/run-mcp.ts <brief.md> <output folder> [model]');
const out = resolve(outArg);
mkdirSync(out, { recursive: true });

// The prompt does not say which tools to call, or in what order: whether the server makes that clear is what is tested.
const prompt = `Draw the system architecture described in the planning document below, and save it as SVG in this project.
You cannot ask me questions while you work.

When you are done, report: every error or warning a tool returned, anything in the tools or their documentation that was
unclear, missing or wrong, what you left out and why, your assumptions, and the questions you would have asked.

<document>
${readFileSync(briefPath, 'utf8')}</document>`;

const server = resolve(import.meta.dirname, '../packages/mcp/dist/server.js');
const config = { mcpServers: { specitect: { command: process.execPath, args: [server], env: { SPECITECT_ROOT: out } } } };
const args = ['-p', '--model', model, '--tools', '', '--strict-mcp-config', '--mcp-config', JSON.stringify(config), '--allowedTools', 'mcp__specitect',
  '--setting-sources', '', '--no-session-persistence', '--output-format', 'stream-json', '--verbose'];
const run = spawnSync('claude', args, { cwd: out, input: prompt, encoding: 'utf8', maxBuffer: 1 << 28 });
writeFileSync(join(out, 'events.jsonl'), run.stdout);
if (run.status !== 0) process.stderr.write(run.stderr);

interface Block { type: string; name?: string; input?: Record<string, unknown>; content?: string | { type: string; text?: string }[]; is_error?: boolean }
interface Event { type: string; subtype?: string; tools?: string[]; result?: string; message?: { content: Block[] | string } }

const log: string[] = [];
let specs = 0;
for (const line of run.stdout.split('\n').filter(Boolean)) {
  const event = JSON.parse(line) as Event;
  if (event.type === 'system' && event.subtype === 'init') log.push(`tools: ${event.tools?.join(', ')}`);
  if (event.type === 'result') log.push(`\n--- report ---\n${event.result ?? event.subtype}`);
  for (const block of Array.isArray(event.message?.content) ? event.message.content : []) {
    if (block.type === 'tool_use') {
      const { spec, ...rest } = block.input ?? {};
      if (spec !== undefined) writeFileSync(join(out, `spec-${++specs}.specitect.yaml`), String(spec));
      log.push(`> ${block.name} ${JSON.stringify(rest)}${spec === undefined ? '' : ` spec-${specs}`}`);
    }
    if (block.type === 'tool_result') {
      const parts = typeof block.content === 'string' ? [{ type: 'text', text: block.content }] : (block.content ?? []);
      const shown = parts.map((part) => (part.type === 'text' ? (part.text ?? '') : `[${part.type}]`)).join('\n');
      log.push(`< ${block.is_error ? 'ERROR ' : ''}${shown.length > 1500 ? `${shown.slice(0, 200)}... (${shown.length} characters)` : shown}`);
    }
  }
}
writeFileSync(join(out, 'log.txt'), `${log.join('\n')}\n`);
console.log(log.join('\n'));
