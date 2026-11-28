import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, Lock, Moon, Sun, Loader2, Wallet, TrendingUp, Target, ArrowUpRight } from 'lucide-react';
import useAuthStore from '../store/authStore';
import useThemeStore from '../store/themeStore';
import { track } from '../lib/analytics';
import styles from './Auth.module.css';
import GoogleLogo from '../components/GoogleLogo';

/* ── Small building blocks ────────────────────────────────────────────────── */
function Logo() {
  return (
    <span className={styles.logoRow}>
      <img className={styles.logoMark} src="/icons/icon.svg" alt="" width="36" height="36" />
      <span className={styles.wordmark}>Tracksy</span>
    </span>
  );
}

function Alert({ children }) {
  if (!children) return null;
  return (
    <div className={styles.alert} role="alert">
      <AlertCircle size={18} aria-hidden="true" />
      <span>{children}</span>
    </div>
  );
}

function ProductPreview() {
  return (
    <div className={styles.preview} aria-hidden="true">
      <div className={styles.previewLabel}><span>Available balance</span><span>Sample preview</span></div>
      <div className={styles.previewAmount}>₹3,48,250</div>
      <div className={styles.previewDelta}><ArrowUpRight size={14} />+₹18,163 this month</div>
      <svg className={styles.spark} viewBox="0 0 400 56" preserveAspectRatio="none">
        <defs>
          <linearGradient id="authSpark" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#93C5FD" stopOpacity=".35" />
            <stop offset="100%" stopColor="#93C5FD" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d="M0 44 L50 40 L100 46 L150 32 L200 36 L250 22 L300 26 L350 12 L400 8 L400 56 L0 56 Z" fill="url(#authSpark)" />
        <path d="M0 44 L50 40 L100 46 L150 32 L200 36 L250 22 L300 26 L350 12 L400 8" fill="none" stroke="#93C5FD" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      </svg>
      <div className={styles.previewRows}>
        <div className={styles.previewRow}><span>Monthly salary</span><span className={styles.in}>+₹65,000</span></div>
        <div className={styles.previewRow}><span>House rent</span><span className={styles.out}>−₹18,000</span></div>
      </div>
    </div>
  );
}

const BENEFITS = [
  { Icon: Wallet, text: 'Every account, card and loan in one view' },
  { Icon: TrendingUp, text: 'A cash-flow forecast that warns you before a shortfall' },
  { Icon: Target, text: 'Budgets and goals that update as you spend' },
];

/* ── Shared shell: brand panel on desktop, single column on phones ────────── */
function AuthShell({ children }) {
  const { theme, toggleTheme } = useThemeStore();
  return (
    <div className={styles.root}>
      <aside className={styles.brand}>
        <Logo />
        <div>
          <h2 className={styles.headline}>Know where your money goes, and where it's headed.</h2>
          <p className={styles.lede}>Track spending, plan budgets and goals, and stay on top of debts, all in one place.</p>
          <ProductPreview />
          <ul className={styles.benefits}>
            {BENEFITS.map(({ Icon, text }) => (
              <li key={text} className={styles.benefit}>
                <span className={styles.benefitIcon}><Icon size={17} aria-hidden="true" /></span>{text}
              </li>
            ))}
          </ul>
        </div>
        <div className={styles.brandFoot}>© {new Date().getFullYear()} Tracksy</div>
      </aside>

      <main className={styles.formSide}>
        <div className={styles.formTop}>
          <span className={styles.mobileLogo}><Logo /></span>
          <button type="button" className={styles.themeBtn} onClick={toggleTheme}
            aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}>
            {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
          </button>
        </div>
        <div className={styles.formWrap}><div className={styles.card}>{children}</div></div>
        <p className={styles.trust}>
          <Lock size={16} aria-hidden="true" />
          <span>Your data is private to your account, and every connection is encrypted.</span>
        </p>
      </main>
    </div>
  );
}

/* ── Continue with Google ──────────────────────────────────────────────────── */
const GOOGLE_ERRORS = {
  google_not_configured: 'Google sign-in is not available right now. Please try again in a few minutes.',
  google_cancelled: 'Google sign-in was cancelled.',
  google_email_unverified: 'Your Google account’s email address is not verified, so we can’t sign you in with it.',
  oauth: 'We couldn’t sign you in with Google. Please try again.',
};
const oauthErrorMessage = (code) => (code ? (GOOGLE_ERRORS[code] || GOOGLE_ERRORS.oauth) : '');

function GoogleButton({ label = 'Continue with Google', primary = false }) {
  const go = () => {
    window.location.href = `${import.meta.env.VITE_API_URL || '/api'}/auth/google`;
  };
  return (
    <>
      {!primary && <div className={styles.or} role="separator"><span>or</span></div>}
      <button type="button" className={styles.google} onClick={go}>
        <GoogleLogo />
        {label}
      </button>
    </>
  );
}

/* ── Login (Google only) ───────────────────────────────────────────────────── */
export function Login() {
  const [searchParams] = useSearchParams();
  const error = oauthErrorMessage(searchParams.get('error'));

  return (
    <AuthShell>
      <h1 className={styles.title}>Sign in to Tracksy</h1>
      <p className={styles.subtitle}>Use your Google account to sign in or create your account. We never see your Google password.</p>
      <Alert>{error}</Alert>
      <div style={{ marginTop: 24 }}><GoogleButton primary /></div>
    </AuthShell>
  );
}

export function OAuthCallback() {
  const navigate = useNavigate();
  const { setAuth } = useAuthStore();
  const [error, setError] = useState('');
  const ran = useRef(false);   // React runs effects twice in development; the fragment can only be read once

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    // Everything arrives in the URL fragment (never sent to a server). Read it, then remove it from the address bar.
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    window.history.replaceState(null, '', window.location.pathname);

    if (hash.get('error')) {
      const why = hash.get('error_description');
      // Google's own "access_denied" with no explanation is the person pressing Cancel; anything else says why
      setError(why ? `Google sign-in failed: ${why}` : hash.get('error') === 'access_denied' ? 'Google sign-in was cancelled.' : 'We couldn’t sign you in with Google. Please try again.');
      return;
    }

    import('../services/api').then(async ({ default: api }) => {
      try {
        let token = hash.get('token');                        // our own session token (direct Google flow)
        let isNew = hash.get('new') === '1';
        const supabaseToken = hash.get('access_token');       // a Supabase session (Google through Supabase)
        if (!token && supabaseToken) {
          const ex = await api.post('/auth/supabase', { access_token: supabaseToken });
          token = ex.data.token;
          isNew = !!ex.data.is_new;
        }
        if (!token) { setError('Authentication failed. No sign-in token was received.'); return; }
        // Fetch the account using the token before it is stored
        const res = await api.get('/auth/me', { headers: { Authorization: `Bearer ${token}` } });
        setAuth(res.data.user, token);
        if (isNew) track('sign_up', { method: 'oauth' });
        else track('login', { method: 'oauth' });
        navigate('/', { replace: true });
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to fetch account details. Please try again.');
      }
    });
  }, []);

  if (error) return (
    <AuthShell>
      <h1 className={styles.title}>Sign-in failed</h1>
      <Alert>{error}</Alert>
      <p className={styles.switch}><Link to="/login">Back to sign in</Link></p>
    </AuthShell>
  );

  return (
    <AuthShell>
      <h1 className={styles.title}>Signing you in…</h1>
      <p className={styles.subtitle}><Loader2 size={18} className={styles.spin} aria-hidden="true" style={{ verticalAlign: 'text-bottom' }} /> One moment.</p>
    </AuthShell>
  );
}
