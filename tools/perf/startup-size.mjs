// Startup JS of a production build: the entry script plus every chunk index.html preloads, raw and gzip.
// Usage: node tools/perf/startup-size.mjs <build dir> [--max-kb-gzip N]  (exit 1 when over N or a map chunk is preloaded)
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const [dir = 'target/classes/static', flag, limit] = process.argv.slice(2);
const html = readFileSync(join(dir, 'index.html'), 'utf8');
const files = [...html.matchAll(/(?:src|href)="\/(assets\/[^"]+\.js)"/g)].map(m => m[1]);
let raw = 0;
let gz = 0;
for (const f of files) {
  const buf = readFileSync(join(dir, f));
  raw += buf.length;
  gz += gzipSync(buf).length;
  console.log(`${(buf.length / 1024).toFixed(0).padStart(6)} KB  ${(gzipSync(buf).length / 1024).toFixed(0).padStart(5)} KB gz  ${f}`);
}
console.log(`startup JS: ${(raw / 1024).toFixed(0)} KB raw, ${(gz / 1024).toFixed(0)} KB gzip, ${files.length} files`);
const mapPreloaded = files.some(f => /vendor-(maplibre|three)/.test(f));
if (mapPreloaded) console.log('FAIL: a map renderer chunk is preloaded at startup');
if (mapPreloaded || (flag === '--max-kb-gzip' && gz / 1024 > Number(limit))) process.exit(1);
