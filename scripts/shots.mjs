// Takes the documentation's pictures of the app, light and dark, into app/docs/img.
// CHROME=<headless Chrome or Chromium> node scripts/shots.mjs [name …]     needs cwebp
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { OUT, SHOTS, page } from './stage.mjs';

const { CHROME } = process.env,
  args = process.argv.slice(2);
if (!CHROME) throw new Error('set CHROME to a headless Chrome or Chromium');

mkdirSync(OUT, { recursive: true });
const tmp = mkdtempSync(join(tmpdir(), 'eddy-shots-'));
try {
  for (const [name, s] of Object.entries(SHOTS)) {
    if (args.length && !args.includes(name)) continue;
    for (const dark of [0, 1]) {
      const html = join(tmp, 'p.html'),
        png = join(tmp, 'p.png');
      writeFileSync(html, page(s, dark));
      const flags = [
        '--disable-gpu',
        '--hide-scrollbars',
        '--force-device-scale-factor=2',
        '--allow-file-access-from-files'
      ];
      if (s.wait) flags.push('--virtual-time-budget=' + s.wait);
      spawnSync(CHROME, [...flags, '--window-size=' + s.size, '--screenshot=' + png, 'file://' + html], {
        timeout: 30000
      });
      const crop = s.crop ? ['-crop', ...s.crop.map(v => String(v * 2))] : [];
      execFileSync('cwebp', [
        '-quiet',
        '-q',
        '82',
        '-m',
        '6',
        ...crop,
        png,
        '-o',
        join(OUT, name + (dark ? '-dark' : '') + '.webp')
      ]);
      rmSync(png);
    }
    console.log(name);
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
