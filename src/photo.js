// Pictures (screenshots, photos, scanned pages) -> words with positions, which read.js then treats like a PDF page.
// The first half needs a browser; lettersToBoxes and boxesToItems are plain sums.

let ocr = null;
// Runs inside a background worker, so the window stays smooth while a picture is read.
function ocrHandler() {
  let api, core;
  onmessage = async ({ data }) => {
    try {
      if (data.words) {
        core = await TesseractCore({ print() {}, printErr() {} });
        Object.entries(data.words).forEach(([lang, bytes]) => core.FS.writeFile(`./${lang}.traineddata`, bytes));
        api = new core.TessBaseAPI();
        if (api.Init(null, Object.keys(data.words).join('+'), 1) === -1) throw new Error('init');
        return postMessage({ ready: true });
      }
      core.FS.writeFile('/input', data.image);
      if (api.SetImageFile(1, 0) === 1) throw new Error('image');
      if (data.level) {
        // a photo is rarely straight: measure the tilt first
        api.SetVariable('tessedit_pageseg_mode', '3');
        api.FindLines();
        return postMessage({ tilt: api.GetGradient() });
      }
      api.SetVariable('tessedit_pageseg_mode', '7'); // one line of text
      postMessage({
        words: data.boxes.map(([x, y, w, h]) => {
          api.SetRectangle(x, y, w, h);
          api.Recognize(null);
          const text = api.GetUTF8Text().trim(),
            sure = api.MeanTextConf();
          if ((text.match(/\d/g) || []).length < text.length / 2) return [text, sure];
          // Mostly digits: read it a second time with only digits allowed. Two different answers mean a person must look.
          api.SetVariable('tessedit_char_whitelist', '0123456789.,/-()+');
          api.SetRectangle(x, y, w, h);
          api.Recognize(null);
          const again = api.GetUTF8Text().trim();
          api.SetVariable('tessedit_char_whitelist', '');
          return [text, sure, again];
        }),
      });
    } catch (e) {
      postMessage({ error: String(e?.message || e) });
    }
  };
}

async function startOcr() {
  await lib('vendor/ocr.js');
  await lib('vendor/ocr-words.js');
  const source = URL.createObjectURL(new Blob([`(${OCR_CORE})();(${ocrHandler})();`], { type: 'text/javascript' })),
    words = {};
  for (const [lang, packed] of Object.entries(OCR_WORDS)) {
    const bytes = Uint8Array.from(atob(packed), c => c.charCodeAt(0));
    words[lang] = new Uint8Array(
      await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(),
    );
  }
  // A few readers share the page, so it takes a third of the time.
  const readers = Array.from({ length: Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) >> 1)) }, () => {
    const worker = new Worker(source),
      waiting = [];
    worker.onmessage = ({ data }) => {
      const [done, fail] = waiting.shift();
      if (data.error) fail(new Error(data.error));
      else done(data);
    };
    worker.onerror = () => waiting.splice(0).forEach(([, fail]) => fail(new Error('ocr')));
    return message =>
      new Promise((done, fail) => {
        waiting.push([done, fail]);
        worker.postMessage(message);
      });
  });
  await Promise.all(readers.map(send => send({ words })));
  URL.revokeObjectURL(source);
  return readers;
}

// Even light, dark letters on white.
function cleanPicture(source, width, height, scale) {
  const w = Math.round(width * scale),
    h = Math.round(height * scale);
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h }),
    c = canvas.getContext('2d', { willReadFrequently: true });
  c.fillStyle = '#fff';
  c.fillRect(0, 0, w, h);
  c.imageSmoothingQuality = 'high';
  c.drawImage(source, 0, 0, w, h);
  const small = Object.assign(document.createElement('canvas'), {
      width: Math.ceil(w / 32),
      height: Math.ceil(h / 32),
    }),
    s = small.getContext('2d', { willReadFrequently: true });
  s.imageSmoothingQuality = 'high';
  const image = c.getImageData(0, 0, w, h),
    px = image.data;
  let sum = 0;
  for (let i = 0; i < px.length; i += 400) sum += px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11;
  const night = sum / (px.length / 400) < 110;
  // The strongest colour counts, so green and red amounts come out as clearly as black ones.
  for (let i = 0; i < px.length; i += 4)
    px[i] =
      px[i + 1] =
      px[i + 2] =
        night ? 255 - Math.max(px[i], px[i + 1], px[i + 2]) : Math.min(px[i], px[i + 1], px[i + 2]);
  c.putImageData(image, 0, 0);
  // Divide by the blurred background: shadows and coloured panels turn white, letters stay.
  s.filter = 'blur(1px)';
  s.drawImage(canvas, 0, 0, small.width, small.height);
  const paper = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  Object.assign(paper.canvas, { width: w, height: h });
  paper.imageSmoothingQuality = 'high';
  paper.drawImage(small, 0, 0, w, h);
  const back = paper.getImageData(0, 0, w, h).data;
  for (let i = 0; i < px.length; i += 4)
    px[i] = px[i + 1] = px[i + 2] = Math.max(0, Math.min(255, (px[i] / Math.max(back[i], 40) - 0.25) * 390)); // paper goes fully white
  c.putImageData(image, 0, 0);
  return canvas;
}

