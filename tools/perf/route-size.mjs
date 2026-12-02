// JS a user downloads to reach a lazy route: the startup set plus the route chunk and its static imports (transitively).
// Usage: node tools/perf/route-size.mjs <build dir> <chunk name prefix, e.g. App> [--forbid vendor-three,vendor-maplibre]
// With --forbid, exits 1 when the route pulls in any chunk whose name starts with one of the listed prefixes.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const [dir, prefix, flag, forbidList = ''] = process.argv.slice(2);
const assets = join(dir, 'assets');
const html = readFileSync(join(dir, 'index.html'), 'utf8');
const seen = new Set();
const visit = f => {
  if (seen.has(f)) return;
  seen.add(f);
  const code = readFileSync(join(assets, f), 'utf8');
  for (const m of code.matchAll(/(?:^|[;}\n])import\s*(?:[^'"()]*?from\s*)?["']\.\/([^"']+\.js)["']/g)) visit(m[1]);
};
for (const m of html.matchAll(/(?:src|href)="\/assets\/([^"]+\.js)"/g)) visit(m[1]);
const startup = seen.size;
const route = readdirSync(assets).find(f => f.startsWith(prefix + '-') && f.endsWith('.js'));
if (!route) {
  console.error(`No chunk named ${prefix}-*.js in ${assets}`);
  process.exit(2);
}
visit(route);
let gz = 0;
for (const f of seen) gz += gzipSync(readFileSync(join(assets, f))).length;
console.log(`${prefix}: ${seen.size} files (${startup} at startup), ${(gz / 1024).toFixed(0)} KB gzip total`);
const forbidden = flag === '--forbid' ? forbidList.split(',').filter(Boolean) : [];
const pulled = [...seen].filter(f => forbidden.some(name => f.startsWith(name + '-')));
if (pulled.length) {
  console.log(`FAIL: ${prefix} pulls in ${pulled.join(', ')}`);
  process.exit(1);
}
