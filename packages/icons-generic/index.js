// Vendor-neutral concept icons as a Specitect icon pack. See README.md.
import { readFileSync } from 'node:fs';
import icons from './icons.js';

const wrap = (inner) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;

export default {
  prefix: 'generic',
  title: 'Generic concept icons',
  license: { spdx: 'MIT', attribution: 'Drawn for Specitect.' },
  format: 'svg',
  // Drawn into the diagram instead of embedded as an image, so they take the color of the theme.
  themable: true,
  icons: Object.fromEntries(Object.entries(icons).map(([name, inner]) => [name, wrap(inner)])),
  aliases: JSON.parse(readFileSync(new URL('./aliases.json', import.meta.url), 'utf8')),
};
