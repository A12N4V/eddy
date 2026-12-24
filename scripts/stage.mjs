// What the documentation's pictures and recordings show, and the page that shows it. Used by shots.mjs and clips.mjs.
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { buildModels } from './docs.mjs';

export const APP = join(resolve(import.meta.dirname, '..'), 'app'),
  OUT = join(APP, 'docs/img');

const SUPPLY = 'Goal seeking with delay';
const pick = test => `E.sel.clear();E.sel.add(E.doc.nodes.find(n=>${test}).id);E.ui.showSide(true);`;
const PANEL = [56, 48, 289]; // left, top and width of the side panel
const panel = (h, js, tpl = SUPPLY) => ({ tpl, js, size: [760, h + 60], crop: [...PANEL, h] });
export const SHOTS = {
  workbench: { tpl: SUPPLY, steps: 2400, size: [1440, 860], js: pick("n.props.name==='orders'") },
  'panel-add': panel(500, "E.ui.setView('add')"),
  'panel-node': panel(900, pick("n.props.name==='orders'")),
  'panel-model': panel(900, 'E.sel.clear();E.ui.showSide(true)'),
  'panel-outline': panel(460, "E.ui.setView('outline')"),
  'panel-map': panel(900, "E.ui.setView('map')"),
  'panel-versions': panel(720, "E.share.local=()=>false;E.share.save('first forecast');E.ui.setView('versions')"),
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
  return [Math.max(760, Math.round(ends('x', 'w')) + 100), Math.round(ends('y', 'h')) + 100];
};

const models = await buildModels();
for (const [k, m] of Object.entries(models))
  SHOTS['t-' + k] = {
    doc: m.doc,
    steps: Math.round((m.spec.check ? m.spec.check.seconds : 0.1) * 60),
    bare: true,
    size: frame(m.doc)
  };

// `extra` is added to the script that sets the scene
export const page = (s, dark, extra = '') => {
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
    ${extra}
    if(scroll){const p=document.querySelector('#insp'),h=[...p.querySelectorAll('*')].find(e=>e.textContent.trim().startsWith(scroll)&&e.children.length<2);if(h)p.scrollTop+=h.getBoundingClientRect().top-p.getBoundingClientRect().top-14}
  })`;
  const css = `*{transition:none!important;animation:none!important;scrollbar-width:none!important}:focus{outline:none!important}#toast,.toast{display:none!important}${s.bare ? BARE : ''}`;
  return readFileSync(join(APP, 'index.html'), 'utf8')
    .replace('<head>', `<head><base href="file://${APP}/"><style>${css}</style>`)
    .replace('</body>', `<script>${js.replace(/<\//g, '<\\/')}</script></body>`);
};
