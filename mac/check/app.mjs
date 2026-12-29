// Drives the test copy of the app: runs a line in its page, presses keys and buttons, takes pictures. Each start has a data folder of its own.
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
export const PROJECT = import.meta.dirname.replace(/\/mac\/check$/, ''),
  OUT = tmpdir() + '/drashta-check',
  url = '',
  wait = ms => new Promise(r => setTimeout(r, ms));
export const FAMILY = readFileSync(PROJECT + '/samples/family.js', 'utf8')
  .replace(/^[^{]*/, '')
  .replace(/;\s*$/, ''); // the made-up family as saved data
// empty: true is the app exactly as everybody gets it. Without it the made-up family is in it, for full screens.
export async function start(width = 1440, _port, more = {}) {
  const folder = more.folder || mkdtempSync(tmpdir() + '/dr-');
  if (!more.folder) process.on('exit', () => rmSync(folder, { recursive: true, force: true }));
  const mac = spawn(OUT + '/Check.app/Contents/MacOS/Drashta', {
    env: { ...process.env, DRASHTA_FOLDER: folder, DRASHTA_WEB: more.empty ? 'web' : 'demo' },
  });
  let id = 0,
    rest = '';
  const waiting = new Map(),
    errors = [],
    requests = [],
    dialogs = [];
  mac.stdout.on('data', d => {
    rest += d;
    const lines = rest.split('\n');
    rest = lines.pop();
    lines.forEach(l => {
      if (l.startsWith('ANSWER ')) {
        const a = JSON.parse(l.slice(7));
        waiting.get(a.id)?.(a.value);
      } else if (l.startsWith('DIALOG ')) dialogs.push(l.slice(7));
    });
  });
  const gone = new Promise(r =>
    mac.on('exit', () => {
      waiting.forEach(f => f(null));
      r(true);
    }),
  );
  const ask = (what, extra = {}) =>
    new Promise(r => {
      waiting.set(++id, r);
      mac.stdin.write(JSON.stringify({ id, do: what, ...extra }) + '\n');
    });
  const ready = async () => {
    for (let i = 0; i < 100 && (await ask('loaded')) !== true; i++) await wait(50);
    await wait(60);
  };
  const run = async js => {
    const a = await ask('run', { js });
    if (!a) return undefined;
    if (a.bad) {
      errors.push('eval: ' + a.bad + ' in ' + js.slice(0, 80));
      return undefined;
    }
    const [v, seen] = JSON.parse(a.ok);
    if (seen.length) {
      errors.push(...seen);
      requests.push(...seen.filter(x => /^blocked: http/.test(x)).map(x => x.slice(9)));
    }
    return v ?? undefined;
  };
  // Waits for a line in the page, or a function here, to be true, however slow the Mac is. False when it never is.
  const until = async (js, ms = 20000) => {
    for (const end = Date.now() + ms; Date.now() < end; await wait(60))
      if (await (typeof js === 'function' ? js() : run(js))) return true;
    return false;
  };
  const size = (w, h) => ask('size', { w, h });
  const picture = async (path, box = {}) => {
    await ask('shot', { path, ...box });
    const w = box.w || (await run('innerWidth'));
    spawnSync('sips', ['--resampleWidth', String(Math.round(w)), path]);
  };
  await ready();
  await size(width, 900);
  await wait(150);
  const send = async (method, p = {}) => {
    if (method === 'Page.navigate' || method === 'Page.reload') {
      await ask('reload');
      await wait(80);
      await ready();
    }
    if (method === 'Page.captureScreenshot') {
      const path = `${tmpdir()}/shot-${process.pid}-${id}.png`;
      await picture(path, p.clip ? { x: p.clip.x, y: p.clip.y, w: p.clip.width, h: p.clip.height } : {});
      const data = readFileSync(path).toString('base64');
      rmSync(path);
      return { data };
    }
  };
  const shot = async (path, w = width) => {
    await size(w, 900);
    await wait(150);
    const h = await run('document.documentElement.scrollHeight');
    await size(w, h);
    await wait(500);
    await picture(path);
    await size(w, 900);
  };
  const snap = async (path, sel, w = width) => {
    await size(w, 900);
    await wait(120);
    const h = await run('document.documentElement.scrollHeight');
    await size(w, h);
    await wait(450);
    const r = await run(
      `(()=>{const r=document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}})()`,
    );
    await picture(path, r);
    await size(w, 900);
  };
  return {
    gone,
    send,
    run,
    until,
    files: paths => ask('files', { paths }),
    snap,
    shot,
    size,
    errors,
    requests,
    dialogs,
    ask,
    ready,
    picture,
    folder,
    stop: () => mac.kill(),
  };
}
