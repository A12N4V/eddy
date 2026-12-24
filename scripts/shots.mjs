// Takes the documentation's pictures of the app, light and dark, into app/docs/img.
// CHROME=<headless Chrome or Chromium> node scripts/shots.mjs [name …]     needs cwebp
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { buildModels } from './docs.mjs';

const ROOT = resolve(import.meta.dirname, '..'),
  APP = join(ROOT, 'app'),
  OUT = join(APP, 'docs/img'),
  CHROME = process.env.CHROME;
if (!CHROME) throw new Error('set CHROME to a headless Chrome or Chromium');

const SUPPLY = 'Goal seeking with delay';
const pick = test => `E.sel.clear();E.sel.add(E.doc.nodes.find(n=>${test}).id);E.ui.showSide(true);`;
const PANEL = [56, 48, 289]; // left, top and width of the side panel
const panel = (h, js, tpl = SUPPLY) => ({ tpl, js, size: [760, h + 60], crop: [...PANEL, h] });
const SHOTS = {
  workbench: { tpl: SUPPLY, steps: 2400, size: [1440, 860], js: pick("n.props.name==='orders'") },
  'panel-add': panel(500, "E.ui.setView('add')"),
  'panel-node': panel(900, pick("n.props.name==='orders'")),
  'panel-model': panel(900, 'E.sel.clear();E.ui.showSide(true)'),
  'panel-outline': panel(460, "E.ui.setView('outline')"),
  'panel-map': panel(900, "E.ui.setView('map')"),
  'panel-review': panel(720, "E.ui.setView('review')"),
  'panel-theory': panel(860, pick("n.props.name==='orders'") + "E.ui.setView('theory')"),
  'panel-graph': panel(720, pick("n.type==='graph'")),
  'panel-sub': panel(860, pick("n.type==='sub'"), 'Supply chain from one submodel'),
  'panel-fit': panel(900, "E.ui.setView('map');after('FIT TO DATA')", 'Lynx and hare: fitted to data'),
  'panel-best': panel(760, "E.ui.setView('map');after('FIND THE BEST')", 'Staffing at the lowest cost'),
  templates: { tpl: SUPPLY, js: "E.ui.setView('templates')", size: [900, 760], crop: [56, 48, 401, 700], wait: 9000 },
  fit: { tpl: 'Lynx and hare: fitted to data', steps: 1500, bare: true, size: [1240, 660] },
  chain: { tpl: 'Supply chain from one submodel', steps: 2400, bare: true, size: [1240, 700] }
};

const BARE =
  'header,#act,#side,.dock{display:none!important}#app{display:block!important;padding:0!important}#wrap{height:100vh!important;border:0!important;border-radius:0!important;box-shadow:none!important}';
const frame = ({ nodes }) => {
  const ends = (at, size) => Math.max(...nodes.map(n => n[at] + n[size])) - Math.min(...nodes.map(n => n[at]));
  return [Math.round(ends('x', 'w')) + 100, Math.round(ends('y', 'h')) + 100];
};

const args = process.argv.slice(2),
  models = await buildModels();
for (const [k, m] of Object.entries(models))
  SHOTS['t-' + k] = {
    doc: m.doc,
    steps: Math.round((m.spec.check ? m.spec.check.seconds : 0.1) * 60),
    bare: true,
    size: frame(m.doc)
  };

const page = (s, dark) => {
  const js = `addEventListener('load',()=>{
    let scroll='';const after=t=>{scroll=t};
    const doc=${JSON.stringify(s.doc || null)};
    if(doc)E.templates.push({name:'__',group:'',build:()=>doc});
    E.tplPrep(doc?'__':${JSON.stringify(s.tpl || '')});
    if(${dark})document.querySelector('#theme').click();
    E.tplAdvance(${s.steps || 900},20000);
    ${s.js || ''};
    ${s.bare ? "E.sel.clear();E.ui.showSide(false);dispatchEvent(new Event('resize'));" : ''}
    document.querySelector('#title').value=E.doc.title||${JSON.stringify(s.tpl || '')};
    E.view.fit();E.ui.refresh();
    if(scroll){const p=document.querySelector('#insp'),h=[...p.querySelectorAll('*')].find(e=>e.textContent.trim().startsWith(scroll)&&e.children.length<2);if(h)p.scrollTop+=h.getBoundingClientRect().top-p.getBoundingClientRect().top-14}
  })`;
  const css = `*{transition:none!important;animation:none!important;scrollbar-width:none!important}#toast,.toast{display:none!important}${s.bare ? BARE : ''}`;
  return readFileSync(join(APP, 'index.html'), 'utf8')
    .replace('<head>', `<head><base href="file://${APP}/"><style>${css}</style>`)
    .replace('</body>', `<script>${js.replace(/<\//g, '<\\/')}</script></body>`);
};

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
