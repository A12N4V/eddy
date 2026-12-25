// Builds the documentation site: docs/site/ goes in (pages, tutorials, models), app/docs/ comes out.
// node scripts/docs.mjs            build every model, check its numbers, write the pages
// node scripts/docs.mjs --check    the same, but fail when a written page is out of date (used in CI)
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import MODELS from '../docs/site/models.mjs';
import {
  GROUPS,
  SITE,
  codeBlock,
  esc,
  icon,
  markdown,
  menus,
  section,
  setSprite,
  shell,
  slug,
  sprite,
  tray
} from './docs-page.mjs';

const ROOT = resolve(import.meta.dirname, '..'),
  SRC = join(ROOT, 'docs/site'),
  OUT = join(ROOT, 'app/docs');
/* ---- the MCP server does the modelling ---- */
let server, buffer, waiting, id;
const start = () => {
  if (server) return;
  server = spawn(process.execPath, [join(ROOT, 'mcp/server.mjs')], { stdio: ['pipe', 'pipe', 'inherit'] });
  buffer = '';
  waiting = new Map();
  id = 0;
  server.stdout.on('data', d => {
    buffer += d;
    for (let i; (i = buffer.indexOf('\n')) >= 0; buffer = buffer.slice(i + 1)) {
      const m = JSON.parse(buffer.slice(0, i));
      waiting.get(m.id)?.(m);
      waiting.delete(m.id);
    }
  });
};
const stop = () => {
  server?.kill();
  server = null;
};
const ask = (method, params) => {
  start();
  return new Promise(done => {
    waiting.set(++id, done);
    server.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  });
};
const call = async (name, args) => {
  const m = await ask('tools/call', { name, arguments: args });
  const text = m.result?.content?.map(c => c.text).join('') ?? '';
  if (m.error || m.result.isError) throw new Error(`${name}: ${m.error?.message || text}`);
  return JSON.parse(text);
};

export const buildModels = async (test = false) => {
  const out = {};
  try {
    for (const [key, model] of Object.entries(MODELS)) {
      const { check, map, ...spec } = model;
      const built = await call('eddy_build', spec);
      if (built.problems?.length) throw new Error(`${key}: ${JSON.stringify(built.problems)}`);
      out[key] = { spec: model, doc: built.doc };
      if (test && check) await verify(key, built.doc, check);
    }
    return out;
  } finally {
    if (!test) stop();
  }
};
// check = { seconds, last, min, max, cases: [{ set: { param: value, 'block.setting': value }, last, min, max }] }
const verify = async (key, doc, { seconds, cases = [], ...base }) => {
  for (const { set = {}, ...expect } of [base, ...cases]) {
    const copy = structuredClone(doc),
      where = [key, ...Object.entries(set).map(e => e.join('='))].join(' ');
    for (const [name, value] of Object.entries(set)) {
      const [node, prop = 'value'] = name.split('.');
      copy.nodes.find(n => n.props.name === node).props[prop] = value;
    }
    const run = await call('eddy_simulate', { doc: copy, seconds });
    if (run.errors?.length) throw new Error(`${where}: ${JSON.stringify(run.errors)}`);
    const series = Object.fromEntries(run.nodes.flatMap(n => (n.series || []).map(v => [v.name, v])));
    for (const [kind, want] of Object.entries(expect))
      for (const [name, [lo, hi]] of Object.entries(want)) {
        const v = series[name]?.[kind];
        if (!(v >= lo && v <= hi)) throw new Error(`${where}: ${kind} of ${name} is ${v}, expected ${lo} to ${hi}`);
      }
  }
};

/* ---- page pieces ---- */
const hash = file =>
  createHash('sha256')
    .update(readFileSync(join(OUT, file)))
    .digest('hex')
    .slice(0, 8);
