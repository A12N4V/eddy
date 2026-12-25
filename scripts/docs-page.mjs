// The look of the documentation: icons, Markdown, the menus, block trays and the frame around every page.
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import vm from 'node:vm';

const ROOT = resolve(import.meta.dirname, '..');
export const SITE = 'https://a12n4v.github.io/eddy/docs/';
export const esc = s =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const slug = s =>
  s
    .toLowerCase()
    .replace(/&amp;/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/* ---- icons: the app's own set plus a few for subjects ---- */
const SUBJECT = {
  'g-basics': '<path d="M8 1.8 13.5 5v6L8 14.2 2.5 11V5z"/><path d="M2.5 5 8 8.2 13.5 5M8 8.2v6"/>',
  'g-business': '<path d="M2 13.5h12M3.5 13.5V9M7 13.5V6M10.5 13.5V7.5M3 5.5l4-3 3 2 3.5-3"/>',
  'g-software': '<path d="M5 4.5 1.5 8 5 11.5M11 4.5 14.5 8 11 11.5M9.3 2.5 6.7 13.5"/>',
  'g-health': '<path d="M1.5 8.5h3l1.7-5 3 9 1.9-5.5.8 1.5h2.6"/>',
  'g-mind':
    '<circle cx="8" cy="8" r="2.3"/><path d="M8 5.7V2M8 10.3V14M5.9 7 2.5 5M10.1 7l3.4-2M5.9 9l-3.4 2M10.1 9l3.4 2"/>',
  'g-physics': '<path d="M3 2h10M8 2l3.3 8.2"/><circle cx="11.9" cy="11.7" r="1.9"/><path d="M3 11.5q1.5 2 4 2.3"/>',
  'g-earth': '<path d="M13.5 2.5C6 2.5 3 5.5 3 9.2c0 2 1.5 3.5 3.5 3.5 4 0 7-3.2 7-10.2z"/><path d="M2 14.5 9 7"/>',
  'g-society':
    '<circle cx="5.5" cy="5.5" r="2.2"/><circle cx="11.3" cy="6.3" r="1.7"/><path d="M1.5 13.5c0-2.5 1.7-4 4-4s4 1.5 4 4M10.5 10c2.3-.3 4 1 4 3.5"/>',
  github:
    '<path fill="currentColor" stroke="none" d="M8 .8a7.2 7.2 0 0 0-2.3 14c.4.1.5-.1.5-.3v-1.3c-2 .4-2.5-.9-2.5-.9-.3-.8-.8-1.1-.8-1.1-.6-.4.1-.4.1-.4.7.1 1.1.8 1.1.8.6 1.1 1.7.8 2.1.6.1-.5.3-.8.5-.9-1.6-.2-3.3-.8-3.3-3.6 0-.8.3-1.4.7-1.9 0-.2-.3-.9.1-1.9 0 0 .6-.2 2 .7a6.8 6.8 0 0 1 3.6 0c1.4-.9 2-.7 2-.7.4 1 .1 1.7.1 1.9.5.5.7 1.1.7 1.9 0 2.8-1.7 3.4-3.3 3.6.3.2.5.7.5 1.3v2c0 .2.1.4.5.3A7.2 7.2 0 0 0 8 .8z"/>',
  sun: '<circle cx="8" cy="8" r="3"/><path d="M8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1 1M11.6 11.6l1 1M3.4 12.6l1-1M11.6 4.4l1-1"/>',
  chev: '<path d="M4.5 6.5 8 10l3.5-3.5"/>',
  code: '<path d="M5.5 4 2 8l3.5 4M10.5 4 14 8l-3.5 4"/>',
  gear: '<circle cx="8" cy="8" r="2.2"/><path d="M8 1.5v2.3M8 12.2v2.3M1.5 8h2.3M12.2 8h2.3M3.4 3.4 5 5M11 11l1.6 1.6M3.4 12.6 5 11M11 5l1.6-1.6"/>',
  key: '<rect x="1.5" y="4" width="13" height="8.5" rx="1.5"/><path d="M4 7h.1M6.7 7h.1M9.3 7h.1M12 7h.1M5 10h6"/>',
  agent: '<rect x="3" y="5" width="10" height="8" rx="2"/><path d="M8 5V2.5M6 8.5v1M10 8.5v1M1.5 8.5v2M14.5 8.5v2"/>',
  gauge: '<path d="M2.5 12a6 6 0 1 1 11 0"/><path d="M8 10l3-3.5"/>',
  menu: '<path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11"/>'
};
const uiIcons = (() => {
  const text = readFileSync(join(ROOT, 'app/js/icons.js'), 'utf8'),
    window = {};
  vm.runInNewContext(text, { window });
  const [ui, types] = text.split('const TY = {').map(part => [...part.matchAll(/^    (\w+):/gm)].map(m => m[1]));
  const inner = svg => svg.replace(/^<svg[^>]*>|<\/svg>$/g, '');
  return {
    ...Object.fromEntries(ui.map(k => [k, inner(window.E.icon(k))])),
    ...Object.fromEntries(types.map(k => [`t-${k}`, inner(window.E.typeIcon(k))]))
  };
})();
const ICONS = { ...uiIcons, ...SUBJECT };
export const sprite = () =>
  `<svg xmlns="http://www.w3.org/2000/svg">${Object.entries(ICONS)
    .map(([k, d]) => `<symbol id="${k}" viewBox="0 0 16 16">${d}</symbol>`)
    .join('\n')}</svg>\n`;
let spriteHash = '';
export const setSprite = h => (spriteHash = h);
export const icon = (name, cls = '') => {
  if (!ICONS[name]) throw new Error('no icon called ' + name);
  return `<svg class="ic ${cls}" aria-hidden="true"><use href="icons.svg?v=${spriteHash}#${name}"/></svg>`;
};

/* ---- Markdown: only what these pages use ---- */
// opts.code(text) may return its own markup for inline code; opts.link(href) rewrites addresses
export const markdown = (src, opts = {}) => {
  const inline = s => {
    const keep = [];
    const hold = h => `\u0000${keep.push(h) - 1}\u0000`;
    s = s
      .replace(/`([^`]+)`/g, (_, c) => hold(opts.code?.(c) || `<code>${esc(c)}</code>`))
      .replace(/\{\{[^}]*\}\}/g, hold)
      .replace(/<\/?(kbd|br|sub|sup)>/g, hold);
    s = esc(s)
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, t, h) => {
        const to = opts.link ? opts.link(h) : h;
        return `<a href="${to}"${/^https?:|^\.\.\//.test(to) ? ' target="_blank" rel="noopener"' : ''}>${t}</a>`;
      })
      .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>');
    for (; /\u0000\d+\u0000/.test(s); ) s = s.replace(/\u0000(\d+)\u0000/g, (_, i) => keep[i]);
    return s;
  };
  const blocks = lines => {
    let html = '';
    for (let i = 0; i < lines.length; ) {
      const line = lines[i];
      if (!line.trim()) {
        i++;
        continue;
      }
      let m;
      if ((m = line.match(/^```(\w*)/))) {
        const from = ++i;
        while (i < lines.length && !lines[i].startsWith('```')) i++;
        html += codeBlock(lines.slice(from, i++).join('\n'), m[1]);
      } else if ((m = line.match(/^(#{3,4}) (.+?)(?: \{#([\w-]+)\})?$/))) {
        const h = m[1].length;
        html += `<h${h} id="${m[3] || slug(m[2])}">${inline(m[2])}</h${h}>`;
        i++;
      } else if (line.startsWith('|')) {
        const rows = [];
        while (lines[i]?.startsWith('|')) rows.push(lines[i++]);
        const cells = r =>
          r
            .replace(/^\||\|\s*$/g, '')
            .split(/(?<!\\)\|/)
            .map(c => inline(c.trim().replace(/\\\|/g, '|')));
        html += `<div class="scroll"><table><thead><tr>${cells(rows[0])
          .map(c => `<th>${c}</th>`)
          .join('')}</tr></thead><tbody>${rows
          .slice(2)
          .map(
            r =>
              `<tr>${cells(r)
                .map(c => `<td>${c}</td>`)
                .join('')}</tr>`
          )
          .join('')}</tbody></table></div>`;
      } else if (line.startsWith('>')) {
        const q = [];
        while (lines[i]?.startsWith('>')) q.push(lines[i++].replace(/^> ?/, ''));
        html += `<div class="callout">${blocks(q)}</div>`;
      } else if (/^(\d+\.|-) /.test(line)) {
        const ordered = /^\d/.test(line),
          items = [];
        while (
          i < lines.length &&
          (/^(\d+\.|-) /.test(lines[i]) ||
            /^\s{2,}\S/.test(lines[i]) ||
            (!lines[i].trim() && /^\s{2,}\S/.test(lines[i + 1] || '')))
        ) {
          if (/^(\d+\.|-) /.test(lines[i])) items.push([lines[i].replace(/^(\d+\.|-) /, '')]);
          else items.at(-1).push(lines[i].replace(/^ {2,3}/, ''));
          i++;
        }
        const body = it => {
          const cut = it.findIndex((l, k) => k && /^(```|\||>|- |\s*$)/.test(l));
          const text = cut < 0 ? it : it.slice(0, cut);
          return inline(text.join(' ')) + (cut < 0 ? '' : blocks(it.slice(cut)));
        };
        const tag = ordered ? 'ol' : 'ul';
        html += `<${tag}${ordered ? ' class="steps"' : ''}>${items.map(it => `<li><div>${body(it)}</div></li>`).join('')}</${tag}>`;
      } else {
        const text = [];
        while (i < lines.length && lines[i].trim() && !/^(```|#{2,4} |\||>|- |\d+\. )/.test(lines[i]))
          text.push(lines[i++]);
        if (!text.length) throw new Error('cannot read: ' + line);
        const h = inline(text.join(' '));
        html += /^\{\{(shot|demo|clip|tools|templates)[^}]*\}\}$/.test(h) ? h : `<p>${h}</p>`;
      }
    }
    return html;
  };
  const parts = src.split(/^## /m);
  const intro = blocks(parts[0].split('\n'));
  const sections = parts.slice(1).map(p => {
    const [head, ...rest] = p.split('\n'),
      m = head.match(/^(.+?)(?: \{#([\w-]+)\})?$/);
    return { id: m[2] || slug(m[1]), title: inline(m[1]), html: blocks(rest) };
  });
  return { intro, sections };
};
export const codeBlock = (text, lang = '') =>
  `<div class="code"${lang ? ` data-lang="${lang}"` : ''}><pre><code>${esc(text)}</code></pre></div>`;
export const section = ({ id, title, sub = '', html }) =>
  `<section class="mod" id="${id}"><header><h2>${title}</h2>${sub ? `<p>${sub}</p>` : ''}</header><div class="body">${html}</div></section>`;

/* ---- the parts of a model, drawn as EDDY draws them ---- */
const HIDE = new Set(['name', 'short', 'color', 'text', 'size', 'box', 'warmup', 'spf', 'rate', 'seed']);
export const tray = (doc, types) => {
  const name = n => n.props.name || types[n.type].label.toLowerCase(),
    byId = new Map(doc.nodes.map(n => [n.id, n])),
    cut = v => (String(v).length > 150 ? String(v).slice(0, 147) + '…' : String(v));
  const shown = doc.nodes.filter(n => !['note', 'text', 'image', 'frame'].includes(n.type));
  const order = n => ['stock', 'flow', 'param', 'graph'].indexOf(n.type) + (n.type === 'graph' ? 9 : 0);
  const cards = [...shown]
    .sort((a, b) => (order(a) < 0 ? 5 : order(a)) - (order(b) < 0 ? 5 : order(b)))
    .map(n => {
      const t = types[n.type],
        p = n.props;
      const row = (k, v) => `<div><dt>${esc(k)}</dt><dd>${esc(cut(v))}</dd></div>`;
      let rows = [];
      if (n.type === 'param') rows = [row('value', p.value), row('range', `${p.min} to ${p.max}`)];
      else if (n.type === 'flow')
        rows = [
          row('=', p.eq),
          row('path', `${p.from ? name(byId.get(p.from)) : 'outside'} → ${p.to ? name(byId.get(p.to)) : 'outside'}`)
        ];
      else if (n.type === 'stock')
        rows = [row('starts at', p.init), ...(p.nonneg === false ? [row('below zero', 'allowed')] : [])];
      else if (n.type === 'var') rows = [row('=', p.eq)];
      else
        rows = Object.entries(p)
          .filter(
            ([k, v]) =>
              !HIDE.has(k) && v !== '' && v != null && typeof v !== 'object' && t.props[k] && v !== t.props[k].def
          )
          .map(([k, v]) =>
            /\n/.test(v) ? `<div class="pre"><dt>${esc(k)}</dt><dd><pre>${esc(v)}</pre></dd></div>` : row(k, v)
          );
      if (n.type === 'graph') {
        const from = (doc.links || []).filter(l => l.to === n.id && byId.get(l.from)).map(l => name(byId.get(l.from)));
        if (from.length) rows.push(row('from', from.join(', ')));
      }
      if (p.unit) rows.push(row('unit', p.unit));
      return `<article class="node ${t.cls}"><header><a href="blocks.html#${n.type}" title="${esc(t.label)}: open its reference">${icon('t-' + n.type)}<span>${esc(t.label)}</span></a>${p.name ? `<b>${esc(p.name)}</b>` : ''}</header>${rows.length ? `<dl>${rows.join('')}</dl>` : ''}</article>`;
    });
  const wires = new Map();
  for (const l of doc.links || []) {
    const a = byId.get(l.from),
      b = byId.get(l.to);
    if (!a || !b || a.type === 'note' || b.type === 'note') continue;
    const from = name(a);
    if (!wires.has(from)) wires.set(from, []);
    const sign = b.type === 'graph' ? '' : l.sign === '-' ? '−' : l.sign === '+' ? '+' : '';
    wires
      .get(from)
      .push(
        `${esc(name(b))}${sign ? `<i class="${sign === '+' ? 'pos' : 'neg'}">${sign}</i>` : ''}${l.delay ? '<i>late</i>' : ''}`
      );
  }
  return (
    `<div class="tray">${cards.join('')}</div>` +
    (wires.size
      ? `<details class="wires"><summary>${icon('t-influence')}Links between them</summary><ul>${[...wires].map(([a, to]) => `<li><b>${esc(a)}</b><span>→</span><span>${to.join(', ')}</span></li>`).join('')}</ul></details>`
      : '')
  );
};

/* ---- navigation ---- */
export const GROUPS = {
  basics: ['Basics', 'Loops, stocks and delays'],
  business: ['Business', 'Growth, cash, projects, supply'],
  software: ['Software and AI', 'Training and overload'],
  health: ['Health', 'Medicine and epidemics'],
  mind: ['Mind and brain', 'Neurons and choices'],
  physics: ['Physics and control', 'Rhythm, chaos, regulation'],
  earth: ['Nature and climate', 'Harvests, patterns, tipping'],
  society: ['Society', 'Markets, conflict, opinion']
};
const item = (href, ic, label, sub = '') => ({ href, ic, label, sub });
export const menus = ({ tutorials, types, groups }) => {
  const tut = key => ({
    title: GROUPS[key][0],
    ic: 'g-' + key,
    items: tutorials.filter(t => t.group === key).map(t => item(`tutorial-${t.key}.html`, t.icon, t.title))
  });
  return [
    {
      name: 'Guide',
      pages: ['index', 'interface'],
      foot: [item('interface.html', 'panelL', 'The whole interface'), item('interface.html#keys', 'key', 'All keys')],
      cols: [
        {
          title: 'Start',
          items: [
            item('./#how', 'play', 'How it works', 'Draw, run, explain'),
            item('./#choose', 'help', 'Choose a kind of model', 'Start from your question'),
            item('tutorial-growth.html', 't-stock', 'Build your first model', 'Ten minutes')
          ]
        },
        {
          title: 'Workbench',
          items: [
            item('interface.html#canvas', 'grid', 'Canvas', 'Move, link, group'),
            item('interface.html#add', 'add', 'Add', 'Find any block'),
            item('interface.html#inspect', 'inspect', 'Inspect', 'Equations and settings'),
            item('interface.html#outline', 'outline', 'Outline', 'The model as a list')
          ]
        },
        {
          title: 'Analyse',
          items: [
            item('interface.html#graph', 't-graph', 'Graph and calculator', 'Every view of a run'),
            item('interface.html#scenarios', 'map', 'Scenarios', 'Compare policies'),
            item('interface.html#best', 'target', 'Find the best', 'Search the settings'),
            item('interface.html#fit', 'sliders', 'Fit to data', 'Estimate with ranges')
          ]
        },
        {
          title: 'Share',
          items: [
            item('interface.html#submodels', 't-sub', 'Submodels', 'Reuse a part'),
            item('interface.html#versions', 'versions', 'Versions', 'Saved states and sharing'),
            item('interface.html#figures', 'image', 'Figures', 'PNG for papers'),
            item('files.html#links', 'link', 'Links', 'A model in a URL')
          ]
        }
      ]
    },
    {
      name: 'Tutorials',
      pages: ['tutorials', ...tutorials.map(t => 'tutorial-' + t.key)],
      foot: [
        item('tutorials.html', 'models', `All ${tutorials.length} tutorials`),
        item('templates.html', 'book', 'Finished templates')
      ],
      cols: Object.keys(GROUPS).map(tut)
    },
    {
      name: 'Blocks',
      pages: ['blocks'],
      cls: 'dense',
      foot: [item('blocks.html', 'models', `All ${Object.keys(types).length} blocks`)],
      cols: groups.map(g => ({
        title: g.title,
        cls: g.cls,
        items: g.types.map(k => item('blocks.html#' + k, 't-' + k, types[k].label))
      }))
    },
    {
      name: 'Theory',
      pages: ['theory'],
      foot: [item('theory.html', 'theory', 'Read from the start')],
      cols: [
        [
          'Dynamics',
          ['state', 't-ode', 'State and rule'],
          ['stocks', 't-stock', 'Stocks and growth'],
          ['delay', 't-delay', 'Delay'],
          ['control', 't-pid', 'Control']
        ],
        [
          'Surprise',
          ['tipping', 't-potential', 'Tipping points'],
          ['chaos', 't-phase', 'Chaos'],
          ['emergence', 't-boids', 'Order from many parts']
        ],
        [
          'Many parts',
          ['networks', 't-network', 'Networks'],
          ['spread', 't-population', 'Spread'],
          ['queues', 't-queue', 'Queues']
        ],
        [
          'People',
          ['strategy', 't-replicator', 'Strategy'],
          ['cybernetics', 't-homeostat', 'Cybernetics'],
          ['archetypes', 't-concept', 'Patterns that repeat']
        ],
        ['Practice', ['fitting', 't-fit', 'Models and data'], ['method', 't-calc', 'How to build a model']]
      ].map(([title, ...list]) => ({
        title,
        items: list.map(([id, ic, label]) => item('theory.html#' + id, ic, label))
      }))
    },
    {
      name: 'Reference',
      pages: ['equations', 'engine', 'files', 'mcp', 'templates'],
      foot: [],
      cols: [
        {
          title: 'Language',
          items: [
            item('equations.html', 'code', 'Equations', 'Syntax and functions'),
            item('equations.html#systems', 't-ode', 'Equation systems', 'Indices, events, tables'),
            item('equations.html#units', 't-math', 'Units', 'Optional checks')
          ]
        },
        {
          title: 'Engine',
          items: [
            item('engine.html#solvers', 'gear', 'Solvers', 'RK4, Euler, stiff'),
            item('engine.html#step', 'step', 'One step, in order', 'What runs when'),
            item('engine.html#random', 't-noise', 'Random numbers', 'Seeds and noise'),
            item('engine.html#analysis', 'gauge', 'Search and fit', 'Methods and numbers')
          ]
        },
        {
          title: 'Files',
          items: [
            item('files.html#save', 'file', 'Open, save, import', 'Vensim, Stella, XMILE'),
            item('files.html#format', 't-text', 'File format', 'The JSON, field by field'),
            item('files.html#checks', 'check', 'Checks', 'Against known answers'),
            item('files.html#limits', 'crop', 'Limits', 'What EDDY does not do')
          ]
        },
        {
          title: 'Automate',
          items: [
            item('mcp.html', 'agent', 'MCP server', 'Let an agent build models'),
            item('mcp.html#tools', 'bolt', 'Tools', 'Every call and its inputs'),
            item('templates.html', 'models', 'Templates', 'All finished models')
          ]
        }
      ]
    }
  ];
};
const menuHtml = (list, page) => {
  const a = it =>
    `<li><a href="${it.href}">${icon(it.ic)}<span>${esc(it.label)}${it.sub ? `<small>${esc(it.sub)}</small>` : ''}</span></a></li>`;
  return list
    .map(
      m =>
        `<details name="menu" class="menu ${m.cls || ''}"${m.pages.includes(page) ? ' data-here' : ''}><summary>${m.name}${icon('chev', 'chev')}</summary><div class="panel"><div class="cols">${m.cols
          .map(
            c =>
              `<div class="col ${c.cls || ''}"><h2>${c.ic ? icon(c.ic) : ''}${esc(c.title)}</h2><ul>${c.items.map(a).join('')}</ul></div>`
          )
          .join('')}</div>${m.foot.length ? `<ul class="foot">${m.foot.map(a).join('')}</ul>` : ''}</div></details>`
    )
    .join('');
};

/* ---- the frame ---- */
const MARK = readFileSync(join(ROOT, 'app/brand/eddy_mark_ink.svg'), 'utf8')
  .replace(/^[\s\S]*?<svg[^>]*>|<\/svg>\s*$/g, '')
  .replace(/#[0-9a-f]{3,6}\b/gi, 'currentColor')
  .trim();
// p = { key, source, title, desc, h1, lede, kicker, body, crumbs, before, after, wide, extra }
export const shell = (p, nav, hash) => {
  const url = SITE + (p.key === 'index' ? '' : p.key + '.html');
  const heads = [...p.body.matchAll(/<section class="mod" id="([^"]+)"[^>]*><header><h2>(.*?)<\/h2>/g)];
  const data = {
    '@context': 'https://schema.org',
    '@type': 'TechArticle',
    headline: p.title,
    description: p.desc,
    url,
    isPartOf: { '@type': 'WebSite', name: 'EDDY', url: 'https://a12n4v.github.io/eddy/' }
  };
  // the path a search engine shows above a result, ending in the page itself
  const own = p.key + '.html',
    trail = [
      { label: 'EDDY docs', href: '' },
      ...(p.crumbs || []).slice(1).filter(c => !c.href.includes('#') && c.href !== own),
      { label: p.h1, href: own }
    ];
  const path = p.crumbs && {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: trail.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.label, item: SITE + c.href }))
  };
  const step = (to, word) =>
    to ? `<a href="${to.href}"><small>${word}</small><b>${esc(to.label)}</b></a>` : '<span></span>';
  return `<!DOCTYPE html>
<!-- Written by scripts/docs.mjs from docs/site/${p.source}. Edit that file, not this one. -->
<html lang="en" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(p.title)}</title>
<meta name="description" content="${esc(p.desc)}">
<link rel="canonical" href="${url}">
<link rel="icon" href="../brand/eddy_mark.svg" type="image/svg+xml">
<meta property="og:type" content="article">
<meta property="og:site_name" content="EDDY">
<meta property="og:title" content="${esc(p.title)}">
<meta property="og:description" content="${esc(p.desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="https://a12n4v.github.io/eddy/brand/og.png">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">${JSON.stringify(data)}</script>${path ? `\n<script type="application/ld+json">${JSON.stringify(path)}</script>` : ''}
<script>try{document.documentElement.dataset.theme=localStorage.getItem('eddy-docs-theme')||'light'}catch(e){}document.documentElement.classList.add('js')</script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:ital,wght@0,400..800;1,400&display=swap" rel="stylesheet">
<link rel="stylesheet" href="docs.css?v=${hash('docs.css')}">
</head>
<body class="p-${p.key.replace(/-.*/, '')}">
<a class="skip" href="#main">Skip to the text</a>
<header class="bar">
<a class="mark" href="./" aria-label="EDDY docs, home"><svg viewBox="0 0 64 64" aria-hidden="true">${MARK}</svg><b>EDDY</b><span>docs</span></a>
<nav id="nav" aria-label="Documentation">${menuHtml(nav, p.key)}</nav>
<button class="find" type="button" data-search="search.js?v=${hash('search.js')}">${icon('search')}<span>Search</span><kbd>⌘K</kbd></button>
<button class="ib theme" type="button" aria-label="Switch between light and dark">${icon('sun')}</button>
<a class="ib gh" href="https://github.com/A12N4V/eddy" aria-label="EDDY on GitHub">${icon('github')}</a>
<a class="cta" href="../">Open EDDY</a>
<button class="ib burger" type="button" aria-controls="nav" aria-expanded="false" aria-label="Menu">${icon('menu')}</button>
</header>
<div class="page${p.wide ? ' wide' : ''}">
<main id="main">
<div class="hero">${p.crumbs ? `<p class="crumbs">${p.crumbs.map(c => `<a href="${c.href}">${esc(c.label)}</a>`).join('<i>/</i>')}</p>` : ''}
<div class="lead"><h1>${esc(p.h1)}</h1><p class="lede">${p.lede}</p>${p.extra || ''}</div>${p.beside || ''}</div>
${p.body}
<nav class="next" aria-label="Previous and next page">${step(p.before, 'Previous')}${step(p.after, 'Next')}</nav>
</main>
${p.wide || heads.length < 2 ? '' : `<aside class="toc" aria-label="On this page"><h2>On this page</h2><ul>${heads.map(([, k, t]) => `<li><a href="#${k}">${t}</a></li>`).join('')}</ul></aside>`}
</div>
<footer class="end"><span>EDDY is free and open source under the MIT licence.</span><a href="https://github.com/A12N4V/eddy/issues">Report a problem</a><a href="https://github.com/A12N4V/eddy/tree/main/docs/site">Edit these docs</a></footer>
<script src="docs.js?v=${hash('docs.js')}" defer></script>${p.key === 'index' ? `\n<script src="home.js?v=${hash('home.js')}" defer></script>` : ''}
</body>
</html>
`;
};
