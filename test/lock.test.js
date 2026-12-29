// The lock, checked without a screen. Run all checks with: node --test
const { test } = require('node:test'),
  assert = require('node:assert'),
  { readFileSync } = require('node:fs');
const LO = require('../src/lock.js'),
  { lids } = require('../src/eye.js');

test('scrambled text comes back only with the right key, the right name and every letter in place', async () => {
  const key = await LO.aesKey(LO.random(32)),
    other = await LO.aesKey(LO.random(32)),
    text = 'Rent ₹18,000, द्रष्टा, €1.234,56';
  const shut = await LO.seal(key, LO.utf(text), 'one');
  assert.ok(!Buffer.from(shut, 'base64').toString('latin1').includes('Rent'));
  assert.equal(new TextDecoder().decode(await LO.unseal(key, shut, 'one')), text);
  assert.equal(await LO.unseal(other, shut, 'one'), null);
  assert.equal(await LO.unseal(key, shut, 'two'), null);
  for (let i = 0; i < shut.length - 4; i++)
    assert.equal(
      await LO.unseal(key, shut.slice(0, i) + (shut[i] === 'A' ? 'B' : 'A') + shut.slice(i + 1), 'one'),
      null,
      `letter ${i}`,
    );
  assert.equal(await LO.unseal(key, 'not scrambled at all', 'one'), null);
  assert.notEqual(shut, await LO.seal(key, LO.utf(text), 'one')); // never the same twice, so nobody can compare
});

test('a very large text survives', async () => {
  const key = await LO.aesKey(LO.random(32)),
    text = 'Groceries ₹1,234 | '.repeat(200000);
  assert.equal(new TextDecoder().decode(await LO.unseal(key, await LO.seal(key, LO.utf(text), 'big'), 'big')), text);
});

test('the PIN and the paper code open the same key, and nothing else does', async () => {
  const raw = LO.random(32),
    code = LO.newCode();
  const [pin, paper] = await Promise.all([
    LO.slotFor('481592', raw, 'pin'),
    LO.slotFor(LO.plainCode(code), raw, 'code'),
  ]);
  assert.deepEqual(await LO.openSlot(pin, '481592', 'pin'), raw);
  assert.deepEqual(await LO.openSlot(paper, LO.plainCode(` ${code.toLowerCase().replaceAll('-', ' ')} `), 'code'), raw);
  assert.equal(await LO.openSlot(pin, '481593', 'pin'), null);
  assert.equal(await LO.openSlot(pin, '481592', 'code'), null);
  assert.equal(await LO.openSlot(paper, '481592', 'code'), null);
  assert.ok(!JSON.stringify([pin, paper]).includes('481592') && !JSON.stringify([pin, paper]).includes(LO.toText(raw)));
});

test('on a Mac the PIN opens nothing without the security chip of that Mac', async t => {
  const raw = LO.random(32),
    kept = new Map(),
    chip = answer => {
      globalThis.DRASHTA = { chip: true };
      globalThis.webkit = { messageHandlers: { drashta: { postMessage: async m => answer(m) } } };
    };
  t.after(() => {
    delete globalThis.DRASHTA;
    delete globalThis.webkit;
  });
  const good = m => {
    if (m.what === 'tie') return kept.set('blob' + kept.size, m.key) && 'blob' + (kept.size - 1);
    if (!kept.has(m.blob)) throw new Error('gone');
    return kept.get(m.blob);
  };
  chip(good);
  const slot = await LO.pinSlot('481592', raw);
  assert.deepEqual(Object.keys(slot), ['salt', 'chip'], 'what the PIN can be tried on is not in the file');
  assert.deepEqual(await LO.openPin(slot, '481592'), raw);
  assert.equal(await LO.openPin(slot, '481593'), null);
  // A lock from before the chip was used moves over as it is. Nobody has to type the PIN for it.
  const older = await LO.slotFor('481592', raw, 'pin'),
    moved = await LO.tied(older);
  assert.deepEqual(Object.keys(moved), ['salt', 'chip']);
  assert.deepEqual(await LO.openPin(moved, '481592'), raw);
  assert.equal(await LO.tied(moved), moved, 'once is enough');
  kept.clear(); // the file is on another Mac now
  assert.equal(await LO.openPin(slot, '481592'), undefined);
  // A chip that fails, or gives back something else, is not trusted: the PIN then works as without one.
  for (const bad of [() => Promise.reject(new Error('no')), m => (m.what === 'tie' ? 'blob' : 'something else')]) {
    chip(bad);
    const plain = await LO.pinSlot('481592', raw);
    assert.deepEqual(Object.keys(plain), ['salt', 'key']);
    assert.deepEqual(await LO.openPin(plain, '481592'), raw);
    assert.equal(await LO.tied(older), older);
  }
  globalThis.DRASHTA = { chip: false };
  assert.deepEqual(Object.keys(await LO.pinSlot('481592', raw)), ['salt', 'key']);
});

test('easy PINs are refused, others are not', () => {
  for (const pin of [
    '000000',
    '777777',
    '121212',
    '123123',
    '123456',
    '456789',
    '567890',
    '789012',
    '654321',
    '321098',
    '112233',
    '147258',
    '159753',
  ])
    assert.ok(LO.weakPin(pin), pin);
  for (const pin of ['481592', '602847', '190384', '110022', '123457']) assert.ok(!LO.weakPin(pin), pin);
});

test('wrong tries cost more and more time', () => {
  assert.deepEqual(
    [1, 4, 5, 6, 7, 8, 30].map(n => LO.waitAfter(n) / 60000),
    [0, 0, 1, 5, 15, 60, 60],
  );
});

test('a paper code is easy to copy by hand and never repeats', () => {
  const codes = Array.from({ length: 500 }, LO.newCode);
  for (const c of codes) assert.match(c, /^([2-9ACDEFHJ-NPRTUWXY]{4}-){3}[2-9ACDEFHJ-NPRTUWXY]{4}$/);
  assert.ok(!/[01OQISGBVZ]/.test(codes.join('')));
  assert.equal(new Set(codes).size, 500);
});

test('the open eye is exactly the logo', () => {
  assert.ok(readFileSync(__dirname + '/../src/index.html', 'utf8').includes(lids(1)));
});
