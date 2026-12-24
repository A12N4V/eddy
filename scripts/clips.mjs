// Records the documentation's animations from the app, light and dark, as animated WebP in app/docs/img.
// CHROME=<headless Chrome or Chromium> node scripts/clips.mjs [name …]     needs img2webp
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { APP, OUT, SHOTS, page } from './stage.mjs';

const { CHROME } = process.env,
  args = process.argv.slice(2);
if (!CHROME) throw new Error('set CHROME to a headless Chrome or Chromium');

const WIDE = 960, // widest recording, in pixels
  FRAMES = 30,
  TICK = 90, // ms a frame stays up
  HOLD = 1600; // ms the last frame stays up

// where something is on the page: a node's port or body, or the first element with this text
const at = {
  node: (name, dx = 0.5, dy = 0.5) =>
    `(()=>{const n=E.doc.nodes.find(n=>n.props.name==='${name}'||n.type==='${name}'),r=document.querySelector('canvas').getBoundingClientRect(),p=E.view.toScreen(n.x+n.w*${dx},n.y+n.h*${dy});return[p[0]+r.left,p[1]+r.top]})()`,
  el: (sel, i = 0) =>
    `(()=>{const e=document.querySelectorAll(${JSON.stringify(sel)})[${i}];e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();return[r.left+Math.min(r.width/2,60),r.top+r.height/2]})()`
};
const EMPTY = { title: 'New model', nodes: [], links: [], sim: { dt: 0.05, method: 'rk4', speed: 1 } };

// recordings of the hands at work. `run` is how many simulation steps pass per frame.
const SCENES = {
  'do-build': {
    doc: EMPTY,
    bare: true,
    size: [900, 500],
    run: 2,
    js: 'E.cam.x=0;E.cam.y=0;E.cam.z=1;E.view.fit=()=>{};',
    async play(s) {
      await s.move([150, 120]);
      await s.dbl();
      await s.type('stock');
      await s.key('Enter');
      await s.hold(3);
      await s.drag(at.node('stock', 1, 0.5), [430, 130]);
      await s.type('graph');
      await s.key('Enter');
      await s.move([800, 440]);
      await s.hold(8);
    }
  },
  'do-slide': {
    tpl: 'Goal seeking with delay',
    bare: true,
    size: [1000, 420],
    run: 90,
    async play(s) {
      await s.hold(14);
      await s.drag(at.node('w', 0.06, 0.78), at.node('w', 0.96, 0.78));
      await s.key('R');
      await s.hold(22);
    }
  },
  'do-loops': {
    doc: SHOTS['t-adoption'].doc,
    size: [1000, 560],
    run: 4,
    js: 'E.sel.clear();E.ui.showSide(true);',
    async play(s) {
      for (const i of [0, 1, 0, 1]) {
        await s.move(at.el('.lp', i));
        await s.click();
        await s.hold(6);
      }
    }
  },
  'do-sub': {
    tpl: 'Supply chain from one submodel',
    bare: true,
    size: [1000, 520],
    run: 6,
    async play(s) {
      await s.move(at.node('sub', 0.5, 0.6));
      await s.hold(3);
      await s.dbl();
      await s.hold(14);
    }
  }
};

const CURSOR =
  'const c=document.createElement(\'div\');c.id=\'hand\';c.innerHTML=\'<svg width="22" height="22" viewBox="0 0 22 22"><circle r="9" cx="4" cy="3" fill="#e69f00" opacity="0"/><path d="M4 3l13 7-6 1.6L8 18z" fill="#fff" stroke="#000" stroke-width="1.4"/></svg>\';c.style.cssText=\'position:fixed;z-index:99999;left:-4px;top:-3px;pointer-events:none;overflow:visible\';c.firstChild.style.overflow=\'visible\';document.body.append(c);';

const tmp = mkdtempSync(join(tmpdir(), 'eddy-clips-')),
  chrome = spawn(
    CHROME,
    [
      '--remote-debugging-port=0',
      '--user-data-dir=' + tmp,
      '--disable-gpu',
      '--hide-scrollbars',
      '--allow-file-access-from-files',
      'about:blank'
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] }
  );
