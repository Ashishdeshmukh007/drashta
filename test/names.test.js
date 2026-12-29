// A name that is used but declared nowhere breaks a whole page, and of two functions with one name only the last one works. No other test opens the pages.
// This one reads the code like a browser does.
const test = require('node:test');
const assert = require('node:assert');
const { spawnSync } = require('node:child_process');
const { readdirSync, readFileSync } = require('node:fs');
const SRC = `${__dirname}/../src`;

// Runs in a second Node, because the parser inside Node is only handed out there.
function check(dir) {
  const { readFileSync } = require('fs'),
    acorn = require('internal/deps/acorn/acorn/dist/acorn'),
    walk = require('internal/deps/acorn/acorn-walk/dist/walk');
  const files = [...readFileSync(dir + '/index.html', 'utf8').matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
  const known = new Set([
    ...Object.getOwnPropertyNames(globalThis),
    ...(
      'window document location localStorage alert confirm prompt scrollTo innerWidth innerHeight scrollX scrollY matchMedia addEventListener requestAnimationFrame getComputedStyle ' +
      'FileReader Image DataTransfer NodeFilter createImageBitmap OffscreenCanvas print module require arguments Worker onmessage postMessage TesseractCore XLSX pdfjsLib OCR_CORE OCR_WORDS AudioContext SAMPLE'
    ).split(' '),
  ]);
  const names = p =>
    !p
      ? []
      : p.type === 'Identifier'
        ? [p.name]
        : p.type === 'ObjectPattern'
          ? p.properties.flatMap(q => names(q.value || q.argument))
          : p.type === 'ArrayPattern'
            ? p.elements.flatMap(names)
            : p.type === 'AssignmentPattern'
              ? names(p.left)
              : p.type === 'RestElement'
                ? names(p.argument)
                : [];
  const shared = new Set(),
    uses = [],
    twice = [];
  files.forEach(f => {
    const tree = acorn.parse(readFileSync(`${dir}/${f}`, 'utf8'), { ecmaVersion: 'latest', locations: true }),
      own = new Map();
    const add = (n, l) => {
      if (!own.has(n)) own.set(n, new Set());
      l.forEach(x => own.get(n).add(x));
    };
    const top = x => {
      if (shared.has(x)) twice.push([x, `${f} and another file`]);
      shared.add(x);
    };
    tree.body.forEach(n => {
      (n.declarations || []).forEach(d => names(d.id).forEach(top));
      if (n.id) top(n.id.name);
    });
    walk.fullAncestor(tree, (n, _, up) => {
      const inside =
        [...up].reverse().find(a => a !== n && /Function|Block|Program|For|Catch|Switch/.test(a.type)) || tree;
      if (n.type === 'VariableDeclaration') n.declarations.forEach(d => add(inside, names(d.id)));
      if (/Function/.test(n.type)) {
        add(n, n.params.flatMap(names));
        if (n.id) add(inside, [n.id.name]);
      }
      if (n.type === 'CatchClause') add(n, names(n.param));
    });
    walk.fullAncestor(tree, (n, _, up) => {
      if (n.type === 'Identifier' && !up.some(a => own.get(a)?.has(n.name)))
        uses.push([n.name, `${f}:${n.loc.start.line}`]);
    });
  });
  console.log(
    files.length +
      ' files. ' +
      [...twice, ...uses.filter(([n]) => !shared.has(n) && !known.has(n))].map(u => u.join(' in ')).join(', '),
  );
}

test('the app brings no made-up data: the example family is only in the test copy', () => {
  const page = readFileSync(`${SRC}/index.html`, 'utf8');
  assert.doesNotMatch(page, /sample/i);
  for (const [, file] of page.matchAll(/src="([a-z]+\.js)"/g))
    assert.doesNotMatch(readFileSync(`${SRC}/${file}`, 'utf8'), /Amit|Kavya|Orion/, file);
});

test('the screens hold no way to go online, and the page forbids it', () => {
  assert.match(
    readFileSync(`${SRC}/index.html`, 'utf8'),
    /content="default-src 'none';[^"]*connect-src 'none'; form-action 'none'/,
  );
  for (const file of readdirSync(SRC).filter(f => /\.(js|css|html)$/.test(f))) {
    const text = readFileSync(`${SRC}/${file}`, 'utf8').replace(
      /http:\/\/(www\.w3\.org|schemas\.openxmlformats\.org)\//g,
      '',
    ); // names of file formats, not places
    assert.doesNotMatch(
      text,
      /(https?|wss?):\/\/|preconnect|prefetch|sendBeacon|\bfetch\(|XMLHttpRequest|WebSocket|EventSource|RTCPeer/,
      file,
    );
  }
});

test('every name used on the page exists, and only once', t => {
  const r = spawnSync(process.execPath, ['--expose-internals', '-e', `(${check})(${JSON.stringify(SRC)})`], {
    encoding: 'utf8',
  });
  if (/Cannot find module 'internal/.test(r.stderr))
    return t.skip('this version of Node keeps its parser somewhere else');
  assert.match(r.stdout, /^\d+ files\. \n$/, r.stdout + r.stderr);
});

// Two pages that use one id write into each other: the money report once landed inside the card with the ready-made sheets.
test('no two files put the same id on the page', () => {
  const alone = ['results', 'doortitle']; // One screen at a time: the part of a tool that is drawn again, and the title of the welcome or the lock window.
  const seen = new Map();
  readdirSync(SRC)
    .filter(f => f.endsWith('.js') || f === 'index.html')
    .forEach(f =>
      [...readFileSync(`${SRC}/${f}`, 'utf8').matchAll(/\bid="([\w-]+)"/g)].forEach(([, id]) =>
        seen.set(id, (seen.get(id) || new Set()).add(f)),
      ),
    );
  assert.ok(seen.size > 30, 'the ids were not found');
  assert.deepEqual(
    [...seen]
      .filter(([id, files]) => files.size > 1 && !alone.includes(id))
      .map(([id, files]) => `${id}: ${[...files]}`),
    [],
  );
});

// All pages share one style sheet. A style of the printed report once put the tagline of the welcome screen into a white label.
test('no style of the printed report reaches another page', () => {
  const css = readFileSync(SRC + '/styles.css', 'utf8'),
    from = css.indexOf('/* ---- the printed report');
  assert.ok(from > 0, 'the report has no part of its own in styles.css any more');
  const flat = css
    .slice(from)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/@media[^{]*\{((?:[^{}]*\{[^}]*\})*)[^{}]*\}/g, '$1');
  const loose = [...flat.matchAll(/([^{}]+)\{[^}]*\}/g)]
    .flatMap(m => m[1].split(','))
    .map(s => s.trim())
    .filter(s => s && !/\.(sheets?|leaf|maker)\b/.test(s));
  const words = f =>
    new Set(
      (readFileSync(`${SRC}/${f}`, 'utf8').match(/class="[^>]*|class(?:List|Name)[^;]*/g) || [])
        .join(' ')
        .split(/[^\w-]+/),
    );
  const others = readdirSync(SRC)
    .filter(f => (f.endsWith('.js') && f !== 'paper.js') || f === 'index.html')
    .map(f => [f, words(f)]);
  assert.ok(loose.length > 60, 'the styles were not found');
  assert.deepEqual(
    loose.flatMap(s => {
      const names = [...s.matchAll(/\.([a-zA-Z][\w-]*)/g)].map(m => m[1]);
      return names.length
        ? others.filter(([, w]) => names.every(n => w.has(n))).map(([f]) => `${s} in ${f}`)
        : [`${s} has no name of its own`];
    }),
    [],
  );
});