// Calls back for every island of touching dark pixels. Letters are such islands.
function islands(canvas, visit) {
  const { width: w, height: h } = canvas,
    c = canvas.getContext('2d', { willReadFrequently: true }),
    image = c.getImageData(0, 0, w, h),
    px = image.data;
  const seen = new Uint8Array(w * h),
    list = new Int32Array(w * h);
  for (let start = 0; start < w * h; start++) {
    if (seen[start] || px[start * 4] >= 165) continue;
    let top = 1,
      n = 0,
      x0 = w,
      x1 = 0,
      y0 = h,
      y1 = 0;
    list[0] = start;
    seen[start] = 1;
    while (n < top) {
      const i = list[n++],
        x = i % w,
        y = (i - x) / w;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const j = i + dy * w + dx;
          if (x + dx >= 0 && x + dx < w && j >= 0 && j < w * h && !seen[j] && px[j * 4] < 165) {
            seen[j] = 1;
            list[top++] = j;
          }
        }
    }
    visit({ x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, n }, list, px);
  }
  return () => c.putImageData(image, 0, 0);
}

function letterHeight(canvas) {
  const tall = [];
  islands(canvas, o => {
    if (o.h > 4 && o.h < 150 && o.w > 2 && o.w < o.h * 2 && o.n < o.w * o.h * 0.85) tall.push(o.h);
  });
  return tall.sort((a, b) => a - b)[tall.length >> 1] || 20;
}

// Splits the page into letters, rupee signs (found by shape, because the reader takes them for a 2, 3 or 7) and rubbish: table lines, frames, icons.
// Only the letters stay on the picture.
function sortMarks(canvas) {
  const { width: w } = canvas,
    letters = [],
    rupees = [];
  const done = islands(canvas, (o, list, px) => {
    const rupee =
      o.h > 12 && o.h < 90 && o.w > o.h * 0.4 && o.w < o.h * 0.95 && o.n > o.w * o.h * 0.15 && isRupee(list, o, w);
    if (rupee) rupees.push(o);
    else if (o.h <= 90 && o.w <= 260 && !(o.w > 60 && o.h < 8) && !(o.h > 60 && o.w < 8)) return letters.push(o);
    // The grey edge around it goes too, but not the dark pixels of a neighbour.
    for (let k = 0; k < o.n; k++)
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) {
          const j = (list[k] + dy * w + dx) * 4;
          if (j >= 0 && j < px.length && px[j] >= 165) px[j] = px[j + 1] = px[j + 2] = 255;
        }
    for (let k = 0; k < o.n; k++) px.fill(255, list[k] * 4, list[k] * 4 + 3);
  });
  done();
  return { letters, rupees };
}

