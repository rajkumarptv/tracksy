// Supabase returns the Google sign-in result in the URL fragment of the page it redirects to. That is
// /auth/callback when the address is on Supabase's Redirect URLs list, but otherwise it is the Site URL
// (often just "/"), where a protected route would bounce to /login and lose the fragment. This finds a
// sign-in result on any page so it can be moved to the callback page before the app starts.
const CALLBACK = '/auth/callback';

export function callbackTarget(pathname, hash) {
  if (!hash || pathname === CALLBACK) return null;
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const signedIn = params.has('access_token');
  const failed = params.has('error') && (params.has('error_description') || params.has('error_code'));
  return signedIn || failed ? `${CALLBACK}${hash}` : null;
}

/** Call once before the app renders. */
export function rescueOAuthHash() {
  const target = callbackTarget(window.location.pathname, window.location.hash);
  if (target) window.history.replaceState(null, '', target);
}