try {
  const root = await new Promise((ok, no) => {
    let log = '';
    chrome.stderr.on('data', d => {
      log += d;
      const m = log.match(/ws:\/\/([^/\s]+)\//);
      if (m) ok('http://' + m[1]);
    });
    chrome.on('exit', () => no(new Error('the browser stopped: ' + log.slice(-300))));
  });
  const tab = (await (await fetch(root + '/json')).json()).find(t => t.type === 'page'),
    ws = new WebSocket(tab.webSocketDebuggerUrl),
    waiting = new Map();
  await new Promise(ok => (ws.onopen = ok));
  let id = 0;
  ws.onmessage = e => {
    const m = JSON.parse(e.data),
      w = waiting.get(m.id);
    if (!w) return;
    waiting.delete(m.id);
    m.error ? w[1](new Error(m.error.message)) : w[0](m.result);
  };
  const send = (method, params = {}) =>
    new Promise((ok, no) => {
      waiting.set(++id, [ok, no]);
      ws.send(JSON.stringify({ id, method, params }));
    });
  const js = async expression => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };

  const record = async (name, s, dark) => {
    const scene = !!s.play,
      total = s.steps || 900,
      each = scene ? s.run : Math.ceil(total / FRAMES);
    // the page starts at time 0 and moves only when a frame is taken
    const extra = `window.__go=E.simStep;E.simStep=()=>{};${scene ? CURSOR : ''}window.__ready=1;`;
    const html = join(tmp, 'p.html');
    writeFileSync(html, page({ ...s, steps: scene ? s.steps || 1 : 1 }, dark, extra));
    await send('Emulation.setDeviceMetricsOverride', {
      width: s.size[0],
      height: s.size[1],
      deviceScaleFactor: Math.min(1.5, WIDE / s.size[0]),
      mobile: false
    });
    await send('Page.navigate', { url: 'file://' + html });
    for (let i = 0; !(await js('window.__ready===1').catch(() => 0)); i++) {
      if (i > 200) throw new Error(name + ': the page did not load');
      await new Promise(r => setTimeout(r, 50));
    }
    const files = [];
    const frame = async () => {
      await js(
        `(async()=>{for(let i=0;i<${each};i++)__go(1/60);E.ui.sync();for(let i=0;i<2;i++)await new Promise(requestAnimationFrame)})()`
      );
      const f = join(tmp, `f${files.length}.png`);
      writeFileSync(f, Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
      files.push(f);
    };
    if (scene) {
      let pos = [s.size[0] * 0.6, s.size[1] * 0.8];
      const mouse = (type, more = {}) =>
        send('Input.dispatchMouseEvent', {
          type,
          x: pos[0],
          y: pos[1],
          button: type === 'mouseMoved' && !more.buttons ? 'none' : 'left',
          ...more
        });
      const press = on => js(`document.querySelector('#hand circle').setAttribute('opacity',${on ? 0.55 : 0})`);
      const place = () => js(`document.querySelector('#hand').style.transform='translate(${pos[0]}px,${pos[1]}px)'`);
      const glide = async (to, n, held) => {
        const goal = typeof to === 'string' ? await js(to) : to,
          from = pos;
        for (let i = 1; i <= n; i++) {
          const k = i / n,
            e = k * k * (3 - 2 * k);
          pos = from.map((v, j) => v + (goal[j] - v) * e);
          await mouse('mouseMoved', held ? { buttons: 1 } : {});
          await place();
          await frame();
        }
      };
      const hand = {
        hold: async n => {
          while (n--) await frame();
        },
        move: to => glide(to, 6),
        async click(count = 1) {
          await press(true);
          for (let c = 1; c <= count; c++) {
            await mouse('mousePressed', { clickCount: c, buttons: 1 });
            await mouse('mouseReleased', { clickCount: c });
          }
          await frame();
          await press(false);
          await frame();
        },
        dbl: () => hand.click(2),
        async drag(a, b) {
          await glide(a, 6);
          await press(true);
          await mouse('mousePressed', { clickCount: 1, buttons: 1 });
          await glide(b, 9, true);
          await mouse('mouseReleased', { clickCount: 1 });
          await press(false);
          await frame();
        },
        async type(text) {
          for (const c of text) {
            await send('Input.insertText', { text: c });
            await frame();
          }
        },
        async key(key) {
          const more =
            key === 'Enter'
              ? { windowsVirtualKeyCode: 13, text: '\r' }
              : { text: key, modifiers: key !== key.toLowerCase() ? 8 : 0 };
          await send('Input.dispatchKeyEvent', { type: 'keyDown', key, ...more });
          await send('Input.dispatchKeyEvent', { type: 'keyUp', key, ...more });
          await frame();
        }
      };
      await place();
      await s.play(hand);
    } else for (let i = 0; i < FRAMES; i++) await frame();
    const out = join(OUT, `${name}-clip${dark ? '-dark' : ''}.webp`),
      last = files.pop();
    // a model with nothing that moves keeps its still picture
    if (new Set([...files, last].map(f => readFileSync(f, 'base64'))).size < 2) {
      rmSync(out, { force: true });
      return 0;
    }
    if (scene)
      execFileSync('cwebp', ['-quiet', '-q', '82', last, '-o', join(OUT, name + (dark ? '-dark' : '') + '.webp')]);
    execFileSync(
      'img2webp',
      [
        '-loop',
        '0',
        '-lossy',
        '-q',
        '42',
        '-m',
        '4',
        '-d',
        String(TICK),
        ...files,
        '-d',
        String(HOLD),
        last,
        '-o',
        out
      ],
      { stdio: 'ignore' }
    );
    return Math.round(statSync(out).size / 1024);
  };

  const all = { ...SCENES };
  for (const [k, s] of Object.entries(SHOTS)) if (s.bare) all[k] = s;
  for (const [name, s] of Object.entries(all)) {
    if (args.length && !args.includes(name)) continue;
    console.log(name, await record(name, s, false), await record(name, s, true), 'KB');
  }
  ws.close();
} finally {
  chrome.removeAllListeners('exit');
  chrome.kill();
  await new Promise(r => setTimeout(r, 500));
  rmSync(tmp, { recursive: true, force: true, maxRetries: 5 });
}