// Letters that stand next to each other on one line -> one box. A wide gap means the next column.
function lettersToBoxes(letters, size) {
  const big = letters.filter(o => o.h > size * 0.6 && o.h < size * 3.5).sort((a, b) => a.x - b.x),
    boxes = [];
  for (const o of big) {
    let best = null;
    for (const b of boxes) {
      const gap = o.x - (b.x + b.w),
        l = b.last,
        over = Math.min(l.y + l.h, o.y + o.h) - Math.max(l.y, o.y);
      if (
        gap < Math.max(l.h, o.h, size) * 0.95 &&
        gap > -size &&
        over > Math.min(l.h, o.h) * 0.5 &&
        (!best || gap < best.gap)
      )
        best = { b, gap };
    }
    if (best) grow(best.b, o);
    else boxes.push({ ...o, last: o, count: 1 });
  }
  // Dots, commas and dashes belong to the letters beside them; a plus or minus on its own stays on its own.
  for (const o of letters.filter(o => !big.includes(o))) {
    const b = boxes.find(
      b =>
        o.x > b.x - size * 0.7 &&
        o.x + o.w < b.x + b.w + size * 0.7 &&
        o.y + o.h > b.y - size * 0.3 &&
        o.y < b.y + b.h + size * 0.3,
    );
    if (b) grow(b, o, true);
    else if (o.w > size * 0.35 && o.w < size * 1.5) boxes.push({ ...o, last: o, count: 1 });
  }
  return boxes.map(({ x, y, w, h, count }) => ({ x, y, w, h, count }));
}
function grow(b, o, small) {
  const x1 = Math.max(b.x + b.w, o.x + o.w),
    y1 = Math.max(b.y + b.h, o.y + o.h);
  b.x = Math.min(b.x, o.x);
  b.y = Math.min(b.y, o.y);
  b.w = x1 - b.x;
  b.h = y1 - b.y;
  if (small) return;
  if (o.h > b.last.h * 0.6) b.last = o;
  b.count++;
}

const GW = 14,
  GH = 20;
let shapes = null;
// Share of ink in each cell of a small grid, with the average taken off, so two shapes can be compared by multiplying.
function gridOf(list, { x: x0, y: y0, w: bw, h: bh, n }, w) {
  const g = new Float32Array(GW * GH);
  for (let k = 0; k < n; k++) {
    const x = list[k] % w,
      y = (list[k] - x) / w;
    g[Math.min(GH - 1, Math.floor(((y - y0) / bh) * GH)) * GW + Math.min(GW - 1, Math.floor(((x - x0) / bw) * GW))]++;
  }
  const cell = Math.max(1, (bw * bh) / (GW * GH));
  let mean = 0,
    size = 0;
  for (let i = 0; i < g.length; i++) {
    g[i] = Math.min(1, g[i] / cell);
    mean += g[i] / g.length;
  }
  for (let i = 0; i < g.length; i++) {
    g[i] -= mean;
    size += g[i] * g[i];
  }
  size = Math.sqrt(size) || 1;
  for (let i = 0; i < g.length; i++) g[i] /= size;
  return g;
}
function drawnShapes() {
  const c = Object.assign(document.createElement('canvas'), { width: 90, height: 90 }).getContext('2d', {
    willReadFrequently: true,
  });
  return [
    'Arial',
    'bold Arial',
    'system-ui',
    '600 system-ui',
    'Roboto',
    '500 Roboto',
    'Helvetica Neue',
    'Verdana',
    'Times New Roman',
    'Noto Sans',
    'Kohinoor Devanagari',
  ].flatMap(font =>
    [...'₹2378RZTFPE5{?zS'].map(s => {
      c.fillStyle = '#fff';
      c.fillRect(0, 0, 90, 90);
      c.fillStyle = '#000';
      const [, weight = '', name] = font.match(/^(bold |\d+ )?(.*)$/);
      c.font = `${weight}48px "${name}"`.replace('"system-ui"', 'system-ui');
      c.fillText(s, 20, 65);
      const d = c.getImageData(0, 0, 90, 90).data,
        list = [];
      let x0 = 90,
        x1 = 0,
        y0 = 90,
        y1 = 0;
      for (let i = 0; i < 8100; i++)
        if (d[i * 4] < 128) {
          const x = i % 90,
            y = (i - x) / 90;
          list.push(i);
          x0 = Math.min(x0, x);
          x1 = Math.max(x1, x);
          y0 = Math.min(y0, y);
          y1 = Math.max(y1, y);
        }
      return { s, g: gridOf(list, { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, n: list.length }, 90) };
    }),
  );
}
function isRupee(list, o, w) {
  shapes ??= drawnShapes();
  const g = gridOf(list, o, w);
  let best = 0,
    name = '';
  for (const t of shapes) {
    let dot = 0;
    for (let i = 0; i < g.length; i++) dot += g[i] * t.g[i];
    if (dot > best) {
      best = dot;
      name = t.s;
    }
  }
  return name === '₹' && best > 0.62;
}