const webpSize = file => {
  const b = readFileSync(file),
    kind = b.toString('latin1', 12, 16);
  if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  if (kind === 'VP8X') return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
  throw new Error(file + ': expected a lossy WebP');
};
// A picture in both themes. When img/<name>-clip.webp exists, the page plays that recording in its place.
const shot = (name, alt, caption = '', cls = '') => {
  const file = f => `img/${f}.webp?v=${hash(`img/${f}.webp`)}`,
    has = f => existsSync(join(OUT, 'img', f + '.webp'));
  let moving = false;
  const img = (dark, theme) => {
    const still = name + dark,
      clip = `${name}-clip${dark}`;
    if (!has(still)) throw new Error(`missing picture ${still}: run scripts/shots.mjs`);
    const [w, h] = webpSize(join(OUT, 'img', still + '.webp'));
    if (has(clip)) moving = true;
    return `<img class="${theme}" src="${file(still)}"${has(clip) ? ` data-clip="${file(clip)}"` : ''} width="${w / 2}" height="${h / 2}" alt="${esc(alt)}" loading="lazy" decoding="async">`;
  };
  const both = img('', 'l') + img('-dark', 'd');
  return `<figure class="shot ${cls}${moving ? ' clip' : ''}">${both}${moving ? `<button class="play" type="button" aria-label="Play or stop the recording">${icon('play', 'on')}${icon('pause', 'off')}</button>` : ''}${caption ? `<figcaption>${caption}</figcaption>` : ''}</figure>`;
};
const go = (href, label, cls = 'open') =>
  `<a class="${cls}" href="${esc(href)}" target="_blank" rel="noopener">${cls ? icon('play') : ''}${label}</a>`;
const tplUrl = name => `../#tpl=${encodeURIComponent(name)}&run=1`;
const loadUrl = doc => `../#load=${Buffer.from(JSON.stringify(doc)).toString('base64url')}&run=1`;
const title = s =>
  esc(s[0] + s.slice(1).toLowerCase())
    .replace(/^Ai \/ nn$/, 'AI')
    .replace(/^Ai\b/, 'AI');

const blockPage = (types, groups) =>
  groups
    .map(g =>
      section({
        id: slug(g.title),
        title: g.title,
        sub: `${g.types.length} block${g.types.length > 1 ? 's' : ''}`,
        html: g.types
          .map(k => {
            const t = types[k],
              th = t.theory || {};
            const rows = Object.entries(t.props || {}).map(([p, v]) => {
              const kind = v.opts ? v.opts.map(o => esc(Array.isArray(o) ? o[0] : o)).join(', ') : v.kind;
              const range = v.min != null || v.max != null ? ` (${v.min ?? '…'} to ${v.max ?? '…'})` : '';
              const def =
                v.def === '' || v.def == null ? '–' : esc(typeof v.def === 'object' ? JSON.stringify(v.def) : v.def);
              return `<tr><td>${esc(v.label || p)}</td><td><code>${esc(p)}</code></td><td>${kind}${range}</td><td><code>${def}</code></td></tr>`;
            });
            const pair = (name, v) => (v ? `<div><dt>${name}</dt><dd>${esc(v)}</dd></div>` : '');
            return (
              `<article class="block ${t.cls}" id="${k}"><h3>${icon('t-' + k)}${esc(t.label)} <code>${k}</code></h3><p>${esc(t.help)}</p>` +
              (th.eq ? codeBlock(th.eq) : '') +
              `<dl>${pair('Takes', t.inputs)}${pair('Sends', t.outputs)}${pair('Idea', th.idea)}${pair('Try', th.try)}${pair('Read', th.ref)}</dl>` +
              (rows.length
                ? `<details><summary>${rows.length} setting${rows.length > 1 ? 's' : ''}</summary><div class="scroll"><table><thead><tr><th>Setting</th><th>Key</th><th>Accepts</th><th>Starts as</th></tr></thead><tbody>${rows.join('')}</tbody></table></div></details>`
                : '') +
              '</article>'
            );
          })
          .join('')
      })
    )
    .join('');
