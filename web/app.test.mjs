import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('./app.js', import.meta.url), 'utf8');
function page(responses = [], { local = false, speech = true } = {}) {
  const nodes = new Map(), timers = [], events = {}, calls = [];
  let instance;
  class MockRecognition { constructor() { instance = this; } start() { this.onstart?.(); } abort() {} }
  const preferences = new Map(local ? [['sori-local-ai', '1']] : []);
  function element() { return { textContent: '', value: '', hidden: false, disabled: false,
    classList: { toggle() {} }, append() {}, replaceWith() {}, close() {}, showModal() {}, focus() {}, select() {} }; }
  const document = { querySelector(selector) {
    if (!nodes.has(selector)) nodes.set(selector, element()); return nodes.get(selector);
  }, createElement: element };
  const context = vm.createContext({ document, window: { SpeechRecognition: speech ? MockRecognition : undefined, addEventListener(name, fn) { events[name] = fn; } },
    localStorage: { getItem: key => preferences.get(key), setItem: (key, value) => preferences.set(key, value), removeItem: key => preferences.delete(key) },
    navigator: { clipboard: { writeText: async () => {} } },
    AbortSignal, AbortController, TypeError, clearTimeout() {},
    setTimeout(fn, delay) { timers.push({ fn, delay }); return timers.length; },
    async fetch(url, options) {
      calls.push({ url, options }); const value = responses.shift();
      if (value instanceof Error) throw value;
      return { ok: true, json: async () => value };
    } });
  vm.runInContext(source, context);
  return { context, nodes, timers, events, calls, recognition: instance };
}
const prepared = { ready: true, local: true, model: 'ministral-3:3b' };
const settled = () => new Promise(resolve => setImmediate(resolve));

test('automatically restores an explicitly selected local AI mode', async () => {
  const p = page([prepared], { local: true }); await settled();
  assert.equal(p.calls.length, 1);
  assert.equal(p.calls[0].url, 'http://127.0.0.1:8765/status');
  assert.equal(p.calls[0].options.targetAddressSpace, 'loopback');
  assert.equal(vm.runInContext('ready', p.context), true);
  assert.equal(p.nodes.get('#questionForm button').disabled, false);
  assert.equal(p.nodes.get('#status').textContent, '로컬 AI · ministral-3:3b');
});
test('retries automatically when local AI is initially unavailable', async () => {
  const p = page([new TypeError('offline'), prepared], { local: true }); await settled();
  assert.equal(vm.runInContext('ready', p.context), false);
  const retry = p.timers.at(-1); assert.equal(retry.delay, 5000);
  await retry.fn();
  assert.equal(vm.runInContext('ready', p.context), true);
  assert.equal(p.calls.length, 2);
});
test('health checks do not overwrite a reply in progress', async () => {
  const p = page([prepared, prepared], { local: true }); await settled();
  vm.runInContext("busy = true; $('h1').textContent = '답변을 생각하고 있어요';", p.context);
  await p.timers.at(-1).fn();
  assert.equal(p.nodes.get('h1').textContent, '답변을 생각하고 있어요');
});


test('speech recognition is available without a local server or any fetch', async () => {
  const p = page(); await settled();
  assert.equal(p.calls.length, 0);
  assert.equal(p.nodes.get('#mic').disabled, false);
  p.nodes.get('#mic').onclick();
  const interim = [{ transcript: '안녕' }]; interim.isFinal = false;
  p.recognition.onresult({ resultIndex: 0, results: [interim] });
  assert.equal(p.nodes.get('#interim').textContent, '안녕');
  const result = [{ transcript: '안녕하세요' }]; result.isFinal = true;
  p.recognition.onresult({ resultIndex: 0, results: [result] });
  assert.equal(p.nodes.get('#transcript').value, '안녕하세요');
  assert.equal(p.calls.length, 0);
});

test('unsupported browsers retain text entry and show guidance', async () => {
  const p = page([], { speech: false }); await settled();
  assert.equal(p.nodes.get('#mic').disabled, true);
  assert.equal(p.nodes.get('#questionForm button').disabled, false);
  assert.ok(p.nodes.get('#hint').textContent.includes('지원'));
  vm.runInContext("$('#questionForm input').value = '직접 입력한 문장';", p.context);
  p.nodes.get('#questionForm').onsubmit({ preventDefault() {} });
  assert.equal(p.nodes.get('#transcript').value, '직접 입력한 문장');
  assert.equal(p.calls.length, 0);
});

test('microphone denial gives a permission-specific message', () => {
  const p = page();
  p.recognition.onerror({ error: 'not-allowed' });
  assert.ok(p.nodes.get('#hint').textContent.includes('마이크 사용 권한'));
});
