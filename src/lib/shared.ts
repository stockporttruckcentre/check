/* Trial sign in, until SSO: one shared account, and a company code that is its password.
   The code is checked by Supabase, so it is never in the app. Each phone gets its own
   sign in to the shared account, so two people working at once never share a session.
   Office staff add ?email to the address once to use email sign in on that device;
   ?shared puts it back. */
export const SHARED_EMAIL = 'checks.shared@stc-uk.com';

export function emailMode(): boolean {
  try {
    const q = new URLSearchParams(location.search);
    if (q.has('email')) localStorage.setItem('stc-signin', 'email');
    if (q.has('shared')) localStorage.removeItem('stc-signin');
    return localStorage.getItem('stc-signin') === 'email';
  } catch { return false; }
}

export const isShared = (u: { email: string } | null | undefined) => !!u && u.email === SHARED_EMAIL;
