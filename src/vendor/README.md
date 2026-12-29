Local copies, loaded only when a file is dropped. All Apache-2.0. Nothing is fetched at run time.

- pdf.js: Mozilla pdfjs-dist 6.5.438, legacy build, reader and worker joined into one plain script with esbuild (a page opened from disk cannot load modules or workers).
- xlsx.js: SheetJS Community Edition 0.20.3, from cdn.sheetjs.com (the npm copy is older and has known security faults).
- ocr.js: tesseract.js-core 6.1.2 (simd, lstm build) wrapped in one function. ocr-words.js: language data, English 4.0.0_best_int (@tesseract.js-data/eng), gzip + base64. It does not know the rupee sign and reads it as a digit, so photo.js finds that sign by its shape.
