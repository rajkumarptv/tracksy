const express = require('express');
const multer  = require('multer');
const router = express.Router();
const auth = require('../middleware/auth');
const authCtrl = require('../controllers/authController');
const dashCtrl = require('../controllers/dashboardController');
const txCtrl = require('../controllers/transactionController');
const budgetCtrl = require('../controllers/budgetController');
const res0 = require('../controllers/resourceController');
const importCtrl = require('../controllers/importController');
const analyticsCtrl = require('../controllers/analyticsController');
const forecastCtrl = require('../controllers/forecastController');
const insightsCtrl = require('../controllers/insightsController');

// multer: store uploaded files in memory. Vercel rejects request bodies over 4.5 MB before they reach the
// function, so the limit there is 4 MB (the app compresses photos before upload); elsewhere it is 20 MB.
const MAX_UPLOAD = (process.env.VERCEL ? 4 : 20) * 1024 * 1024;
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_UPLOAD } });
const waCtrl = require('../controllers/whatsappController');
const oauth = require('../middleware/oauth');
const adminCtrl = require('../controllers/adminController');
const adminAuth = require('../middleware/adminAuth');
const recurringCtrl = require('../controllers/recurringController');

// Malformed ids can never match a row — answer 404 instead of a Postgres cast error (500)
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
['id', 'billId', 'userId'].forEach((name) =>
  router.param(name, (req, res, next, val) =>
    UUID_RE.test(val) ? next() : res.status(404).json({ success: false, message: 'Not found' })));

// Sign-in is Google only. The old email/password endpoints answer 410 so a stale copy of the app gets a clear message.
router.all(['/auth/register', '/auth/login', '/auth/forgot-password', '/auth/reset-password', '/auth/change-password'],
  (_req, res) => res.status(410).json({ success: false, message: 'Password sign-in has been turned off. Use Continue with Google.' }));
router.get('/auth/me', auth, authCtrl.getMe);
router.put('/auth/profile', auth, authCtrl.updateProfile);
router.get('/auth/notification-preferences', auth, authCtrl.getNotificationPrefs);
router.put('/auth/notification-preferences', auth, authCtrl.updateNotificationPrefs);

// Auth — Google. Two ways to run it, chosen by environment variables:
//   GOOGLE_AUTH=supabase : Google is configured in Supabase Auth. The button sends the browser to Supabase, which
//                          returns to the app with a Supabase session; the app posts that to /auth/supabase.
//   GOOGLE_CLIENT_ID/SECRET : this API talks to Google directly (the signed `state` stops login CSRF).
const { signState, verifyState, profileFromSupabaseUser } = require('../utils/oauthState');
const googleMode = () => (process.env.GOOGLE_AUTH === 'supabase' && process.env.SUPABASE_URL ? 'supabase'
  : (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) ? 'direct' : null);
router.get('/auth/google', (req, res, next) => {
  const mode = googleMode();
  if (!mode) return res.redirect(`${process.env.FRONTEND_URL}/login?error=google_not_configured`);
  if (mode === 'supabase') {
    const to = encodeURIComponent(`${process.env.FRONTEND_URL}/auth/callback`);
    return res.redirect(`${process.env.SUPABASE_URL.replace(/\/$/, '')}/auth/v1/authorize?provider=google&prompt=select_account&redirect_to=${to}`);
  }
  oauth.authenticate('google', { scope: ['profile', 'email'], session: false, state: signState(), prompt: 'select_account' })(req, res, next);
});
router.get('/auth/google/callback', (req, res, next) => {
  const login = (e) => `${process.env.FRONTEND_URL}/login?error=${e}`;
  if (googleMode() !== 'direct') return res.redirect(login('google_not_configured'));
  if (req.query.error) return res.redirect(login('google_cancelled'));
  if (!verifyState(req.query.state)) return res.redirect(login('oauth'));
  oauth.authenticate('google', { session: false }, (err, user) => {
    if (err || !user) return res.redirect(login(err?.message === 'google_email_unverified' ? 'google_email_unverified' : 'oauth'));
    req.user = user;
    next();
  })(req, res, next);
}, oauth.issueTokenRedirect);

