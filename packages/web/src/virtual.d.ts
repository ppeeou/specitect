declare module 'virtual:packs' {
  import type { PackDefinition } from 'specitect';
  const packs: PackDefinition[];
  export default packs;
}

declare module 'virtual:examples' {
  const examples: { name: string; source: string }[];
  export default examples;
}
