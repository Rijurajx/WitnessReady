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

## 4. Open the phone line

This needs an upgraded Twilio account and a phone number.

1. In the Render dashboard, add `TWILIO_AUTH_TOKEN` and `TWILIO_PHONE_NUMBER`. `PUBLIC_URL` isn't needed on Render.
2. In Twilio, accept the Predictive and Generative AI/ML Features Addendum under the Voice settings.
3. Set the number's voice webhook to `https://YOUR-ADDRESS/voice`, using POST.

## Good to know

- Render can restart a free server at any time. That ends calls in progress, but accounts and history stay.
- If the database is down, practice and phone calls still work. Sign-in and history wait for it.
- Avoid pushing to `main` while judges may be calling, because each new version restarts the server.