// Exchange a Supabase session (from "Continue with Google" through Supabase) for a Tracksy session.
// The Supabase token is not trusted on its own: it is checked with Supabase, and only a Google sign-in with a
// confirmed email is accepted.
router.post('/auth/supabase', async (req, res) => {
  try {
    if (googleMode() !== 'supabase') return res.status(404).json({ success: false, message: 'Not available' });
    const accessToken = req.body?.access_token;
    if (typeof accessToken !== 'string' || accessToken.length < 20 || accessToken.length > 4000) {
      return res.status(400).json({ success: false, message: 'Missing sign-in token' });
    }
    const r = await fetch(`${process.env.SUPABASE_URL.replace(/\/$/, '')}/auth/v1/user`, {
      headers: { Authorization: `Bearer ${accessToken}`, apikey: process.env.SUPABASE_SERVICE_KEY || '' },
    });
    if (!r.ok) return res.status(401).json({ success: false, message: 'Sign-in could not be verified' });
    const profile = profileFromSupabaseUser(await r.json());
    if (!profile) return res.status(401).json({ success: false, message: 'Only Google accounts with a verified email can sign in' });
    const user = await oauth.findOrCreate({ provider: 'google', ...profile, emailVerified: true });
    const token = require('jsonwebtoken').sign({ userId: user.id, email: user.email }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '7d' });
    res.json({ success: true, token, is_new: !!user.created });
  } catch (err) {
    console.error('Supabase sign-in error:', err.message);
    res.status(500).json({ success: false, message: 'Sign-in failed' });
  }
});

// Auth — Facebook OAuth
router.get('/auth/facebook', (req, res, next) => {
  if (!process.env.FACEBOOK_APP_ID || !process.env.FACEBOOK_APP_SECRET)
    return res.redirect(`${process.env.FRONTEND_URL}/login?error=facebook_not_configured`);
  oauth.authenticate('facebook', { scope: ['email'], session: false })(req, res, next);
});
router.get('/auth/facebook/callback', (req, res, next) => {
  if (!process.env.FACEBOOK_APP_ID || !process.env.FACEBOOK_APP_SECRET)
    return res.redirect(`${process.env.FRONTEND_URL}/login?error=facebook_not_configured`);
  oauth.authenticate('facebook', { session: false, failureRedirect: `${process.env.FRONTEND_URL}/login?error=oauth` })(req, res, next);
}, oauth.issueTokenRedirect);

// Dashboard
router.get('/dashboard/summary', auth, dashCtrl.getSummary);
router.get('/dashboard/money-flow', auth, dashCtrl.getMoneyFlow);
router.get('/dashboard/recent-transactions', auth, dashCtrl.getRecentTransactions);
router.get('/dashboard/category-breakdown', auth, dashCtrl.getCategoryBreakdown);
router.get('/dashboard/analytics-stats', auth, dashCtrl.getAnalyticsStats);
router.get('/dashboard/balance-history', auth, dashCtrl.getBalanceHistory);
router.get('/analytics/overview', auth, analyticsCtrl.getOverview);
router.get('/forecast/cashflow', auth, forecastCtrl.getCashflow);
router.get('/insights/smart', auth, insightsCtrl.getSmart);

// Transactions
router.get('/transactions', auth, txCtrl.getAll);
router.get('/transactions/export/csv', auth, res0.exportCSV);
router.get('/transactions/:id', auth, txCtrl.getById);
router.post('/transactions', auth, txCtrl.create);
router.put('/transactions/:id', auth, txCtrl.update);
router.delete('/transactions/:id', auth, txCtrl.remove);

// Budgets
router.get('/budgets', auth, budgetCtrl.getAll);
router.post('/budgets', auth, budgetCtrl.create);
router.put('/budgets/:id', auth, budgetCtrl.update);
router.delete('/budgets/:id', auth, budgetCtrl.remove);

// Saving Goals
router.get('/goals', auth, res0.getAllGoals);
router.post('/goals', auth, res0.createGoal);
router.put('/goals/:id', auth, res0.updateGoal);
router.post('/goals/:id/add-funds', auth, res0.addFundsToGoal);
router.delete('/goals/:id', auth, res0.deleteGoal);

// Wallets
router.get('/wallets', auth, res0.getAllWallets);
router.post('/wallets', auth, res0.createWallet);
router.put('/wallets/:id', auth, res0.updateWallet);
router.delete('/wallets/:id', auth, res0.deleteWallet);
router.post('/wallets/:id/reconcile', auth, res0.reconcileWallet);
router.post('/wallets/:id/payment', auth, res0.payLiability);

