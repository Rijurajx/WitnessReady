/**
 * Sends 6-digit codes through Brevo’s web API. (Render’s free plan blocks the usual mail ports.)
 * The email holds nothing the visitor typed, so it can’t be used to send someone else a message.
 */
export function createMailer({ apiKey, from, url = 'https://api.brevo.com/v3/smtp/email', timeoutMs = 10_000 }) {
  return {
    async sendCode(to, code, purpose = 'signUp') {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'api-key': apiKey, 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({
          sender: { name: 'WitnessReady', email: from },
          to: [{ email: to }],
          subject: `${code} is your WitnessReady code`,
          htmlContent: page(code, ...WORDS[purpose]),
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (response.ok) return;
      const { code: reason } = await response.json().catch(() => ({}));
      throw Object.assign(new Error('The email service refused the message'), { name: 'MailError', code: `${response.status} ${reason ?? ''}`.trim() });
    },
  };
}

const WORDS = {
  signUp: ['Enter this code to finish creating your account:', 'no account will be created'],
  changeEmail: ['Enter this code to use this address for your account:', 'nothing will change'],
};

const page = (code, ask, otherwise) => `<!doctype html><html><body style="margin:0;padding:32px 16px;background:#e9eeee;font-family:Helvetica,Arial,sans-serif;color:#26343a">
<div style="max-width:440px;margin:0 auto;padding:36px;border-radius:28px;background:#fff">
<p style="margin:0 0 20px;font-size:17px;font-weight:bold">WitnessReady</p>
<p style="margin:0 0 20px;font-size:16px;line-height:1.5">${ask}</p>
<p style="margin:0 0 20px;font-size:36px;letter-spacing:8px;font-weight:bold">${code}</p>
<p style="margin:0;font-size:14px;line-height:1.5;color:#52636a">It works for 15 minutes. If you didn’t ask for it, ignore this email and ${otherwise}.</p>
</div></body></html>`;
