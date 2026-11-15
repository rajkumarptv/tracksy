// Tesseract downloads its language data on first use and caches it on disk. On serverless platforms the
// project folder is read-only, so the cache must live in the temp directory instead.
const os = require('os');
const path = require('path');

async function createOcrWorker() {
  const { createWorker } = require('tesseract.js');
  const options = process.env.VERCEL ? { cachePath: path.join(os.tmpdir(), 'tesseract-cache') } : {};
  return createWorker('eng', 1, options);
}
module.exports = { createOcrWorker };