// Net worth history
router.get('/net-worth/history', auth, res0.getNetWorthHistory);
router.post('/net-worth/snapshot', auth, res0.saveNetWorthSnapshot);

// Recurring transactions
router.get('/recurring', auth, recurringCtrl.getAll);
router.post('/recurring', auth, recurringCtrl.create);
router.put('/recurring/:id', auth, recurringCtrl.update);
router.delete('/recurring/:id', auth, recurringCtrl.remove);
router.post('/recurring/process', auth, recurringCtrl.process);

// Data management
router.get('/data/export', auth, res0.exportData);
router.post('/data/reset', auth, res0.resetData);

// Sample / demo data — load a year of demo data, or remove it (non-destructive)
const sampleCtrl = require('../controllers/sampleDataController');
router.get('/data/sample/status', auth, sampleCtrl.status);
router.post('/data/sample',       auth, sampleCtrl.load);
router.delete('/data/sample',     auth, sampleCtrl.remove);

// Bank statement import + reconciliation
router.post('/import/preview',    auth, upload.single('file'), importCtrl.previewStatement);
router.post('/import/reconcile',  auth, importCtrl.reconcileStatement);
router.post('/import/confirm',    auth, importCtrl.confirmImport);

// Categories
router.get('/categories', auth, res0.getAllCategories);
router.post('/categories', auth, res0.createCategory);
router.put('/categories/:id', auth, res0.updateCategory);
router.delete('/categories/:id', auth, res0.deleteCategory);

// WhatsApp — savePhone is protected; webhook is public
router.put('/whatsapp/phone', auth, waCtrl.savePhone);

// WhatsApp via Meta Cloud API (screenshot OCR → transaction)
const waMeta = require('../controllers/whatsappMetaController');
router.get('/whatsapp/meta/webhook',  waMeta.verify);    // Meta verification handshake
router.post('/whatsapp/meta/webhook', waMeta.receive);   // Meta delivers messages here

// Receipt scan (PWA share-target / in-app upload → OCR → review)
const receiptCtrl = require('../controllers/receiptController');
router.post('/receipt/scan', auth, upload.single('file'), receiptCtrl.scan);

// Admin — requires valid JWT + is_admin flag
router.get('/admin/stats',                    auth, adminAuth, adminCtrl.getStats);
router.get('/admin/users',                    auth, adminAuth, adminCtrl.getUsers);

// Admin — read-only family oversight
router.get('/admin/families',                       auth, adminAuth, adminCtrl.listFamilies);

// Family — consent-based: create, join by code, leave, overview
const familyCtrl = require('../controllers/familyController');
router.get('/family/status',          auth, familyCtrl.getStatus);
router.post('/family/create',         auth, familyCtrl.createFamily);
router.post('/family/join',           auth, familyCtrl.joinFamily);
router.post('/family/leave',          auth, familyCtrl.leaveFamily);
router.post('/family/remove-member',  auth, familyCtrl.removeMember);
router.get('/family/overview',        auth, familyCtrl.getOverview);
router.get('/family/member/:id',      auth, familyCtrl.getMemberDetail);

// Bill attachments — upload per transaction, serve file, delete
const billCtrl = require('../controllers/billController');
const billUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_UPLOAD } });
router.post('/transactions/:id/bills', auth, billUpload.single('file'), billCtrl.uploadBill);
router.get('/transactions/:id/bills',  auth, billCtrl.getBills);
router.get('/bills/:billId/file',      billCtrl.serveFile); // token via ?t= query param or Bearer header
router.delete('/bills/:billId',        auth, billCtrl.deleteBill);

// Lightweight keep-alive / uptime probe
router.get('/cron/ping', (_req, res) => res.json({ ok: true, ts: Date.now() }));

// Keep-alive — runs a real DB query so Supabase never idles into an auto-pause.
// Called daily by Vercel Cron (see vercel.json).
router.get('/cron/keepalive', async (_req, res) => {
  try {
    const { query } = require('../db');
    await query('SELECT 1');
    res.json({ ok: true, db: 'up', ts: Date.now() });
  } catch (e) {
    console.error('[cron/keepalive]', e.message);
    res.status(500).json({ ok: false, error: e.message });
  }
});

module.exports = router;
