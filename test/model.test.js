import test from 'node:test';
import assert from 'node:assert/strict';
import { GoogleGenAI } from '@google/genai';
import { latenessCase } from '../src/cases/index.js';
import { GeminiModel } from '../src/model.js';
import { FOLLOW_UPS } from '../src/remarks.js';

// Uses the real SDK with a fake network, so request and reply handling are both tested.
function stub(t, reply, status = 'completed') {
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const request = new Request(input, init);
    requests.push(await request.json());
    return Response.json({
      id: 'test', object: 'interaction', model: 'gemini-3.5-flash-lite', status,
      steps: [{ type: 'model_output', content: [{ type: 'text', text: JSON.stringify(reply) }] }],
    });
  });
  return { model: new GeminiModel(new GoogleGenAI({ apiKey: 'test' })), requests };
}
const { answers } = latenessCase.employer;

test('asks Gemini to choose only from the pre-written answers, without storing the call', async (t) => {
  const { model, requests } = stub(t, { answer_id: 'A_WITNESS' });
  assert.equal(await model.pickAnswer({ question: 'Who else was there?', answers }), 'A_WITNESS');
  assert.deepEqual(requests.map((r) => r.model).sort(), ['gemini-3.1-flash-lite', 'gemini-3.5-flash-lite']);
  assert.ok(requests.every((r) => r.store === false));
  const [request] = requests;
  assert.equal(request.generation_config.thinking_level, 'minimal');
  assert.deepEqual(request.response_format.schema.properties.answer_id.enum, answers.map((a) => a.id));
});

test('rejects an answer that is not on the list', async (t) => {
  const { model } = stub(t, { answer_id: 'A_MADE_UP' });
  await assert.rejects(model.pickAnswer({ question: 'Why?', answers }));
});

test('rejects replies that did not complete', async (t) => {
  const { model } = stub(t, { question_id: 'F_ORDER' }, 'failed');
  await assert.rejects(model.followUp({ facts: [], statements: [], options: FOLLOW_UPS }), /failed/);
});

test('reads feedback items', async (t) => {
  const items = [{ quote: 'my bus broke down', note_id: 'N_FIRSTHAND' }];
  const { model } = stub(t, { items });
  assert.deepEqual(await model.feedback({ statements: [{ id: 'S1', topic: 'account', text: 'my bus broke down' }] }), items);
});

test('one failing model does not matter if the other replies', async (t) => {
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const { model } = await new Request(input, init).json();
    if (model === 'gemini-3.1-flash-lite') return Response.json({ error: { message: 'busy' } }, { status: 503 });
    return Response.json({
      id: 'test', object: 'interaction', model, status: 'completed',
      steps: [{ type: 'model_output', content: [{ type: 'text', text: '{"question_id":"F_NEXT"}' }] }],
    });
  });
  const model = new GeminiModel(new GoogleGenAI({ apiKey: 'test' }));
  assert.equal(await model.followUp({ facts: [], statements: [], options: FOLLOW_UPS }), 'F_NEXT');
});

test('warming up never fails', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('no network');
  });
  await new GeminiModel(new GoogleGenAI({ apiKey: 'test' })).warmUp();
});