const LETTER = 24; // the reader is best with letters of about this many pixels, and worse with bigger ones
async function readPicture(source, width, height) {
  const first = Math.min(1, 3000 / Math.max(width, height));
  const scale = Math.min(
    (first * LETTER) / letterHeight(cleanPicture(source, width, height, first)),
    5000 / Math.max(width, height),
    4,
  );
  let canvas = cleanPicture(source, width, height, scale);
  const readers = await (ocr ??= startOcr().catch(e => {
    ocr = null;
    throw e;
  }));
  const bytes = async () =>
    new Uint8Array(await (await new Promise(done => canvas.toBlob(done, 'image/png'))).arrayBuffer());
  const { tilt } = await readers[0]({ image: await bytes(), level: true });
  if (Math.abs(tilt) >= 0.003 && Math.abs(tilt) < 0.3) {
    const flat = Object.assign(document.createElement('canvas'), { width: canvas.width, height: canvas.height }),
      c = flat.getContext('2d', { willReadFrequently: true });
    c.fillStyle = '#fff';
    c.fillRect(0, 0, flat.width, flat.height);
    c.translate(flat.width / 2, flat.height / 2);
    c.rotate(tilt);
    c.drawImage(canvas, -flat.width / 2, -flat.height / 2);
    canvas = flat;
  }
  const { letters, rupees } = sortMarks(canvas),
    boxes = lettersToBoxes(letters, LETTER);
  const image = await bytes(),
    words = [];
  await Promise.all(
    readers.map(async (send, n) => {
      const mine = boxes.map((b, i) => [b, i]).filter(([, i]) => i % readers.length === n);
      const got = await send({
        image,
        boxes: mine.map(([b]) => [
          Math.max(b.x - 6, 0),
          Math.max(b.y - 5, 0),
          Math.min(b.w + 12, canvas.width - b.x + 6),
          Math.min(b.h + 10, canvas.height - b.y + 5),
        ]),
      });
      mine.forEach(([, i], k) => {
        words[i] = got.words[k];
      });
    }),
  );
  return { items: boxesToItems(boxes, words, rupees), canvas, signs: rupees.length };
}

// Three witnesses for a number: two readings, and how many digit shapes stand in the box. Any quarrel lowers the trust (c) below 50.
const digits = s => s.replace(/\D/g, '');
function numberCheck([text, sure, again], count) {
  const s = text.replace(/\s+/g, ' ');
  if (again === undefined) return { s, c: sure };
  const tidy = t =>
    /^[(+-]?[\d., ]+\)?$/.test(t)
      ? t
          .replace(/ /g, '')
          .replace(/[.,](?=\d{3}(\D|$))/g, ',')
          .replace(/,(?=\d{1,2}\)?$)/, '.')
      : t; // rupees never have three decimals, so 20.000 is 20,000
  const shapes = t => digits(t).length + (t.match(/[()]/g) || []).length,
    only = /^[\d.,/()+ -]+$/.test(s),
    a = tidy(s),
    b = tidy(again.replace(/\s+/g, ' '));
  if (!only) return { s, c: sure };
  if (digits(a) === digits(b))
    return {
      s: a,
      c:
        shapes(a) === count || (Math.abs(shapes(a) - count) === 1 && /[/]/.test(a))
          ? Math.max(sure, 60)
          : Math.min(sure, 45),
    };
  return { s: shapes(b) === count && shapes(a) !== count ? b : a, c: Math.min(sure, 45) };
}
// Indian amounts group as 1,58,230. Another grouping in rupees means a digit was misread.
const oddCommas = s => {
  const n = s.replace(/[^\d,.]/g, '').split('.')[0];
  return n.includes(',') && !(RE.indian() ? /^\d{1,2}(,\d{2})*,\d{3}$|^\d{1,3},\d{3}$/ : /^\d{1,3}(,\d{3})+$/).test(n);
};

// Boxes with what was read in them -> the same shape as the words of a PDF page: letters 8 points high.
function boxesToItems(boxes, words, rupees) {
  const k = (8 / LETTER) * 0.75;
  return boxes
    .map((b, i) => ({
      ...numberCheck(words[i], b.count),
      x: b.x * k,
      x1: (b.x + b.w) * k,
      y: (b.y + b.h / 2) * k,
      h: 8,
      k,
      rupee: rupees.some(
        r =>
          r.x + r.w > b.x - LETTER && r.x < b.x + LETTER * 1.5 && Math.abs(r.y + r.h / 2 - b.y - b.h / 2) < LETTER / 2,
      ),
    }))
    .filter(o => o.s && (o.c > 20 || o.rupee));
}

// ---- app screenshots: a list of payments or funds with no table heading ----
const RE =
  typeof module !== 'undefined'
    ? { ...require('./read.js'), indian: () => require('./logic.js').coin.code === 'INR' }
    : { readDate, readMoney, itemsToLines, hide, indian: () => coin.code === 'INR' };
