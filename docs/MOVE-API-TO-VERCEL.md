# Moving the API from Render to Vercel

After this change the web app and the API run in one Vercel project. The web app calls `/api/...` on its own
domain, and Vercel runs the Express backend as a serverless function (`api/index.js`).

## What the code does differently on Vercel
- Uploads are limited to **4 MB** (Vercel rejects larger request bodies). Photos are shrunk in the browser; larger PDFs and
  statements get a clear message. On a normal server the limit stays 20 MB.
- The WhatsApp webhook keeps the function alive with `waitUntil` while it handles a message after replying to Meta.
- Tesseract (OCR fallback) caches its language data in the temp folder, because the project folder is read-only.
- Schema guards (`ensureColumns`) do not run on every cold start. Set `RUN_SCHEMA_GUARDS=1` for one deploy if you add a new guard.
- The function is configured in `vercel.json` (60 s, 1 GB). Check your Vercel plan allows a 60 second function; if not, lower `maxDuration`.

## Cutover, step by step
1. **Vercel project settings → General → Root Directory:** empty (the repository root), so the root `vercel.json` is used.
   Framework preset: Other. The install, build and output settings come from `vercel.json`.
2. **Environment variables** (Production, and Preview if you want to test before switching). Copy these from Render:
   `JWT_SECRET`, `JWT_EXPIRES_IN`, `ENCRYPTION_KEY` (must be the same value, or encrypted data becomes unreadable),
   `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `DB_MODE=api`, `NODE_ENV=production`, the WhatsApp variables
   (`META_WA_TOKEN`, `META_WA_PHONE_ID`, `META_WA_VERIFY_TOKEN`, `META_WA_APP_SECRET`), `GOOGLE_AUTH=supabase`
   (or `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`), `GEMINI_API_KEY` / Anthropic keys if used.
   Then set `FRONTEND_URL` and `API_URL` both to `https://tracksy-ydbx.vercel.app`.
3. **Delete `VITE_API_URL`** from Vercel's environment variables. Without it the app calls `/api` on the same domain.
4. **Deploy** (push the branch; test the Preview URL first: sign in, add a transaction, attach a bill, run an import).
5. **Update outside services:**
   - Supabase → Authentication → URL Configuration: Site URL `https://tracksy-ydbx.vercel.app`, and keep `/auth/callback` in Redirect URLs.
   - Meta (WhatsApp): webhook callback URL `https://tracksy-ydbx.vercel.app/api/whatsapp/meta/webhook`, verify token unchanged.
   - Google Cloud, only if you use the direct Google flow: redirect URI `https://tracksy-ydbx.vercel.app/api/auth/google/callback`.
6. **Check:** `https://tracksy-ydbx.vercel.app/api/cron/ping` returns `{"ok":true,...}`. Then sign in, add and delete a transaction.
7. **Turn Render off** only after a day of normal use. To roll back before that, set `VITE_API_URL` back to the Render URL and redeploy.

## Known limits
- Request bodies over 4.5 MB cannot reach the API on Vercel, so a bill PDF or statement above 4 MB cannot be uploaded.
- Rate limits and in-memory caches are per function instance.
