// Builds the documentation site: docs/site/*.html and docs/site/models.mjs go in, app/docs/*.html comes out.
// node scripts/docs.mjs            build every model, check its numbers, write the pages
// node scripts/docs.mjs --check    the same, but fail when a written page is out of date (used in CI)
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import MODELS from '../docs/site/models.mjs';

const ROOT = resolve(import.meta.dirname, '..'),
  SRC = join(ROOT, 'docs/site'),
  OUT = join(ROOT, 'app/docs'),
  SITE = 'https://a12n4v.github.io/eddy/docs/';
const PAGES = ['index', 'interface', 'tutorials', 'theory', 'blocks', 'files'];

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
const call = async (name, args) => {
  start();
  const m = await new Promise(done => {
    waiting.set(++id, done);
    server.stdin.write(
      JSON.stringify({ jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: args } }) + '\n'
    );
  });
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
// check = { seconds, last, min, max, cases: [{ set: { param: value }, last, min, max }] }
const verify = async (key, doc, { seconds, cases = [], ...base }) => {
  for (const { set = {}, ...expect } of [base, ...cases]) {
    const copy = structuredClone(doc),
      where = [key, ...Object.entries(set).map(e => e.join('='))].join(' ');
    for (const [name, value] of Object.entries(set)) copy.nodes.find(n => n.props.name === name).props.value = value;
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
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const slug = s =>
  s
    .toLowerCase()
    .replace(/&amp;/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
const hash = file =>
  createHash('sha256')
    .update(readFileSync(join(OUT, file)))
    .digest('hex')
    .slice(0, 8);
const webpSize = file => {
  const b = readFileSync(file); // the lossy WebP header holds the size at byte 26
  if (b.toString('latin1', 12, 16) !== 'VP8 ') throw new Error(file + ': expected a lossy WebP');
  return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
};
const shot = (name, alt, caption, cls = '') => {
  const img = (file, theme) => {
    const path = join(OUT, 'img', file + '.webp');
    if (!existsSync(path)) throw new Error(`missing picture ${file}: run scripts/shots.mjs`);
    const [w, h] = webpSize(path);
    return `<img class="${theme}" src="img/${file}.webp?v=${hash(`img/${file}.webp`)}" width="${w / 2}" height="${h / 2}" alt="${esc(alt)}" loading="lazy" decoding="async">`;
  };
  return `<figure class="shot ${cls}">${img(name, 'l')}${img(name + '-dark', 'd')}${caption ? `<figcaption>${caption}</figcaption>` : ''}</figure>`;
};
const go = (href, label, cls = 'open') =>
  `<a class="${cls}" href="${esc(href)}" target="_blank" rel="noopener">${label}</a>`;
const tplUrl = name => `../#tpl=${encodeURIComponent(name)}&run=1`;

const blockPage = async () => {
  const { types } = await call('eddy_list_types', {});
  let html = '';
  for (const [group, list] of Object.entries(types)) {
    html += `<section class="mod" id="${slug(group)}"><header><h2>${esc(group[0] + group.slice(1).toLowerCase())}</h2><p>${list.length} blocks</p></header><div class="body wide">`;
    for (const line of list) {
      const t = await call('eddy_describe_type', { type: line.split(':')[0] });
      const th = t.theory || {};
      const rows = Object.entries(t.props || {}).map(([k, v]) => {
        const kind = v.opts ? v.opts.map(o => esc(Array.isArray(o) ? o[0] : o)).join(', ') : v.kind;
        const range = v.min != null || v.max != null ? ` (${v.min ?? '…'} to ${v.max ?? '…'})` : '';
        const def =
          v.def === '' || v.def == null ? '–' : esc(typeof v.def === 'object' ? JSON.stringify(v.def) : v.def);
        return `<tr><td>${esc(v.label || k)}</td><td><code>${esc(k)}</code></td><td>${kind}${range}</td><td><code>${def}</code></td></tr>`;
      });
      const pair = (name, v) => (v ? `<dt>${name}</dt><dd>${esc(v)}</dd>` : '');
      html +=
        `<article class="block" id="${t.type}"><h3>${esc(t.label)} <code>${t.type}</code></h3><p>${esc(t.help)}</p>` +
        (th.eq ? `<pre class="eq">${esc(th.eq)}</pre>` : '') +
        `<dl>${pair('Takes', t.inputs)}${pair('Sends', t.outputs)}${pair('Idea', th.idea)}${pair('Try', th.try)}${pair('Read', th.ref)}</dl>` +
        (rows.length
          ? `<details><summary>${rows.length} settings</summary><div class="scroll"><table><thead><tr><th>Setting</th><th>Key</th><th>Accepts</th><th>Starts as</th></tr></thead><tbody>${rows.join('')}</tbody></table></div></details>`
          : '') +
        '</article>';
    }
    html += '</div></section>';
  }
  return html;
};
const templateList = async () => {
  const groups = Map.groupBy(await call('eddy_list_templates', {}), t => t.group);
  return [...groups]
    .map(
      ([g, list]) =>
        `<h3>${esc(g[0] + g.slice(1).toLowerCase()).replace(/^Ai /, 'AI ')}</h3><ul class="tpls">${list.map(t => `<li>${go(tplUrl(t.name), esc(t.name), '')}<span>${esc(t.note || '')}</span></li>`).join('')}</ul>`
    )
    .join('');
};

const fill = async (html, models, names) => {
  if (html.includes('{{blocks}}')) html = html.replace('{{blocks}}', () => '').concat(await blockPage());
  if (html.includes('{{templates}}')) {
    const list = await templateList();
    html = html.replace('{{templates}}', () => list);
  }
  return html.replace(/\{\{(\w+) ([^}]*)\}\}/g, (all, kind, rest) => {
    const [a, b, c, d] = rest.split('|').map(s => s.trim());
    if (kind === 'shot') return shot(a, b, c, d);
    if (kind === 'demo')
      return `<figure class="demo" data-demo="${a}"><canvas role="img" aria-label="${esc(b)}"></canvas><div class="ctl"></div><figcaption>${c || b}</figcaption></figure>`;
    if (kind === 'tpl') {
      if (!names.has(a)) throw new Error(`no template called ${a}`);
      return go(tplUrl(a), b || a, 'tpl');
    }
    if (kind === 'open') {
      if (names.has(a)) return go(tplUrl(a), b || a);
      const packed = Buffer.from(JSON.stringify(models[a].doc)).toString('base64url');
      return go(`../#load=${packed}&run=1`, b || 'Open this model');
    }
    throw new Error('unknown macro ' + all);
  });
};

const shell = (page, meta, body, all) => {
  const url = SITE + (page === 'index' ? '' : page + '.html');
  const heads = [...body.matchAll(/<section class="mod" id="([^"]+)"[^>]*><header><h2>(.*?)<\/h2>/g)];
  const i = PAGES.indexOf(page),
    link = (j, word) =>
      all[j] ? `<a href="${j ? PAGES[j] + '.html' : './'}"><small>${word}</small>${all[j].nav}</a>` : '<span></span>';
  const word = [...meta.nav.toLowerCase()].map((c, k) => `<span style="--i:${k}">${c === ' ' ? '&nbsp;' : c}</span>`);
  const data = {
    '@context': 'https://schema.org',
    '@type': 'TechArticle',
    headline: meta.title,
    description: meta.desc,
    url,
    isPartOf: { '@type': 'WebSite', name: 'EDDY', url: 'https://a12n4v.github.io/eddy/' }
  };
  return `<!DOCTYPE html>
<!-- Written by scripts/docs.mjs from docs/site/${page}.html. Edit that file, not this one. -->
<html lang="en" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(meta.title)}</title>
<meta name="description" content="${esc(meta.desc)}">
<link rel="canonical" href="${url}">
<link rel="icon" href="../brand/eddy_mark.svg" type="image/svg+xml">
<meta property="og:type" content="article">
<meta property="og:site_name" content="EDDY">
<meta property="og:title" content="${esc(meta.title)}">
<meta property="og:description" content="${esc(meta.desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="https://a12n4v.github.io/eddy/brand/og.png">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">${JSON.stringify(data)}</script>
<script>try{document.documentElement.dataset.theme=localStorage.getItem('eddy-docs-theme')||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light')}catch(e){}</script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Archivo:wght@400..700&family=JetBrains+Mono:wght@400..800&display=swap" rel="stylesheet" media="print" onload="this.media='all'">
<link rel="stylesheet" href="docs.css?v=${hash('docs.css')}">
</head>
<body>
<a class="skip" href="#main">Skip to the text</a>
<div class="spine" aria-hidden="true">EDDY</div>
<div class="page">
<div class="top"><a class="mark" href="./" aria-label="EDDY docs"><svg viewBox="0 0 64 64" aria-hidden="true">${MARK}</svg><b>EDDY</b></a>
<nav aria-label="Documentation">${all.map((m, j) => `<a href="${j ? PAGES[j] + '.html' : './'}"${j === i ? ' aria-current="page"' : ''}>${m.nav}</a>`).join('')}</nav>
<button class="theme" type="button" aria-label="Switch between light and dark"></button><a class="cta" href="../">Open EDDY</a></div>
<main id="main" class="wrap">
<div class="hero"><h1 aria-label="${esc(meta.nav)}">${word.join('')}<span class="c" style="--i:${word.length}" aria-hidden="true">_</span></h1><p class="lede">${meta.lede}</p>
<ul class="toc">${heads.map(([, k, t]) => `<li><a href="#${k}">${t}</a></li>`).join('')}</ul></div>
${body}
<nav class="next" aria-label="Next and previous page">${link(i - 1, 'Before')}${link(i + 1, 'Next')}</nav>
</main>
<footer class="wrap"><span>EDDY is free and open source under the MIT licence.</span><a href="https://github.com/A12N4V/eddy">Source on GitHub</a></footer>
</div>
<script src="docs.js?v=${hash('docs.js')}" defer></script>
</body>
</html>
`;
};
const MARK = readFileSync(join(ROOT, 'app/brand/eddy_mark_ink.svg'), 'utf8')
  .replace(/^[\s\S]*?<svg[^>]*>|<\/svg>\s*$/g, '')
  .replace(/#[0-9a-f]{3,6}\b/gi, 'currentColor')
  .trim();

const main = async () => {
  const check = process.argv.includes('--check');
  const models = await buildModels(true);
  const names = new Set((await call('eddy_list_templates', {})).map(t => t.name));
  const sources = PAGES.map(p => {
    const text = readFileSync(join(SRC, p + '.html'), 'utf8'),
      m = text.match(/^<!--([\s\S]*?)-->/);
    return { meta: JSON.parse(m[1]), body: text.slice(m[0].length).trim() };
  });
  const stale = [];
  const ids = {},
    pages = {};
  for (const [i, p] of PAGES.entries()) {
    const body = await fill(sources[i].body, models, names);
    pages[p] = shell(
      p,
      sources[i].meta,
      body,
      sources.map(s => s.meta)
    );
    ids[p] = new Set([...pages[p].matchAll(/ id="([^"]+)"/g)].map(m => m[1]));
  }
  for (const p of PAGES) {
    for (const [, page, to] of pages[p].matchAll(/href="(?:(\w+)\.html|\.\/)?#([\w-]+)"/g))
      if (!ids[page || p]?.has(to)) throw new Error(`${p}: broken link to ${page || p}#${to}`);
    const file = join(OUT, p + '.html');
    if (existsSync(file) && readFileSync(file, 'utf8') === pages[p]) continue;
    stale.push(p);
    if (!check) writeFileSync(file, pages[p]);
  }
  stop();
  if (check && stale.length) throw new Error(`out of date: ${stale.join(', ')}. Run node scripts/docs.mjs`);
  console.log(stale.length ? `wrote ${stale.join(', ')}` : 'docs up to date');
};
if (process.argv[1] === fileURLToPath(import.meta.url))
  main().catch(e => {
    stop();
    console.error(e.message);
    process.exit(1);
  });
