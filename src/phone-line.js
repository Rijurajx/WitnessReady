import twilio from 'twilio';
import { WebSocketServer } from 'ws';
import { CASES } from './cases/index.js';
import { PhoneCall, VOICES } from './phone.js';

const MAX_BODY = 20_000;
// Words the speech recognition should expect.
const HINTS = [
  ...CASES.flatMap(({ player, employer, choice }) => [choice.say, player.first, employer.name]),
  'my case', 'Ms. Morgan', 'Mr. Morgan', 'Lakeside Grocery', 'Bluebird Laundry', 'Northline Parcel', 'Dana', 'holiday schedule', 'evening shifts', 'handbook', 'written warning', 'verbal warning', 'swear', 'affirm',
].join(',');

/** The instructions Twilio follows when a call arrives. */
function callInstructions(socketUrl) {
  const response = new twilio.twiml.VoiceResponse();
  response.connect().conversationRelay({
    url: socketUrl,
    language: 'en-US',
    ttsProvider: 'Google',
    voice: VOICES.guide,
    interruptible: 'none', // each line sets its own
    interruptSensitivity: 'medium',
    ignoreBackchannel: true, // "uh-huh" is not an interruption
    turnDetection: true,
    turnMinSilence: 800, // people pause while giving testimony
    speechTimeout: 3000,
    dtmfDetection: true, // for the code of a case written on the website
    reportInputDuringAgentSpeech: 'dtmf',
    hints: HINTS,
    events: 'speaker-events',
  });
  return response.toString();
}

/**
 * Answers Twilio: the /voice webhook and the /call socket.
 * `publicUrl` is the https address Twilio calls, for example https://example.ngrok.app
 */
export function createPhoneLine({ authToken, publicUrl, createModel, findCase, log = () => {}, timing, maxCalls = 5 }) {
  if (!authToken) throw new Error('TWILIO_AUTH_TOKEN is required');
  const base = new URL(publicUrl);
  if (base.protocol !== 'https:') throw new Error('PUBLIC_URL must start with https://');
  const httpBase = base.origin;
  const socketBase = `wss://${base.host}`;
  const calls = new Set();

  const signed = (req, urls, params) => {
    const signature = req.headers['x-twilio-signature'];
    return Boolean(signature) && urls.some((url) => twilio.validateRequest(authToken, signature, url, params));
  };

  async function handle(req, res) {
    const reply = (status, body = '', type = 'text/plain') => res.writeHead(status, { 'content-type': type }).end(body);
    if (req.method !== 'POST') return reply(405);

    let body = '';
    try {
      for await (const chunk of req) {
        body += chunk;
        if (body.length > MAX_BODY) return reply(413);
      }
    } catch {
      return; // the request was cut off
    }
    const params = Object.fromEntries(new URLSearchParams(body));
    if (!signed(req, [`${httpBase}/voice`], params)) return reply(403);

    if (calls.size >= maxCalls) {
      const busy = new twilio.twiml.VoiceResponse();
      busy.say('Hearing practice is busy right now. Please call back in a few minutes.');
      return reply(200, busy.toString(), 'text/xml');
    }
    reply(200, callInstructions(`${socketBase}/call`), 'text/xml');
  }

  const sockets = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });
  function upgrade(req, socket, head, refuse) {
    // Twilio's docs say to check the request URL but do not say which scheme it signs.
    if (!signed(req, [`${socketBase}/call`, `${httpBase}/call`], {})) return refuse('403 Forbidden');
    if (calls.size >= maxCalls) return refuse('503 Service Unavailable');
    sockets.handleUpgrade(req, socket, head, connect);
  }

  function connect(ws) {
    const call = new PhoneCall({
      send: (message) => ws.readyState === ws.OPEN && ws.send(JSON.stringify(message)),
      model: createModel(),
      findCase,
      log,
      timing,
    });
    calls.add(call);
    log('call started');
    ws.on('message', async (data) => {
      try {
        await call.receive(JSON.parse(data));
      } catch (error) {
        log('message failed', error.name);
      }
    });
    ws.on('error', (error) => log('socket error', error.code ?? error.name));
    ws.on('close', () => {
      call.close();
      calls.delete(call);
      log('call ended');
    });
  }

  /** Ends every call. */
  const close = () => {
    for (const ws of sockets.clients) ws.terminate();
  };
  return { handle, upgrade, close };
}
