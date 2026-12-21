// Stamp every <script src="js/x.js?v=…"> in app/index.html with a short hash of the file's contents,
// so browsers fetch a script again exactly when it changed. Run after editing: node scripts/bust.mjs
// (--check exits 1 when a stamp is stale, for a pre-commit hook or CI).
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const app = join(dirname(fileURLToPath(import.meta.url)), '..', 'app'),
  idx = join(app, 'index.html');
const html = readFileSync(idx, 'utf8');
let stale = 0;
const out = html.replace(/(src|href)="([^"?]+\.(?:js|css))(?:\?v=[^"]*)?"/g, (m, attr, path) => {
  let buf;
  try {
    buf = readFileSync(join(app, path));
  } catch (e) {
    return m;
  }
  const v = createHash('sha256').update(buf).digest('hex').slice(0, 8),
    next = `${attr}="${path}?v=${v}"`;
  if (next !== m) stale++;
  return next;
});
if (process.argv.includes('--check')) {
  if (stale) {
    console.error(`${stale} stale ?v= stamp(s): run node scripts/bust.mjs`);
    process.exit(1);
  }
  console.log('stamps up to date');
} else {
  if (out !== html) writeFileSync(idx, out);
  console.log(stale ? `restamped ${stale} file(s)` : 'stamps up to date');
}
