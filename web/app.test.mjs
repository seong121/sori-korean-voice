import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source = fs.readFileSync(new URL('./app.js', import.meta.url), 'utf8');
const status = { speechReady: true, ready: true, model: 'ministral-3:3b', stt: 'large-v3-turbo', tts: 'myshell-ai/MeloTTS-Korean' };
function page({ microphoneError, offline = false } = {}) {
  const nodes = new Map(), calls = [], timers = [];
  function element() { return { textContent: '', value: '', checked: false, disabled: false, hidden: false,
    classList: { toggle() {} }, append() {}, focus() {}, select() {}, pause() {}, load() {}, removeAttribute() {},
    async play() {}, close() {}, showModal() {} }; }
  const document = { querySelector(s) { if (!nodes.has(s)) nodes.set(s, element()); return nodes.get(s); }, createElement: element };
  class Audio { constructor() { this.sampleRate = 16000; } async resume() {} createMediaStreamSource() { return { connect() {}, disconnect() {} }; } createScriptProcessor() { return { connect() {}, disconnect() {} }; } }
  const context = vm.createContext({ document, window: { AudioContext: Audio, addEventListener() {} },
    navigator: { mediaDevices: { async getUserMedia() { if (microphoneError) throw microphoneError; return { getTracks: () => [{ stop() {} }] }; } }, clipboard: { async writeText() {} } },
    AbortSignal, AbortController, Float32Array, URL: { createObjectURL: () => 'blob:test', revokeObjectURL() {} },
    clearTimeout() {}, setTimeout(fn, delay) { timers.push({ fn, delay }); },
    async fetch(url, options) {
      calls.push({ url, options }); if (offline) throw Error('offline');
      const value = url.endsWith('/status') ? status : url.endsWith('/listen') ? { text: '안녕하세요' } : { text: '반갑습니다' };
      return { ok: true, json: async () => value, blob: async () => new Blob(['RIFF']) };
    } });
  vm.runInContext(source, context);
  return { context, nodes, calls, timers };
}
const settled = () => new Promise(resolve => setImmediate(resolve));

test('visitors connect to the shared same-origin model API without localhost', async () => {
  const p = page(); await settled(); assert.equal(p.calls[0].url, '/api/status');
  assert.equal(p.nodes.get('#mic').disabled, false);
  assert.ok(!source.includes('127.0.0.1') && !source.includes('SpeechRecognition') && !source.includes('speechSynthesis'));
});
test('audio is sent to Whisper and its result is recorded', async () => {
  const p = page(); await settled(); await vm.runInContext('process(new Float32Array(16000).fill(0.1))', p.context);
  const call = p.calls.find(c => c.url === '/api/listen'); assert.ok(call.options.body instanceof Float32Array);
  assert.equal(call.options.headers['Content-Type'], 'application/octet-stream');
  assert.equal(p.nodes.get('#transcript').value, '안녕하세요');
});
test('MeloTTS uses server-generated audio instead of browser synthesis', async () => {
  const p = page(); await settled(); vm.runInContext("$('#transcript').value = '안녕하세요';", p.context);
  await p.nodes.get('#readTranscript').onclick(); await settled();
  assert.ok(p.calls.some(c => c.url === '/api/speak')); assert.equal(p.nodes.get('#voice').src, 'blob:test');
});
test('PCM is resampled to the 16kHz rate expected by Whisper', () => {
  const p = page(); const audio = vm.runInContext('pcmAt16k([new Float32Array(48000).fill(0.25)], 48000, 48000)', p.context);
  assert.equal(audio.length, 16000); assert.ok(audio.every(x => Math.abs(x - 0.25) < 0.00001));
});
test('microphone denial gives guidance without submitting audio', async () => {
  const error = new Error('denied'); error.name = 'NotAllowedError'; const p = page({ microphoneError: error }); await settled();
  p.nodes.get('#mic').onclick(); await settled(); assert.ok(p.nodes.get('#hint').textContent.includes('마이크 사용을 허용'));
  assert.equal(p.calls.filter(c => c.url === '/api/listen').length, 0);
});
test('offline model server is shown clearly and health checks retry', async () => {
  const p = page({ offline: true }); await settled(); assert.equal(p.nodes.get('#mic').disabled, true);
  assert.ok(p.nodes.get('h1').textContent.includes('연결 대기')); assert.equal(p.timers.at(-1).delay, 5000);
});
