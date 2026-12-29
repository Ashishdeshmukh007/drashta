// Excel files with a password. By Microsoft's published rules (MS-OFFCRYPTO, MS-XLS) the password is stirred many thousand times into a key,
// and the key opens the workbook inside. PDF files are opened by pdf.js itself.
// Gives back the plain file, or null when the password does not fit. An unknown kind of lock is an error with the word “encryption” in it.
const openExcel = (() => {
  const le32 = n => Uint8Array.of(n, n >>> 8, n >>> 16, n >>> 24);
  const join = (...parts) => {
    const all = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
    let at = 0;
    for (const p of parts) {
      all.set(p, at);
      at += p.length;
    }
    return all;
  };
  const wide = text => Uint8Array.from({ length: text.length * 2 }, (_, i) => text.charCodeAt(i >> 1) >> ((i % 2) * 8));
  const from64 = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));
  const begins = (all, part) => part.every((b, i) => b === all[i]);
  const digest = async (name, ...parts) => new Uint8Array(await crypto.subtle.digest(name, join(...parts)));
  const unknownLock = () => new Error('unknown encryption');
  const view = bytes => new DataView(bytes.buffer, bytes.byteOffset, bytes.length);

  // The stirring: hash = H(number, hash), again and again. The web's own hash answers through a queue. 100,000 times that is 5 seconds on
  // a new Mac and 40 on an old one, so the two usual hashes are worked out right here, by their standard (FIPS 180-4).
  const swap = n => (n << 24) | ((n << 8) & 0xff0000) | ((n >>> 8) & 0xff00) | (n >>> 24);
  const w = new Int32Array(160);
  function sha1(s, n) {
    w[0] = swap(n);
    w.set(s, 1);
    w[6] = 1 << 31;
    w.fill(0, 7, 15);
    w[15] = 24 * 8;
    for (let t = 16; t < 80; t++) {
      const x = w[t - 3] ^ w[t - 8] ^ w[t - 14] ^ w[t - 16];
      w[t] = (x << 1) | (x >>> 31);
    }
    const from = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0];
    let [a, b, c, d, e] = from;
    for (let t = 0; t < 80; t++) {
      const mix =
          t < 20
            ? ((b & c) | (~b & d)) + 0x5a827999
            : t < 40
              ? (b ^ c ^ d) + 0x6ed9eba1
              : t < 60
                ? ((b & c) | (b & d) | (c & d)) + 0x8f1bbcdc
                : (b ^ c ^ d) + 0xca62c1d6,
        x = (((a << 5) | (a >>> 27)) + mix + e + w[t]) | 0;
      e = d;
      d = c;
      c = (b << 30) | (b >>> 2);
      b = a;
      a = x;
    }
    [a, b, c, d, e].forEach((x, i) => {
      s[i] = x + from[i];
    });
  }
  // SHA-512 counts in 64 bits. Here every number is two halves, the high one first.
  const over = low => Math.floor(low / 2 ** 32);
  // Its constants are the binary places of the roots of the first primes.
  const places = (count, root) => {
    const primes = [],
      all = [];
    for (let n = 2; primes.length < count; n++) if (primes.every(p => n % p)) primes.push(n);
    for (const p of primes) {
      let x = 1n << 70n; // Newton's way to the whole root, from above
      for (let y = x - 1n; y < x; y = ((root - 1n) * x + (BigInt(p) << (64n * root)) / x ** (root - 1n)) / root) x = y;
      all.push(Number((x >> 32n) & 0xffffffffn), Number(x & 0xffffffffn));
    }
    return Int32Array.from(all);
  };
  const FROM = places(8, 2n),
    K = places(80, 3n);
  function sha512(s, n) {
    w[0] = swap(n);
    w.set(s, 1);
    w[17] = 1 << 31;
    w.fill(0, 18, 31);
    w[31] = 68 * 8;
    for (let t = 32; t < 160; t += 2) {
      const xh = w[t - 30],
        xl = w[t - 29],
        yh = w[t - 4],
        yl = w[t - 3],
        low =
          ((((xl >>> 1) | (xh << 31)) ^ ((xl >>> 8) | (xh << 24)) ^ ((xl >>> 7) | (xh << 25))) >>> 0) +
          ((((yl >>> 19) | (yh << 13)) ^ ((yh >>> 29) | (yl << 3)) ^ ((yl >>> 6) | (yh << 26))) >>> 0) +
          (w[t - 13] >>> 0) +
          (w[t - 31] >>> 0);
      w[t + 1] = low;
      w[t] =
        (((xh >>> 1) | (xl << 31)) ^ ((xh >>> 8) | (xl << 24)) ^ (xh >>> 7)) +
        (((yh >>> 19) | (yl << 13)) ^ ((yl >>> 29) | (yh << 3)) ^ (yh >>> 6)) +
        w[t - 14] +
        w[t - 32] +
        over(low);
    }
    let [ah, al, bh, bl, ch, cl, dh, dl, eh, el, fh, fl, gh, gl, hh, hl] = FROM;
    for (let t = 0; t < 160; t += 2) {
      const one =
          ((((el >>> 14) | (eh << 18)) ^ ((el >>> 18) | (eh << 14)) ^ ((eh >>> 9) | (el << 23))) >>> 0) +
          (((el & fl) ^ (~el & gl)) >>> 0) +
          (hl >>> 0) +
          (K[t + 1] >>> 0) +
          (w[t + 1] >>> 0),
        oneHigh =
          ((((eh >>> 14) | (el << 18)) ^ ((eh >>> 18) | (el << 14)) ^ ((el >>> 9) | (eh << 23))) +
            ((eh & fh) ^ (~eh & gh)) +
            hh +
            K[t] +
            w[t] +
            over(one)) |
          0,
        two =
          ((((al >>> 28) | (ah << 4)) ^ ((ah >>> 2) | (al << 30)) ^ ((ah >>> 7) | (al << 25))) >>> 0) +
          (((al & bl) ^ (al & cl) ^ (bl & cl)) >>> 0),
        twoHigh =
          ((((ah >>> 28) | (al << 4)) ^ ((al >>> 2) | (ah << 30)) ^ ((al >>> 7) | (ah << 25))) +
            ((ah & bh) ^ (ah & ch) ^ (bh & ch)) +
            over(two)) |
          0,
        e = (dl >>> 0) + (one >>> 0),
        a = (one >>> 0) + (two >>> 0);
      hh = gh;
      hl = gl;
      gh = fh;
      gl = fl;
      fh = eh;
      fl = el;
      eh = (dh + oneHigh + over(e)) | 0;
      el = e | 0;
      dh = ch;
      dl = cl;
      ch = bh;
      cl = bl;
      bh = ah;
      bl = al;
      ah = (oneHigh + twoHigh + over(a)) | 0;
      al = a | 0;
    }
    [ah, al, bh, bl, ch, cl, dh, dl, eh, el, fh, fl, gh, gl, hh, hl].forEach((x, i, all) => {
      if (i % 2) return;
      const low = (all[i + 1] >>> 0) + (FROM[i + 1] >>> 0);
      s[i] = x + FROM[i] + over(low);
      s[i + 1] = low;
    });
  }
  async function stir(name, h, times) {
    if (!(times <= 1e7)) throw unknownLock(); // more is not allowed, and would never end
    const turn = { 'SHA-1': sha1, 'SHA-512': sha512 }[name];
    if (!turn) {
      for (let i = 0; i < times; i++) h = await digest(name, le32(i), h);
      return h;
    }
    const s = new Int32Array(h.length / 4),
      out = new Uint8Array(h.length);
    s.forEach((_, i) => {
      s[i] = view(h).getInt32(i * 4);
    });
    for (let i = 0; i < times; i++) {
      if (i % 20000 === 19999) await new Promise(r => setTimeout(r)); // the screen stays alive
      turn(s, i);
    }
    s.forEach((x, i) => view(out).setInt32(i * 4, x));
    return out;
  }

  // The web's AES expects padding at the end, which these files do not have. One more block, made with the same key, supplies it.
  const aes = bytes => crypto.subtle.importKey('raw', bytes, 'AES-CBC', false, ['encrypt', 'decrypt']);
  async function cbc(key, iv, data) {
    const end = new Uint8Array(
      await crypto.subtle.encrypt({ name: 'AES-CBC', iv: data.slice(-16) }, key, new Uint8Array(0)),
    );
    return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-CBC', iv }, key, join(data, end)));
  }
  // Every block on its own: the same thing with the chain taken out again.
  async function ecb(key, data) {
    const out = await cbc(key, new Uint8Array(16), data);
    for (let i = 16; i < out.length; i++) out[i] ^= data[i - 16];
    return out;
  }
  const whole = bytes => bytes.subarray(0, bytes.length - (bytes.length % 16));
  const sizeOf = pack => view(pack).getUint32(0, true); // a statement is never over 4 GB

  // Excel 2010 and later
  async function agile(info, pack, password) {
    const xml = new TextDecoder().decode(info.subarray(8)),
      part = name =>
        Object.fromEntries(
          [...(new RegExp(`<(?:\\w+:)?${name}\\s([^>]*)>`).exec(xml)?.[1] || '').matchAll(/(\w+)="([^"]*)"/g)].map(
            m => [m[1], m[2]],
          ),
        );
    const lock = part('encryptedKey'),
      body = part('keyData'),
      hashes = { SHA1: 'SHA-1', SHA256: 'SHA-256', SHA384: 'SHA-384', SHA512: 'SHA-512' },
      hash = hashes[lock.hashAlgorithm],
      bodyHash = hashes[body.hashAlgorithm];
    if (
      !hash ||
      !bodyHash ||
      [lock, body].some(x => x.cipherAlgorithm !== 'AES' || x.cipherChaining !== 'ChainingModeCBC')
    )
      throw unknownLock();
    const fit = (bytes, size) => {
      const out = new Uint8Array(size).fill(0x36);
      out.set(bytes.subarray(0, size));
      return out;
    };
    const salt = from64(lock.saltValue);
    const h = await stir(hash, await digest(hash, salt, wide(password)), +lock.spinCount);
    const open = async (purpose, value) =>
      cbc(
        await aes(fit(await digest(hash, h, Uint8Array.from(purpose)), lock.keyBits / 8)),
        fit(salt, 16),
        from64(value),
      );
    const probe = await open([0xfe, 0xa7, 0xd2, 0x76, 0x3b, 0x4b, 0x9e, 0x79], lock.encryptedVerifierHashInput),
      right = await open([0xd7, 0xaa, 0x0f, 0x6d, 0x30, 0x61, 0x34, 0x4e], lock.encryptedVerifierHashValue);
    if (!begins(right, await digest(hash, probe.subarray(0, +lock.saltSize)))) return null;
    const key = await aes(
        (await open([0x14, 0x6e, 0x0b, 0xe7, 0xab, 0xac, 0xd0, 0xd6], lock.encryptedKeyValue)).slice(
          0,
          body.keyBits / 8,
        ),
      ),
      bodySalt = from64(body.saltValue),
      out = [];
    for (let at = 8, n = 0; at + 16 <= pack.length; at += 4096, n++)
      out.push(await cbc(key, fit(await digest(bodyHash, bodySalt, le32(n)), 16), whole(pack.subarray(at, at + 4096))));
    return join(...out).subarray(0, sizeOf(pack));
  }

  // Excel 2007, and many programs that write its files
  async function standard(info, pack, password) {
    const v = view(info),
      at = 12 + v.getUint32(8, true),
      bits = v.getUint32(28, true) || 128;
    if (![0x660e, 0x660f, 0x6610].includes(v.getUint32(20, true))) throw unknownLock();
    const start = await digest('SHA-1', info.subarray(at + 4, at + 20), wide(password)),
      h = await digest('SHA-1', await stir('SHA-1', start, 50000), le32(0));
    const mix = n => {
      const block = new Uint8Array(64).fill(n);
      h.forEach((b, i) => {
        block[i] ^= b;
      });
      return digest('SHA-1', block);
    };
    const key = await aes(join(await mix(0x36), await mix(0x5c)).slice(0, bits / 8));
    const probe = await ecb(key, info.slice(at + 20, at + 36)),
      right = await ecb(key, info.slice(at + 40, at + 72));
    if (!begins(right, await digest('SHA-1', probe))) return null;
    return (await ecb(key, whole(pack.slice(8)))).subarray(0, sizeOf(pack));
  }

  // Excel 97 to 2003 (.xls). MD5 and RC4 are too weak for a new lock, so the web no longer has them; here they only open old files.
  const SINES = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) | 0),
    TURNS = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
  function md5(bytes) {
    const size = (((bytes.length + 8) >> 6) + 1) * 64,
      all = new Uint8Array(size),
      v = view(all),
      sum = [0x67452301, 0xefcdab89 | 0, 0x98badcfe | 0, 0x10325476];
    all.set(bytes);
    all[bytes.length] = 0x80;
    v.setUint32(size - 8, bytes.length * 8, true);
    for (let from = 0; from < size; from += 64) {
      let [a, b, c, d] = sum;
      for (let i = 0; i < 64; i++) {
        const r = i >> 4,
          f = [(b & c) | (~b & d), (d & b) | (~d & c), b ^ c ^ d, c ^ (b | ~d)][r],
          x = (a + f + SINES[i] + v.getInt32(from + ([i, 5 * i + 1, 3 * i + 5, 7 * i][r] % 16) * 4, true)) | 0,
          s = TURNS[r * 4 + (i % 4)];
        [a, d, c, b] = [d, c, b, (b + ((x << s) | (x >>> (32 - s)))) | 0];
      }
      [a, b, c, d].forEach((x, i) => {
        sum[i] = (sum[i] + x) | 0;
      });
    }
    return join(...sum.map(le32));
  }
  function rc4(key, data) {
    const s = Uint8Array.from({ length: 256 }, (_, i) => i),
      swap = (i, j) => {
        const x = s[i];
        s[i] = s[j];
        s[j] = x;
      };
    for (let i = 0, j = 0; i < 256; i++) {
      j = (j + s[i] + key[i % key.length]) & 255;
      swap(i, j);
    }
    let i = 0,
      j = 0;
    return data.map(b => {
      i = (i + 1) & 255;
      j = (j + s[i]) & 255;
      swap(i, j);
      return b ^ s[(s[i] + s[j]) & 255];
    });
  }
  const PLAIN = [0x809, 0x2f, 0xe1, 0x138, 0x194, 0x195, 0x196]; // records Excel never scrambles
  async function old(book, password) {
    const v = view(book),
      records = [];
    for (let at = 0; at + 4 <= book.length; at += 4 + v.getUint16(at + 2, true))
      records.push([v.getUint16(at, true), at + 4, Math.min(at + 4 + v.getUint16(at + 2, true), book.length)]);
    const at = records.find(r => r[0] === 0x2f)?.[1];
    if (!at || v.getUint16(at, true) !== 1) throw unknownLock();
    let keyOf,
      sum = async bytes => md5(bytes),
      salt,
      check;
    if (v.getUint16(at + 2, true) === 1) {
      salt = book.subarray(at + 6, at + 22);
      check = book.subarray(at + 22, at + 54);
      const short = md5(wide(password)).subarray(0, 5),
        mixed = md5(join(...Array(16).fill([short, salt]).flat())).subarray(0, 5);
      keyOf = n => md5(join(mixed, le32(n)));
    } else {
      const head = at + 14,
        tail = head + v.getUint32(at + 10, true),
        bits = v.getUint32(head + 16, true) || 40;
      if (v.getUint32(head + 8, true) !== 0x6801) throw unknownLock();
      salt = book.subarray(tail + 4, tail + 20);
      check = join(book.subarray(tail + 20, tail + 36), book.subarray(tail + 40, tail + 60));
      sum = bytes => digest('SHA-1', bytes);
      const h = await digest('SHA-1', salt, wide(password));
      keyOf = async n => {
        const k = (await digest('SHA-1', h, le32(n))).slice(0, bits / 8);
        return bits === 40 ? join(k, new Uint8Array(11)) : k;
      };
    }
    const seen = rc4(await keyOf(0), check);
    if (!begins(seen.subarray(16), await sum(seen.slice(0, 16)))) return null;
    const clear = new Uint8Array(book.length),
      out = book.slice(); // a new key every 1024 letters, counted over everything
    for (let n = 0; n * 1024 < book.length; n++)
      clear.set(rc4(await keyOf(n), book.subarray(n * 1024, n * 1024 + 1024)), n * 1024);
    for (const [id, from, to] of records) {
      const start = from + (id === 0x85 ? 4 : 0); // where a sheet begins stays readable
      if (!PLAIN.includes(id)) out.set(clear.subarray(start, to), start);
      if (id === 0x2f) out.fill(0, from - 4, from - 2); // no longer says that it is locked
    }
    return out;
  }

  const open = async (bytes, password) => {
    const box = XLSX.CFB.read(bytes, { type: 'array' }),
      piece = name => {
        const p = XLSX.CFB.find(box, name);
        return p && Uint8Array.from(p.content);
      };
    const info = piece('/EncryptionInfo'),
      pack = piece('/EncryptedPackage');
    if (info && pack)
      return info[0] === 4 && info[2] === 4
        ? agile(info, pack, password)
        : info[2] === 2
          ? standard(info, pack, password)
          : Promise.reject(unknownLock());
    const name = piece('/Workbook') ? '/Workbook' : '/Book',
      plain = await old(piece(name), password);
    if (!plain) return null;
    XLSX.CFB.find(box, name).content = plain;
    return new Uint8Array(XLSX.CFB.write(box, { type: 'array' }));
  };
  return Object.assign(open, { stir }); // stir only for the tests
})();

if (typeof module !== 'undefined') module.exports = { openExcel };
