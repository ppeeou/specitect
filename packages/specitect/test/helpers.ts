import { readFileSync, readdirSync } from 'node:fs';
import { IconRegistry } from '../src/index.ts';
import { loadInstalledPacks } from '../src/node.ts';

export const examplesDir = new URL('../../../examples/', import.meta.url);

export const exampleFiles = readdirSync(examplesDir).filter((f) => f.endsWith('.specitect.yaml')).sort();

export const readExample = (file: string) => readFileSync(new URL(file, examplesDir), 'utf8');

export const icons = new IconRegistry(await loadInstalledPacks());

export const VALID = `specitect: 1
title: Test
groups:
  - id: vpc
    label: VPC
nodes:
  - id: api
    label: API
    group: vpc
  - id: order-db
    label: Order DB
edges:
  - from: api
    to: order-db
`;
