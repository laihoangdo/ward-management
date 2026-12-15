#!/usr/bin/env node
// Splits badiem-houses.geojson into one FeatureCollection per hamlet (+ _outside) and an index.json.
// Usage: node scripts/split-badiem-houses.mjs --boundaries <file.json> [--write]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assignHamlets, buildIndex, hamletsFromBoundaries, quantize, serializeCollection } from './open-buildings/split.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = path.join(root, 'src/main/webapp/content/data');
const sourceFile = path.join(dataDir, 'badiem-houses.geojson');
const outDir = path.join(dataDir, 'houses');

const args = process.argv.slice(2);
const bIdx = args.indexOf('--boundaries');
const boundariesFile = bIdx >= 0 ? args[bIdx + 1] : undefined;
const write = args.includes('--write');
if (!boundariesFile) {
  console.error('Usage: node scripts/split-badiem-houses.mjs --boundaries <file.json> [--write]');
  process.exit(2);
}

const boundaries = JSON.parse(fs.readFileSync(boundariesFile, 'utf8'));
const hamlets = hamletsFromBoundaries(boundaries);
const versions = [...new Set(boundaries.features.map(f => f.properties.boundaryVersion).filter(Boolean))];
if (versions.length > 1) console.warn(`Warning: multiple boundaryVersion values: ${versions.join(', ')}`);
const boundaryVersion = versions[0] ?? 'unknown';

const source = JSON.parse(fs.readFileSync(sourceFile, 'utf8'));
const total = source.features.length;
const groups = assignHamlets(source.features, hamlets);
for (const [code, features] of groups)
  groups.set(
    code,
    features.map(f => ({ ...f, geometry: quantize(f.geometry) })),
  );
const index = buildIndex(groups, hamlets, { boundaryVersion });

const sum = index.hamlets.reduce((n, h) => n + h.count, 0);
console.log('code\tcount\tKB');
for (const h of index.hamlets) console.log(`${h.code}\t${h.count}\t${(h.bytes / 1024).toFixed(1)}`);
console.log(`files=${index.hamlets.length} total=${sum} source=${total} boundaryVersion=${boundaryVersion}`);
if (sum !== total) {
  console.error('Feature count mismatch; aborting.');
  process.exit(1);
}

if (write) {
  fs.mkdirSync(outDir, { recursive: true });
  const keep = new Set(['index.json']);
  const emit = (name, text) => {
    const tmp = path.join(outDir, `${name}.tmp`);
    fs.writeFileSync(tmp, text);
    fs.renameSync(tmp, path.join(outDir, name));
    keep.add(name);
  };
  for (const h of index.hamlets) emit(h.file, serializeCollection(groups.get(h.code) ?? []));
  emit('index.json', `${JSON.stringify(index, null, 2)}\n`);
  for (const name of fs.readdirSync(outDir)) if (!keep.has(name) && name.endsWith('.json')) fs.rmSync(path.join(outDir, name));
  console.log(`Wrote ${keep.size} files to ${outDir}`);
}
