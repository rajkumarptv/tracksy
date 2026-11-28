// Work that continues after the HTTP response has been sent (for example the WhatsApp webhook, which must
// answer Meta quickly and then process the message). On a normal server a floating promise is enough. On
// Vercel the function can be frozen the moment the response is sent, so waitUntil keeps it alive until the
// promise settles.
function runInBackground(promise) {
  const p = Promise.resolve(promise).catch((e) => console.error('[background]', e?.message || e));
  if (process.env.VERCEL) {
    try { require('@vercel/functions').waitUntil(p); } catch (e) { console.error('[background] waitUntil unavailable:', e.message); }
  }
  return p;
}
module.exports = { runInBackground };
