# Put WitnessReady online

Three free services: **Turso** keeps accounts and history, **Render** runs the server, and an uptime checker keeps it awake. Terms were checked on December 30, 2026.

Never paste a token or key into a chat, a commit or a screenshot.

## 1. Turso: the database

1. Sign up at https://turso.tech. The free plan needs no card.
2. Create a database named `witnessready` in a US East location.
3. Copy its URL (it starts with `libsql://`) and create a token that can read and write.
4. Put both in `.env` as `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`, then check them:

   ```bash
   npm run check:database
   ```

5. Clear both values in `.env` again, so that testing on your computer doesn't use the real accounts.

Turso archives free databases after 10 days without use. The server checks in with it every 12 hours to prevent that.

## 2. Render: the server

1. Sign up at https://render.com with GitHub, and give it access to this repository only.
2. Choose **New**, then **Blueprint**, then this repository. Render reads `render.yaml`.
3. Enter `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` and `GEMINI_API_KEY` when asked.
4. When it finishes, open the `onrender.com` address. The log should say `Accounts: ready, in Turso`.

Make sure the plan says **Free** before you confirm. Every push to `main` puts a new version online.

## 3. Keep it awake

A free Render server sleeps after 15 quiet minutes and takes about a minute to wake, which is too slow for a phone call. In a free uptime checker such as UptimeRobot, add an HTTP check of `https://YOUR-ADDRESS/health` every 5 minutes.

Render's documentation neither allows nor forbids this. Its 750 free hours a month cover one server running all the time, so don't run a second one in the same workspace.

## 4. Email codes: Brevo

Without this step, sign-up works but nobody's email is checked.

1. Sign up at https://www.brevo.com. The free plan sends 300 emails a day and needs no card.
2. Add a sender under the senders settings, with an address you can open, and confirm it from the email Brevo sends.
3. Create an API key (not an SMTP key).
4. In Brevo's security settings, open **Authorized IPs** and make sure unknown addresses are not blocked for API keys. Render's address can change, so blocking would stop the codes.
5. In Render, open the service, then **Environment**, and add `BREVO_API_KEY` and `EMAIL_FROM` (the sender from step 2).

Sign up once with a second address to test it. Mail sent from a free address such as Gmail, without your own domain, may land in spam. If no code arrives, the Render log says `email not sent` with Brevo's reason.

## 5. Continue with Google

Without this step, the Google button stays hidden.

1. Open https://console.cloud.google.com and create a project.
2. Open **Google Auth Platform** and fill in the app name and support email. Choose **External** users. Add no scopes and no logo.
3. Under **Audience**, publish the app, so that anyone can use it. Only the name and email are requested, which needs no review by Google.
4. Under **Clients**, create a client of type **Web application**. Add these redirect addresses exactly:
   - `https://YOUR-ADDRESS/api/auth/google/callback`
   - `http://localhost:3000/api/auth/google/callback`
5. In Render, add `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.

The log then says `Google sign-in: on`, with the address it returns to.

## 6. Invite link

Without this step, the invite link is closed.

1. Pick a code of letters, numbers and hyphens, such as `try-a-hearing`.
2. In Render, add it as `INVITE_CODE`.
3. Share `https://YOUR-ADDRESS/invite/YOUR-CODE`.

Everyone who opens the link gets 5 practices of their own, counted for 60 days. A practice counts once the referee starts asking about the case. The count lives in a cookie, so clearing cookies or switching browsers resets it. The rest of the site stays open to everyone, so give judges the main address.

To close the link, remove `INVITE_CODE`. People who already opened it keep what they have left.

## 7. Open the phone line

This needs an upgraded Twilio account and a phone number.

1. In the Render dashboard, add `TWILIO_AUTH_TOKEN` and `TWILIO_PHONE_NUMBER`. `PUBLIC_URL` isn't needed on Render.
2. In Twilio, accept the Predictive and Generative AI/ML Features Addendum under the Voice settings.
3. Set the number's voice webhook to `https://YOUR-ADDRESS/voice`, using POST.

## Good to know

- Render can restart a free server at any time. That ends calls in progress, but accounts and history stay.
- If the database is down, practice and phone calls still work. Sign-in and history wait for it.
- Avoid pushing to `main` while judges may be calling, because each new version restarts the server.