const templateList = list =>
  [...Map.groupBy(list, t => t.group)]
    .map(([g, items]) =>
      section({
        id: slug(g),
        title: title(g),
        sub: `${items.length} models`,
        html: `<ul class="tpls">${items.map(t => `<li>${go(tplUrl(t.name), esc(t.name), '')}<span>${esc(t.note || '')}</span></li>`).join('')}</ul>`
      })
    )
    .join('');
const toolList = async () => {
  const { tools } = (await ask('tools/list', {})).result;
  const kind = v =>
    v.enum
      ? v.enum.map(e => `<code>${esc(e)}</code>`).join(' ')
      : esc([v.type].flat().join(' or ') || 'any') + (v.items?.type ? ` of ${v.items.type}` : '');
  return tools
    .map(t => {
      const need = new Set(t.inputSchema.required);
      const rows = Object.entries(t.inputSchema.properties || {}).map(
        ([k, v]) =>
          `<tr><td><code>${k}</code>${need.has(k) ? ' <i class="need">needed</i>' : ''}</td><td>${kind(v)}</td><td>${esc(v.description || '')}</td></tr>`
      );
      return `<article class="block" id="${t.name}"><h3>${icon('bolt')}${t.name}</h3><p>${esc(t.description)}</p>${rows.length ? `<details><summary>${rows.length} input${rows.length > 1 ? 's' : ''}</summary><div class="scroll"><table><thead><tr><th>Input</th><th>Type</th><th>What it is</th></tr></thead><tbody>${rows.join('')}</tbody></table></div></details>` : ''}</article>`;
    })
    .join('');
};

/* ---- sources ---- */
const read = file => readFileSync(join(SRC, file), 'utf8');
// a Markdown source starts with "key: value" lines and one blank line
const parse = file => {
  const text = read(file),
    end = text.indexOf('\n\n');
  const meta = Object.fromEntries(
    text
      .slice(0, end)
      .split('\n')
      .map(l => [l.slice(0, l.indexOf(':')), l.slice(l.indexOf(':') + 1).trim()])
  );
  return { meta, text: text.slice(end + 2) };
};
const PLAIN = new Set(['param', 'var', 'flow', 'stock', 'graph', 'note', 'text', 'delay', 'image', 'frame']);

