// Kubernetes icons as a Specitect icon pack. See README.md and LICENSE.
import { readFileSync, readdirSync } from 'node:fs';

const dir = new URL('./svg/', import.meta.url);
const icons = {};
for (const file of readdirSync(dir).sort()) {
  if (file.endsWith('.svg')) icons[file.slice(0, -4)] = readFileSync(new URL(file, dir), 'utf8');
}

export default {
  prefix: 'k8s',
  title: 'Kubernetes Icons',
  license: {
    spdx: 'Apache-2.0 OR CC-BY-4.0',
    url: 'https://github.com/kubernetes/community/tree/master/icons',
    attribution: 'Kubernetes Icons Set by the Kubernetes Authors, from kubernetes/community.',
  },
  format: 'svg',
  icons,
  aliases: JSON.parse(readFileSync(new URL('./aliases.json', import.meta.url), 'utf8')),
};
