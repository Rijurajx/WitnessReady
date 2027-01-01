# WitnessReady

Practice an Illinois unemployment appeal hearing out loud: answer a simulated referee, listen to the employer's side, wait your turn, respond, and hear how clearly you told your story.

**Status:** the website and browser practice work. The phone line is built and tested with simulated calls, but has not taken a real call yet.

This is a practice tool, not legal advice. It is not affiliated with any state agency. It comes with **three fictional cases**, and people can write their own. No lawyer has reviewed it. Do not enter real personal details.

## Run it

Needs Node.js 22.13 or later. No accounts or keys are required.

```bash
npm install
npm run build
npm start              # http://localhost:3000
```

For AI replies, copy `.env.example` to `.env` and set `GEMINI_API_KEY` ([create a key](https://aistudio.google.com/apikey)). Without a key, built-in rules are used. On Gemini's free tier, Google may use what callers say to improve its products.

While working on the website, run `npm run dev` and `npm run dev:web` in two terminals and open http://localhost:5173.

```bash
npm test
npm run demo:offline   # the hearing in a terminal
npm run phone:simulate # a scripted phone call, no Twilio account needed
```

## Take real calls

You need a Twilio account that is not on a trial, and a Twilio phone number.

1. In the Twilio Console, accept the Predictive and Generative AI/ML Features Addendum under the Voice settings. Conversation Relay requires it.
2. Make port 3000 reachable at a public `https://` address, for example with a tunnel.
3. Set `TWILIO_AUTH_TOKEN`, `PUBLIC_URL` and `TWILIO_PHONE_NUMBER` in `.env`, then run `npm start`.
4. Set your number's voice webhook to `PUBLIC_URL/voice`, using POST.

Calls end after 10 minutes, after repeated silence, or when the caller says stop. The server takes 5 calls at once and rejects requests that Twilio did not sign. Twilio and its speech providers process the call audio.

## Host it

[docs/deploy.md](docs/deploy.md) has the steps for free hosting on Render, with accounts in a Turso database. `render.yaml` holds the settings.

Anywhere else, one Node process serves everything. Set `NODE_ENV=production`, and `TRUST_PROXY=last` if one ordinary proxy sits in front. Accounts and history go to `TURSO_DATABASE_URL` if it is set, and otherwise to one SQLite file (`DATABASE_PATH`). If the database is unreachable, guest practice and phone calls still work.

## How it fits together

```
Phone    -> Twilio Conversation Relay -> phone-line.js -> phone.js ------------+
                                                                               +-> hearing.js -> guards.js
Browser  -> WebSocket /api/practice   -> server.js     -> browser-practice.js -+        |
         -> JSON /api                 -> api.js -> store.js (SQLite or Turso)              instant.js, model.js (Gemini)
```

Both channels run the same `Hearing`, so the safety rules apply everywhere.

## Voices

Every line that is the same in each hearing is recorded ahead of time with Gemini's speech model and saved in `web/public/voices`, so it plays with no wait. `npm run voices` records whatever is missing after a line changes (it needs `ffmpeg`), and checks each recording by transcribing it. A test fails if a recording is missing.

The referee's follow-up questions and the guide's feedback come from a written list in `src/remarks.js`. The AI picks the line that fits, code checks that it does, and the caller's own words are shown on screen beside it. In a case that someone wrote, the browser's own voice reads their words. The voices are AI, and the guide says so at the start of each hearing.

## Cases people write

Someone describes what happened and what the employer says. A draft puts that into facts and employer lines, and the person edits and approves every line. The case is saved for 48 hours under a random key, with a six-digit code for the phone line, and is not linked to an account.

- A case marked as real never reaches Gemini, in drafting or in the hearing. Google's terms say not to send personal information to the free tier.
- The words of a real case are read by the browser's own voice, never sent to be voiced.
- Each line Gemini drafts must quote the description and add no date or number. Employer lines may quote only what the person says the employer says.
- Text that looks like an ID number, phone number or email address is refused.

## Safety rules enforced in code

- The employer can only say pre-written lines. Built-in rules pick the answer to common questions instantly. Gemini picks for unusual ones. Neither writes new lines.
- Every employer line needs a source label, or it is blocked.
- The referee's follow-ups are written ahead of time. None mentions a date, time or number, and code removes any that would assume something the caller did not say.
- Feedback must quote the caller word for word, and its comments are written ahead of time without legal advice or predictions.
- The server keeps the transcript in memory only and clears it when the session ends. The database has no column for anything a caller said. It holds a case someone wrote only until that case expires or is deleted. Logs contain event names only.

## Accounts

Passwords are hashed with scrypt. Sign-in tokens are random, stored as hashes, and sent in HttpOnly cookies. Requests that change something must come from the same site, and password guesses are rate limited. A new account starts once its emailed 6-digit code is entered (15 minutes, 5 tries), if `BREVO_API_KEY` and `EMAIL_FROM` are set. Continue with Google appears if `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set, and uses the OpenID Connect server flow with PKCE. Accounts with a password get a one-time recovery code for resets.

## Layout

| Path | Job |
|---|---|
| `src/cases` | The fictional cases and every line an employer can say |
| `src/remarks.js` | Every follow-up question and feedback comment the AI may pick |
| `src/voices.js` | Which lines are recorded, and by whom |
| `src/drafting.js` | Turning a description into a draft case, and checking it |
| `src/hearing.js`, `src/guards.js` | Hearing stages and safety checks |
| `src/instant.js`, `src/model.js` | Instant answers, Gemini calls and the offline stand-in |
| `src/closest.js` | Finding the approved answer that fits a question, without AI, in cases people write |
| `src/phone-line.js`, `src/phone.js` | Twilio's webhook and socket; one phone call |
| `src/browser-practice.js` | One browser practice |
| `src/api.js`, `src/store.js`, `src/passwords.js`, `src/limits.js` | Accounts, history and rate limits |
| `src/server.js`, `src/site.js`, `src/start.js` | The server, the built website, and startup |
| `web/src` | The website: `pages`, `components`, `lib`, `styles` |
| `design/scenes` | The code that draws the background scenes |

## License

MIT