const build = async () => {
  const models = await buildModels(true);
  const templates = await call('eddy_list_templates', {}),
    names = new Set(templates.map(t => t.name));
  const listed = await call('eddy_list_types', {}),
    types = {},
    groups = [];
  for (const [g, list] of Object.entries(listed.types)) {
    const group = { title: title(g), cls: 'k-' + slug(g), types: list.map(l => l.split(':')[0]) };
    groups.push(group);
    for (const k of group.types) types[k] = { ...(await call('eddy_describe_type', { type: k })), cls: group.cls };
  }

  const tutorials = [];
  for (const f of readdirSync(join(SRC, 'tutorials')).filter(f => f.endsWith('.md'))) {
    const key = f.slice(0, -3),
      { meta, text } = parse('tutorials/' + f);
    const more = (meta.more || '')
      .split(';')
      .filter(Boolean)
      .map(m => m.split('|').map(s => s.trim()));
    const doc = models[key]?.doc ?? (await call('eddy_get_template', { name: more[0][0] })).doc;
    if (!GROUPS[meta.group]) throw new Error(`${key}: no group ${meta.group}`);
    const main = doc.nodes.find(n => !PLAIN.has(n.type))?.type || 'stock';
    tutorials.push({ key, ...meta, text, more, doc, icon: 't-' + main, own: !!models[key] });
  }
  const order = Object.keys(GROUPS),
    first = ['growth', 'causal', 'stockroom'];
  tutorials.sort(
    (a, b) =>
      order.indexOf(a.group) - order.indexOf(b.group) ||
      (first.indexOf(a.key) + 1 || 9) - (first.indexOf(b.key) + 1 || 9) ||
      a.title.localeCompare(b.title)
  );
  const tut = new Map(tutorials.map(t => [t.key, t]));

  const fill = html =>
    html.replace(/\{\{(\w+) ([^}]*)\}\}/g, (all, kind, rest) => {
      const [a, b, c, d] = rest.split('|').map(s => s.trim());
      if (kind === 'shot') return shot(a, b, c, d);
      if (kind === 'icon') return icon(a);
      if (kind === 'demo')
        return `<figure class="demo" data-demo="${a}"><canvas role="img" aria-label="${esc(b)}"></canvas><div class="ctl"></div><figcaption>${c || b}</figcaption></figure>`;
      if (kind === 'tpl' || kind === 'open') {
        if (!names.has(a)) throw new Error(`no template called ${a}`);
        return go(tplUrl(a), esc(b || a), kind);
      }
      throw new Error('unknown macro ' + all);
    });
  const lists = {
    '{{templates}}': templateList(templates),
    '{{tools}}': await toolList(),
    '{{blocks}}': blockPage(types, groups),
    '{{groups}}': `<ul class="cards covers">${order
      .map(g => {
        const mine = tutorials.filter(t => t.group === g);
        return `<li><a href="tutorials.html#${g}"><img src="img/g-${g}.svg?v=${hash(`img/g-${g}.svg`)}" width="400" height="300" alt="" loading="lazy" decoding="async"><b>${GROUPS[g][0]}</b><span>${GROUPS[g][1]}</span><small>${mine.length} tutorials</small></a></li>`;
      })
      .join('')}</ul>`,
    '{{count}}': String(tutorials.length)
  };
  const expand = html =>
    fill(
      html.replace(/(?:<p>)?(\{\{(?:templates|tools|blocks|groups|count)\}\})(?:<\/p>)?/g, (all, k) =>
        k === '{{count}}' ? all.replace(k, lists[k]) : lists[k]
      )
    );

  /* pages */
  const pages = [];
  const htmlPage = (key, more = {}) => {
    const text = read(key + '.html'),
      m = text.match(/^<!--([\s\S]*?)-->/),
      meta = JSON.parse(m[1]);
    pages.push({
      key,
      source: key + '.html',
      ...meta,
      h1: meta.h1 || meta.nav,
      body: expand(text.slice(m[0].length).trim()),
      ...more
    });
  };
  const mdPage = (key, more = {}) => {
    const { meta, text } = parse(key + '.md'),
      { intro, sections } = markdown(text);
    pages.push({
      key,
      source: key + '.md',
      ...meta,
      h1: meta.nav,
      body: expand(intro + sections.map(section).join('')),
      ...more
    });
  };
  const home = { href: './', label: 'Docs' },
    ref = [home, { href: 'equations.html', label: 'Reference' }];
  {
    const text = read('index.html'),
      m = text.match(/^<!--([\s\S]*?)-->/),
      meta = JSON.parse(m[1]);
    pages.push({
      key: 'index',
      source: 'index.html',
      ...meta,
      body: expand(text.slice(m[0].length).trim()),
      extra: `<p class="acts"><a class="open" href="tutorial-growth.html">Build your first model</a><a class="tpl" href="../">Open the app</a></p>`,
      beside:
        `<canvas class="field" role="img" aria-label="Thousands of points following a chaotic system, drawn live. Every few seconds the equations change and the points flow into a new shape."></canvas>` +
        `<button class="ib" type="button" id="hold" aria-pressed="false" aria-label="Pause the drawing">${icon('pause', 'off')}${icon('play', 'on')}</button>`,
      wide: true
    });
  }
  htmlPage('interface', { crumbs: [home, { href: 'interface.html', label: 'Guide' }] });
  pages.push({
    key: 'tutorials',
    source: 'tutorials/',
    nav: 'Tutorials',
    title: `${tutorials.length} EDDY tutorials: build a complex system step by step`,
    desc: 'Step-by-step tutorials for system dynamics, epidemics, queues, control, neurons, chaos, networks, climate, markets and more, each with a checked result.',
    h1: 'Tutorials',
    lede: `${tutorials.length} systems to build, by subject. Each gives every value to type and the result to expect. EDDY runs them all before these pages are published, so the numbers are real.`,
    crumbs: [home],
    wide: true,
    body:
      `<ul class="chips">${order.map(g => `<li><a href="#${g}">${icon('g-' + g)}${GROUPS[g][0]}</a></li>`).join('')}</ul>` +
      order
        .map(g =>
          section({
            id: g,
            title: GROUPS[g][0],
            sub: GROUPS[g][1],
            html: `<ul class="gallery">${tutorials
              .filter(t => t.group === g)
              .map(
                t =>
                  `<li id="${t.key}"><a href="tutorial-${t.key}.html">${shot(t.fig || 't-' + t.key, '')}<b>${icon(t.icon)}${esc(t.title)}</b><span>${esc(t.sub)}</span><small>${t.min} min</small></a></li>`
              )
              .join('')}</ul>`
          })
        )
        .join('')
  });
  for (const t of tutorials) {
    const known = new Map(t.doc.nodes.filter(n => n.props.name).map(n => [n.props.name, n.type]));
    const { intro, sections } = markdown(t.text, {
      code: c =>
        known.has(c) && `<code class="nm ${types[known.get(c)].cls}">${icon('t-' + known.get(c))}${esc(c)}</code>`,
      link: h => (tut.has(h) ? `tutorial-${h}.html` : h)
    });
    const theory = (t.theory || '')
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);
    const open = t.own
      ? go(loadUrl(t.doc), 'Open the finished model')
      : go(tplUrl(t.more[0][0]), 'Open the finished model');
    const parts = section({ id: 'parts', title: 'The parts', html: tray(t.doc, types) });
    const after =
      t.more
        .slice(t.own ? 0 : 1)
        .map(([n, l]) => {
          if (!names.has(n)) throw new Error(`${t.key}: no template ${n}`);
          return go(tplUrl(n), esc(l || n), 'tpl');
        })
        .join('') + theory.map(h => `<a class="tpl" href="theory.html#${h}">${icon('book')}Theory: ${h}</a>`).join('');
    pages.push({
      key: 'tutorial-' + t.key,
      source: `tutorials/${t.key}.md`,
      nav: t.title,
      title: `${t.search} | EDDY tutorial`,
      desc: `${t.sub} A step-by-step EDDY tutorial: ${t.alt[0].toLowerCase() + t.alt.slice(1)}.`,
      h1: t.title,
      lede: esc(t.sub),
      crumbs: [
        home,
        { href: 'tutorials.html', label: 'Tutorials' },
        { href: 'tutorials.html#' + t.group, label: GROUPS[t.group][0] }
      ],
      extra: `<p class="meta"><span>${icon('t-series')}${t.min} minutes</span>${open}</p>`,
      body: fill(
        `<div class="intro">${intro}</div>${shot(t.fig || 't-' + t.key, t.alt, '', 'big')}` +
          parts +
          sections.map(section).join('') +
          (after ? `<p class="after">${after}</p>` : '')
      )
    });
  }
  htmlPage('blocks', { crumbs: [home] });
  htmlPage('theory', { crumbs: [home] });
  for (const k of ['equations', 'engine', 'files', 'mcp', 'templates']) mdPage(k, { crumbs: ref });
  pages.forEach((p, i) => {
    const link = q => q && { href: q.key === 'index' ? './' : q.key + '.html', label: q.nav };
    p.before = link(pages[i - 1]);
    p.after = link(pages[i + 1]);
  });

  /* search: one row per page and per heading: [name, where, address, icon, words] */
  const plain = s =>
    s
      .replace(/<[^>]+>/g, '')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"');
  const rows = [];
  for (const p of pages) {
    const at = p.key === 'index' ? './' : p.key + '.html',
      t = tut.get(p.key.replace(/^tutorial-/, ''));
    rows.push([
      p.nav,
      t ? 'Tutorial, ' + GROUPS[t.group][0] : 'Page',
      at,
      t ? t.icon : 'book',
      t ? `${t.search}. ${p.desc}` : p.desc
    ]);
    if (t || p.key === 'tutorials') continue;
    for (const [, id, h] of p.body.matchAll(/<section class="mod" id="([^"]+)"[^>]*><header><h2>(.*?)<\/h2>/g))
      rows.push([plain(h), p.nav, `${at}#${id}`, 'file', '']);
    for (const [, id, h] of p.body.matchAll(/<h3 id="([^"]+)">(.*?)<\/h3>/g))
      rows.push([plain(h), p.nav, `${at}#${id}`, 'file', '']);
  }
  for (const [k, t] of Object.entries(types))
    rows.push([t.label, 'Block', `blocks.html#${k}`, 't-' + k, `${k} ${t.help}`]);
  for (const t of templates) rows.push([t.name, 'Template', tplUrl(t.name), 'play', t.note || '']);

  return {
    pages,
    nav: menus({ tutorials, types, groups }),
    search: `window.EDDY_SEARCH=${JSON.stringify(rows)};\n`,
    sitemap: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${['https://a12n4v.github.io/eddy/', ...pages.map(p => SITE + (p.key === 'index' ? '' : p.key + '.html'))].map(u => `  <url><loc>${u}</loc></url>`).join('\n')}\n</urlset>\n`
  };
};

const main = async () => {
  const check = process.argv.includes('--check');
  // the sheet's address carries its hash, so the icons are made before any page
  const stale = [];
  const put = (file, text) => {
    if (existsSync(file) && readFileSync(file, 'utf8') === text) return;
    stale.push(file.slice(ROOT.length + 1));
    if (!check) writeFileSync(file, text);
  };
  const icons = sprite();
  put(join(OUT, 'icons.svg'), icons);
  setSprite(createHash('sha256').update(icons).digest('hex').slice(0, 8));
  const { pages, nav, search, sitemap } = await build();
  stop();
  put(join(OUT, 'search.js'), search);
  put(join(ROOT, 'app/sitemap.xml'), sitemap);
  const html = Object.fromEntries(pages.map(p => [p.key, shell(p, nav, hash)])),
    ids = Object.fromEntries(
      Object.entries(html).map(([k, t]) => {
        const list = [...t.matchAll(/ id="([^"]+)"/g)].map(m => m[1]),
          twice = list.find((x, i) => list.indexOf(x) !== i);
        if (twice) throw new Error(`${k}: two parts are called ${twice}`);
        return [k, new Set(list)];
      })
    );
  for (const [k, text] of Object.entries(html)) {
    for (const [, page, root, to] of text.matchAll(/href="(?:([\w-]+)\.html|(\.\/))?(?:#([\w-]+))?"/g)) {
      const at = page || (root ? 'index' : k);
      if (!ids[at]) throw new Error(`${k}: no page ${at}`);
      if (to && !ids[at].has(to)) throw new Error(`${k}: broken link to ${at}#${to}`);
    }
    put(join(OUT, k + '.html'), text);
  }
  for (const f of readdirSync(OUT))
    if (f.endsWith('.html') && !html[f.slice(0, -5)]) {
      stale.push('app/docs/' + f);
      if (!check) rmSync(join(OUT, f));
    }
  if (check && stale.length) throw new Error(`out of date: ${stale.join(', ')}. Run node scripts/docs.mjs`);
  console.log(stale.length ? `wrote ${stale.length} files` : 'docs up to date');
};
if (process.argv[1] === fileURLToPath(import.meta.url))
  main().catch(e => {
    stop();
    console.error(e.message);
    process.exit(1);
  });
