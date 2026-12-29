import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('./app.js', import.meta.url), 'utf8');
function page(responses) {
  const nodes = new Map(), timers = [], events = {}, calls = [];
  function element() { return { textContent: '', hidden: false, disabled: false,
    classList: { toggle() {} }, append() {}, replaceWith() {}, close() {}, showModal() {}, focus() {} }; }
  const document = { querySelector(selector) {
    if (!nodes.has(selector)) nodes.set(selector, element()); return nodes.get(selector);
  }, createElement: element };
  const context = vm.createContext({ document, window: { addEventListener(name, fn) { events[name] = fn; } },
    AbortSignal, AbortController, TypeError, clearTimeout() {},
    setTimeout(fn, delay) { timers.push({ fn, delay }); return timers.length; },
    async fetch(url, options) {
      calls.push({ url, options }); const value = responses.shift();
      if (value instanceof Error) throw value;
      return { ok: true, json: async () => value };
    } });
  vm.runInContext(source, context);
  return { context, nodes, timers, events, calls };
}
const prepared = { ready: true, local: true, model: 'ministral-3:3b' };
const settled = () => new Promise(resolve => setImmediate(resolve));

test('connects to local AI on page load without a button click or API key', async () => {
  const p = page([prepared]); await settled();
  assert.equal(p.calls.length, 1);
  assert.equal(p.calls[0].url, 'http://127.0.0.1:8765/status');
  assert.equal(p.calls[0].options.targetAddressSpace, 'loopback');
  assert.equal(vm.runInContext('ready', p.context), true);
  assert.equal(p.nodes.get('#questionForm button').disabled, false);
  assert.equal(p.nodes.get('#status').textContent, '로컬 AI · ministral-3:3b');
});
test('retries automatically when local AI is initially unavailable', async () => {
  const p = page([new TypeError('offline'), prepared]); await settled();
  assert.equal(vm.runInContext('ready', p.context), false);
  const retry = p.timers.at(-1); assert.equal(retry.delay, 5000);
  await retry.fn();
  assert.equal(vm.runInContext('ready', p.context), true);
  assert.equal(p.calls.length, 2);
});
test('health checks do not overwrite a reply in progress', async () => {
  const p = page([prepared, prepared]); await settled();
  vm.runInContext("busy = true; $('h1').textContent = '답변을 생각하고 있어요';", p.context);
  await p.timers.at(-1).fn();
  assert.equal(p.nodes.get('h1').textContent, '답변을 생각하고 있어요');
});
