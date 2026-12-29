// The editor: a spec on the left, the diagram and its problems on the right, redrawn as you type.
import { IconRegistry, createPack, parse, render } from 'specitect';
import type { Diagnostic, RenderResult } from 'specitect';
import examples from 'virtual:examples';
import packs from 'virtual:packs';

const icons = new IconRegistry(packs.map(createPack));

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const source = $<HTMLTextAreaElement>('source');
const css = $<HTMLTextAreaElement>('css');
const example = $<HTMLSelectElement>('example');
const view = $<HTMLSelectElement>('view');
const theme = $<HTMLSelectElement>('theme');
const compact = $<HTMLInputElement>('compact');
const maxWidth = $<HTMLInputElement>('max-width');
const fit = $<HTMLInputElement>('fit');
const canvas = $<HTMLDivElement>('canvas');
const status = $<HTMLDivElement>('status');
const summary = $<HTMLDivElement>('summary');
const problems = $<HTMLOListElement>('problems');

for (const { name } of examples) example.append(new Option(name, name));

let last: RenderResult | undefined;
let run = 0;
let drawing: AbortController | undefined;

/** Put the caret on a line of the spec, for a problem that was clicked. */
function goTo(line: number, column: number) {
  const lines = source.value.split('\n');
  const start = lines.slice(0, line - 1).reduce((sum, l) => sum + l.length + 1, 0) + Math.max(0, column - 1);
  source.focus();
  source.setSelectionRange(start, start + Math.max(1, (lines[line - 1]?.length ?? 0) - Math.max(0, column - 1)));
}

function showProblems(diagnostics: Diagnostic[]) {
  problems.replaceChildren(
    ...diagnostics.map((d) => {
      const item = document.createElement('li');
      item.className = d.severity;
      const button = document.createElement('button');
      button.type = 'button';
      const where = document.createElement('span');
      where.className = 'where';
      where.textContent = `${d.line === undefined ? '' : `line ${d.line}  `}${d.path ?? ''}`;
      const kind = document.createElement('span');
      kind.className = 'kind';
      kind.textContent = ` ${d.severity} `;
      const hint = document.createElement('span');
      hint.className = 'hint';
      hint.textContent = d.hint ?? '';
      button.append(where, kind, document.createTextNode(d.message), hint);
      if (d.line !== undefined) button.addEventListener('click', () => goTo(d.line!, d.column ?? 1));
      item.append(button);
      return item;
    }),
  );
  const errors = diagnostics.filter((d) => d.severity === 'error').length;
  const warnings = diagnostics.filter((d) => d.severity === 'warning').length;
  const notes = diagnostics.length - errors - warnings;
  summary.className = errors ? 'bad' : '';
  summary.textContent = diagnostics.length === 0 ? 'No problems.' : `${errors} error${errors === 1 ? '' : 's'}, ${warnings} warning${warnings === 1 ? '' : 's'}${notes ? `, ${notes} note${notes === 1 ? '' : 's'}` : ''}.`;
}

/** The views of the spec in the View menu, keeping the choice when it still exists. */
function showViews(ids: string[]) {
  const chosen = view.value;
  view.replaceChildren(new Option('Whole spec', ''), ...ids.map((id) => new Option(id, id)));
  view.value = ids.includes(chosen) ? chosen : '';
  view.disabled = ids.length === 0;
}

async function update() {
  const mine = ++run;
  // Fitting a large diagram to a width takes seconds, so work for an older text is stopped.
  drawing?.abort();
  drawing = new AbortController();
  saveState();
  const parsed = parse(source.value, { icons });
  showViews(parsed.spec?.views.map((v) => v.id) ?? []);
  if (!parsed.spec) {
    showProblems(parsed.diagnostics);
    status.textContent = source.value.trim() ? 'Fix the errors to see the diagram.' : 'Type a spec, or choose an example.';
    canvas.classList.toggle('stale', last !== undefined);
    return;
  }
  const limit = Number(maxWidth.value);
  if (limit > 0) status.textContent = 'Drawing...';
  try {
    const result = await render(parsed.spec, {
      icons,
      signal: drawing.signal,
      theme: [theme.value, css.value].filter((layer) => layer.trim() !== ''),
      ...(compact.checked ? { compact: true } : {}),
      ...(limit > 0 ? { maxWidth: limit } : {}),
      ...(view.value ? { view: view.value } : {}),
    });
    if (mine !== run) return; // A newer edit is already being drawn.
    last = result;
    canvas.innerHTML = result.svg;
    canvas.classList.remove('stale');
    document.body.classList.toggle('dark-preview', theme.value === 'dark');
    showProblems([...parsed.diagnostics, ...result.diagnostics]);
    const arrangement = [result.direction, result.compact ? 'compact' : '', result.spacing !== 1 ? `spacing ${Math.round(result.spacing * 100)}%` : '', result.folded ? 'rows folded' : ''].filter(Boolean).join(', ');
    status.textContent = `${result.width} x ${result.height} px, ${result.layout.nodes.length} nodes, ${result.layout.groups.length} groups, ${result.layout.edges.length} edges (${arrangement})`;
  } catch (error) {
    if (mine !== run) return;
    status.textContent = `Could not draw: ${(error as Error).message}`;
  }
}

