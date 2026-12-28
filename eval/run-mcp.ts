// Runs one brief through an agent with only the Specitect MCP tools, and records every call.
//   node eval/run-mcp.ts <brief.md> <output folder> [model]
// The agent is Claude Code (a model such as "haiku"), or GitHub Copilot CLI with "copilot" or
// "copilot:<model>". Without a model Copilot picks one; the log says which.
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
const start = { command: process.execPath, args: [server], env: { SPECITECT_ROOT: out } };
const [client, copilotModel = 'auto'] = model.split(':');
const tools = ['guide', 'validate', 'render', 'icons', 'theme'];
const run =
  client === 'copilot'
    ? spawnSync(
        'copilot',
        ['-p', prompt, '--model', copilotModel, '--additional-mcp-config', JSON.stringify({ mcpServers: { specitect: { type: 'local', ...start, tools: ['*'] } } }),
          '--disable-builtin-mcps', '--no-custom-instructions', '--no-ask-user', '--no-auto-update', '--available-tools', ...tools.map((tool) => `specitect-${tool}`),
          '--allow-tool', 'specitect', '--max-ai-credits', '30', '--output-format', 'json'],
        { cwd: out, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', maxBuffer: 1 << 28 },
      )
    : spawnSync(
        'claude',
        ['-p', '--model', model, '--tools', '', '--strict-mcp-config', '--mcp-config', JSON.stringify({ mcpServers: { specitect: start } }), '--allowedTools', 'mcp__specitect',
          '--setting-sources', '', '--no-session-persistence', '--output-format', 'stream-json', '--verbose'],
        { cwd: out, input: prompt, encoding: 'utf8', maxBuffer: 1 << 28 },
      );
if (run.error) throw run.error;
writeFileSync(join(out, 'events.jsonl'), run.stdout);
if (run.status !== 0) process.stderr.write(run.stderr);

type Part = { type: string; text?: string };
interface Block { type: string; name?: string; input?: Record<string, unknown>; content?: string | Part[]; is_error?: boolean }
interface CopilotData { chosenModel?: string; toolName?: string; arguments?: Record<string, unknown>; success?: boolean; result?: { contents?: Part[]; content?: string }; error?: { message?: string }; content?: string; toolRequests?: unknown[] }
interface Event { type: string; subtype?: string; tools?: string[]; model?: string; result?: string; message?: { content: Block[] | string }; data?: CopilotData }

const log: string[] = [];
let specs = 0;
const logCall = (name = '', input: Record<string, unknown> = {}) => {
  const { spec, ...rest } = input;
  if (spec !== undefined) writeFileSync(join(out, `spec-${++specs}.specitect.yaml`), String(spec));
  log.push(`> ${name.replace(/^(mcp__specitect__|specitect-)/, '')} ${JSON.stringify(rest)}${spec === undefined ? '' : ` spec-${specs}`}`);
};
const logAnswer = (content: string | Part[] = [], failed = false) => {
  const parts = typeof content === 'string' ? [{ type: 'text', text: content }] : content;
  const shown = parts.map((part) => (part.type === 'text' ? (part.text ?? '') : `[${part.type}]`)).join('\n');
  log.push(`< ${failed ? 'ERROR ' : ''}${shown.length > 1500 ? `${shown.slice(0, 200)}... (${shown.length} characters)` : shown}`);
};
const logReport = (report = '') => log.push(`\n--- report ---\n${report}`);

for (const line of run.stdout.split('\n').filter(Boolean)) {
  const event = JSON.parse(line) as Event;
  if (event.type === 'system' && event.subtype === 'init') log.push(`model: ${event.model}`, `tools: ${event.tools?.join(', ')}`);
  if (event.type === 'result' && client !== 'copilot') logReport(event.result ?? event.subtype);
  for (const block of Array.isArray(event.message?.content) ? event.message.content : []) {
    if (block.type === 'tool_use') logCall(block.name, block.input);
    if (block.type === 'tool_result') logAnswer(block.content, block.is_error);
  }
  const { data } = event;
  if (event.type === 'session.auto_mode_resolved') log.push(`model: ${data?.chosenModel}`);
  if (event.type === 'tool.execution_start') logCall(data?.toolName, data?.arguments);
  if (event.type === 'tool.execution_complete') logAnswer(data?.result?.contents ?? data?.result?.content ?? data?.error?.message, data?.success === false);
  if (event.type === 'assistant.message' && !data?.toolRequests?.length && data?.content) logReport(data.content);
}
writeFileSync(join(out, 'log.txt'), `${log.join('\n')}\n`);
console.log(log.join('\n'));
