import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

const random = () => randomBytes(32).toString('base64url');
const same = (a, b) => typeof a === 'string' && a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** Sign in with Google: the OpenID Connect server flow, with PKCE. Only the name and email are requested. */
export function createGoogle({
  clientId,
  clientSecret,
  publicUrl,
  authorizeUrl = 'https://accounts.google.com/o/oauth2/v2/auth',
  tokenUrl = 'https://oauth2.googleapis.com/token',
}) {
  const redirectUri = new URL('/api/auth/google/callback', publicUrl).href;
  return {
    redirectUri,

    /** Where to send the visitor, and the secrets their browser must bring back. */
    begin() {
      const [state, nonce, verifier] = [random(), random(), random()];
      const url = new URL(authorizeUrl);
      url.search = new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: 'openid email profile',
        state,
        nonce,
        code_challenge: createHash('sha256').update(verifier).digest('base64url'),
        code_challenge_method: 'S256',
        prompt: 'select_account',
      });
      return { url: url.href, secrets: [state, nonce, verifier].join('.') };
    },

    /** Trades Google’s one-time code for the visitor’s identity. */
    async finish({ code, state, secrets = '' }) {
      const [expected, nonce, verifier] = secrets.split('.');
      if (!expected || !nonce || !verifier || !code || !same(state, expected)) throw new Error('This sign-in was not started here');
      const response = await fetch(tokenUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri, grant_type: 'authorization_code', code_verifier: verifier }),
        signal: AbortSignal.timeout(10_000),
      });
      const { id_token: token, error } = await response.json().catch(() => ({}));
      if (!response.ok || !token) throw Object.assign(new Error('Google refused the code'), { code: error });
      // This came straight from Google over https, so its signature needs no check. What it says still does.
      const claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
      const genuine =
        ['https://accounts.google.com', 'accounts.google.com'].includes(claims.iss) &&
        claims.aud === clientId &&
        claims.exp * 1000 > Date.now() &&
        same(claims.nonce, nonce) &&
        claims.sub &&
        claims.email;
      if (!genuine) throw new Error('Google’s answer did not match this sign-in');
      if (claims.email_verified !== true) throw new Error('Google has not verified this email');
      const email = claims.email.toLowerCase();
      return {
        id: claims.sub,
        email,
        name: claims.name ?? '',
        // Google vouches for who owns the address today only when it runs the mailbox.
        ownsMailbox: email.endsWith('@gmail.com') || Boolean(claims.hd),
      };
    },
  };
}
