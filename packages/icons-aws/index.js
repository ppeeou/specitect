// AWS Architecture Icons as a Specitect icon pack.
// The icon data in vendor/ is unmodified. See README.md and LICENSE.
import { readFileSync } from 'node:fs';

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));

export default {
  prefix: 'aws',
  title: 'AWS Architecture Icons',
  license: {
    spdx: 'CC-BY-ND-2.0',
    url: 'https://github.com/awslabs/aws-icons-for-plantuml/blob/v23.1/LICENSE',
    attribution: 'AWS Architecture Icons by Amazon Web Services, from awslabs/aws-icons-for-plantuml v23.1.',
  },
  format: 'iconify',
  data: read('./vendor/aws-icons-mermaid.json'),
  aliases: read('./aliases.json'),
};