const MONTH = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*';
const DAY = new RegExp(
  `\\b(\\d{1,2})(?:st|nd|rd|th)?[ -]*(${MONTH})\\b\\.?,?(?: *['’]?(\\d{4}|\\d{2})\\b(?!:))?|\\b(${MONTH}) (\\d{1,2})\\b(?!:),?(?: (\\d{4}))?|\\b(\\d{1,2}[/.-]\\d{1,2}[/.-]\\d{2,4})\\b|\\b(today|yesterday)\\b`,
  'i',
);
const NOT_A_NAME =
  /^(paid|sent|received|money (sent|received)|transfer(red)?|debited|credited|completed|success(ful)?|processing|pending|failed|declined|upi( id| transaction)?|bank transfer|history|transaction history|transactions|search|filter|all|to|from|today|yesterday|(paid|sent|payment|transfer(red)?|received|credited|debited) (to|from|by|via|using)\b.{0,24}|your? .*|(from|to) (my|your) .*|₹?[\d,.:]+ ?(am|pm)?|.{0,2})$/i;

// "24 Dec", "Dec 24, 2026", "24/12/26", "Yesterday" -> a date. With no year it is the latest one that is not in the future.
function looseDate(text, today) {
  const m = String(text).match(DAY);
  if (!m) return '';
  if (m[8]) {
    const d = new Date(today + 'T00:00');
    if (/y/i.test(m[8][0])) d.setDate(d.getDate() - 1);
    return RE.readDate(d);
  }
  if (m[7]) return RE.readDate(m[7]);
  const day = m[1] || m[5],
    month = m[2] || m[4],
    year = m[3] || m[6];
  if (year) return RE.readDate(`${day} ${month} ${year}`);
  const at = y => RE.readDate(`${day} ${month} ${y}`),
    y = +today.slice(0, 4);
  return at(y) && at(y) <= today ? at(y) : at(y - 1);
}

function readScreen(items, today) {
  const lines = RE.itemsToLines([items]);
  if (!lines.length) return null;
  const right = Math.max(...items.map(i => i.x1)),
    all = lines.map(l => l.text).join('\n');
  // Amounts: words with a currency sign, or, if the picture has none, numbers in the right half.
  const money = items
      .map(i => ({ ...i, m: RE.readMoney(i.s.replace(/^\(|\)$/g, '').replace(/(\d) (?=[,.]\d)/g, '$1')) }))
      .filter(i => i.m && !/%/.test(i.s) && !RE.readDate(i.s)),
    marked = money.filter(i => i.rupee || /[₹$€£¥]|rs\.?|inr/i.test(i.s));
  const amounts = (
    marked.length ? marked : money.filter(i => (i.x + i.x1) / 2 > right * 0.5 && (/[.,]/.test(i.s) || i.m.n >= 10))
  ).sort((a, b) => a.y - b.y || a.x - b.x);
  if (!amounts.length) return null;
  const dates = lines
    .map(l => ({
      y: l.y,
      d: looseDate(l.text, today),
      alone: l.text.replace(DAY, '').replace(/[^a-z]/gi, '').length < 4,
    }))
    .filter(l => l.d);
  if (!dates.length) return screenFunds(lines, amounts, all);

  // Two amounts side by side are a payment and a balance: that is a table, and guessing here could count a balance as money spent.
  if (amounts.filter((a, i) => i && a.y - amounts[i - 1].y < 3).length > amounts.length * 0.25) return null;

  // Each amount owns a strip of the page. Where strips start (above or below the amount) is the same all the way down, so try and keep the best fit.
  const pitch =
    amounts.length > 1
      ? amounts
          .slice(1)
          .map((a, i) => a.y - amounts[i].y)
          .sort((a, b) => a - b)[(amounts.length - 1) >> 1]
      : 1e4;
  let best = { score: -1, top: 0 };
  for (let k = 0; k <= 20; k++) {
    const top = (-pitch * k) / 20;
    let score = 0;
    amounts.forEach((a, i) => {
      const from = a.y + top,
        to = (amounts[i + 1]?.y ?? a.y + pitch) + top,
        inside = dates.filter(d => d.y >= from && d.y < to).length;
      score += (inside === 1 ? 3 : 0) + Math.min(...lines.map(l => Math.abs(l.y - from)), pitch / 3) / (pitch / 3);
    });
    if (score > best.score) best = { score, top };
  }
  const list = amounts.map((a, i) => {
    const from = a.y + best.top,
      to = (amounts[i + 1]?.y ?? a.y + pitch) + best.top,
      mine = lines.filter(l => l.y >= from && l.y < to),
      text = mine.map(l => l.text).join(' ');
    // Bank apps print the date once, above a group of payments.
    const date = dates.find(d => d.y >= from && d.y < to)?.d || dates.filter(d => d.y < a.y).at(-1)?.d || '';
    const names = mine
      .flatMap(l => l.cells)
      .filter(c => !(Math.abs(c.x1 - a.x1) < 3 && RE.readMoney(c.s)))
      .map(c =>
        c.s
          .replace(DAY, '')
          .replace(/\b\d{1,2}[:.]\d{2} ?(am|pm)?\b/gi, '')
          .replace(/[|•·]+/g, ' ')
          .trim(),
      );
    const name = names.find(s => /[a-z]{3}/i.test(s) && !NOT_A_NAME.test(s)) || '';
    const sign =
      lines
        .filter(l => Math.abs(l.y - a.y) < 3)
        .flatMap(l => l.cells)
        .some(c => /^[+]/.test(c.s) && c.x > right * 0.45) || a.m.side === 'cr';
    const came = sign || (a.m.side !== 'dr' && /\b(received|credited|refund|cashback|money in)\b/i.test(text));
    return {
      date,
      text: RE.hide(name).slice(0, 80),
      value: came ? a.m.n : -a.m.n,
      balance: null,
      doubt: a.c < 60 || oddCommas(a.s) || !date || !name,
      off: /\b(failed|declined|cancelled|pending|unsuccessful)\b/i.test(text),
    };
  });
  return {
    type: 'payments',
    bank: '',
    kind: 'bank',
    last4: '',
    due: 0,
    min: 0,
    skipped: [],
    adds: null,
    jumps: 0,
    list,
    read: amounts.length,
  };
}