let timer: ReturnType<typeof setTimeout> | undefined;
const soon = () => {
  clearTimeout(timer);
  timer = setTimeout(update, 200);
};

// What is being edited survives a reload; the settings also go in the address, so a view of an example can be linked.
function saveState() {
  try {
    localStorage.setItem('specitect-editor', JSON.stringify({ source: source.value, css: css.value }));
  } catch {
    // Storage may be unavailable; the editor works without it.
  }
  const params = new URLSearchParams();
  if (example.value) params.set('example', example.value);
  if (view.value) params.set('view', view.value);
  if (theme.value !== 'default') params.set('theme', theme.value);
  if (compact.checked) params.set('compact', '1');
  if (maxWidth.value) params.set('max-width', maxWidth.value);
  history.replaceState(null, '', params.size ? `#${params}` : location.pathname + location.search);
}

function loadState() {
  const params = new URLSearchParams(location.hash.slice(1));
  theme.value = params.get('theme') === 'dark' ? 'dark' : 'default';
  compact.checked = params.get('compact') === '1';
  maxWidth.value = params.get('max-width') ?? '';
  const shared = params.get('spec');
  if (shared) {
    try {
      source.value = decode(shared);
      css.value = params.get('css') ? decode(params.get('css')!) : '';
      return;
    } catch {
      // A damaged link: fall through to what was being edited.
    }
  }
  const named = examples.find((e) => e.name === params.get('example'));
  if (named) {
    example.value = named.name;
    source.value = named.source;
    // The view menu is filled when the spec is parsed, so the choice is applied after that.
    const wanted = params.get('view');
    if (wanted) queueMicrotask(() => { showViews(parse(source.value).spec?.views.map((v) => v.id) ?? []); view.value = wanted; void update(); });
    return;
  }
  try {
    const saved = JSON.parse(localStorage.getItem('specitect-editor') ?? 'null') as { source?: string; css?: string } | null;
    if (saved?.source) {
      source.value = saved.source;
      css.value = saved.css ?? '';
      return;
    }
  } catch {
    // Ignore what cannot be read and start from the first example.
  }
  const first = examples.find((e) => e.name === 'web-3tier') ?? examples[0];
  if (first) {
    example.value = first.name;
    source.value = first.source;
  }
}

// A spec in a link: UTF-8, base64, with the two characters that are awkward in a URL replaced.
const encode = (text: string) => btoa(String.fromCharCode(...new TextEncoder().encode(text))).replace(/\+/g, '-').replace(/\//g, '_');
const decode = (text: string) => new TextDecoder().decode(Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));

$('copy-link').addEventListener('click', async () => {
  const params = new URLSearchParams(location.hash.slice(1));
  params.delete('example');
  params.set('spec', encode(source.value));
  if (css.value.trim()) params.set('css', encode(css.value));
  const link = `${location.origin === 'null' ? '' : location.origin}${location.pathname}#${params}`;
  const button = $<HTMLButtonElement>('copy-link');
  try {
    await navigator.clipboard.writeText(link);
    button.textContent = 'Copied';
  } catch {
    // No clipboard access (an unfocused or insecure page): show the link so it can be copied by hand.
    prompt('Copy this link', link);
  }
  setTimeout(() => (button.textContent = 'Copy link'), 1500);
});

function download(name: string, data: Blob) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(data);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

const fileName = () => (example.value || 'diagram') + (view.value ? `.${view.value}` : '');

$('download-svg').addEventListener('click', () => {
  if (last) download(`${fileName()}.svg`, new Blob([last.svg], { type: 'image/svg+xml' }));
});

// The browser draws the SVG onto a canvas at twice its size, so the PNG has the browser's own fonts and emoji.
$('download-png').addEventListener('click', () => {
  if (!last) return;
  const { svg, width, height } = last;
  const image = new Image();
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  image.onload = () => {
    const surface = document.createElement('canvas');
    surface.width = width * 2;
    surface.height = height * 2;
    surface.getContext('2d')!.drawImage(image, 0, 0, surface.width, surface.height);
    URL.revokeObjectURL(url);
    surface.toBlob((blob) => blob && download(`${fileName()}.png`, blob), 'image/png');
  };
  image.src = url;
});

example.addEventListener('change', () => {
  const chosen = examples.find((e) => e.name === example.value);
  if (!chosen) return;
  source.value = chosen.source;
  view.value = '';
  void update();
});
source.addEventListener('input', () => {
  example.value = examples.some((e) => e.name === example.value && e.source === source.value) ? example.value : '';
  soon();
});
source.addEventListener('keydown', (event) => {
  // Tab indents instead of leaving the editor; Escape first lets the keyboard move on.
  if (event.key !== 'Tab' || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return;
  event.preventDefault();
  source.setRangeText('  ', source.selectionStart, source.selectionEnd, 'end');
  soon();
});
css.addEventListener('input', soon);
for (const control of [view, theme, compact, maxWidth]) control.addEventListener('change', () => void update());
const applyFit = () => canvas.classList.toggle('fit', fit.checked);
fit.addEventListener('change', applyFit);
applyFit();

loadState();
void update();