// Fund and share apps: a name on the left, worth now and money put in on the right.
function screenFunds(lines, amounts, all) {
  if (!/invest|current|fund|scheme|returns|holding|portfolio|units|nav\b/i.test(all)) return null;
  const rows = [],
    heads = /scheme|^(mutual )?funds?$|invested|current|holdings?$|portfolio|returns|xirr/i;
  const names = lines
    .map(l => ({
      y: l.y,
      s: l.cells
        .filter(c => /[a-z]{3}/i.test(c.s) && !RE.readMoney(c.s) && c.x < amounts[0].x)
        .map(c => c.s)
        .join(' '),
    }))
    .filter(l => l.s && !(heads.test(l.s) && l.s.split(' ').length < 4));
  // Two amounts belong together when they are closer than the next pair.
  const gaps = amounts.slice(1).map((a, i) => a.y - amounts[i].y),
    mid = (Math.min(...gaps) + Math.max(...gaps)) / 2,
    groups = [];
  amounts.forEach((a, i) => {
    if (!i || gaps[i - 1] > mid || groups.at(-1).length === 2) groups.push([a]);
    else groups.at(-1).push(a);
  });
  const first = names.length ? names[0].y - groups[0][0].y : 0;
  groups.forEach((g, i) => {
    const from = g[0].y + first - 4,
      to = groups[i + 1] ? groups[i + 1][0].y + first - 4 : Infinity,
      name = names
        .filter(n => n.y >= from && n.y < to)
        .map(n => n.s)
        .join(' ');
    const label = a => lines.find(l => Math.abs(l.y - a.y) < 3)?.text || '';
    // Money put in is in brackets or labelled "invested"; otherwise the first amount is taken as worth now.
    const put =
        g.length > 1
          ? g.find(a => /^\(/.test(a.s) || (/invested/i.test(label(a)) && !/current/i.test(label(a)))) || g[1]
          : null,
      now = g.find(a => a !== put);
    if (now)
      rows.push({
        name: RE.hide(name).slice(0, 80),
        value: now.m.n,
        cost: put ? put.m.n : 0,
        doubt: !name || g.some(a => a.c < 60 || oddCommas(a.s)),
      });
  });
  return rows.length ? { type: 'things', list: rows } : null;
}

if (typeof module !== 'undefined')
  module.exports = { lettersToBoxes, boxesToItems, numberCheck, oddCommas, looseDate, readScreen };
