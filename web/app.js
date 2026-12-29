const $ = selector => document.querySelector(selector);
const mic = $('#mic'), form = $('#questionForm'), voice = $('#voice');
let ready = false, llmReady = false, active = false, busy = false, sequence = 0;
let history = [], transcript = [], context, stream, input, node, source;
let frames = [], samples = 0, quiet = 0, voiced = 0, clipURL, controller;
let healthTimer, pageActive = true;
const canRecord = !!(navigator.mediaDevices?.getUserMedia && (window.AudioContext || window.webkitAudioContext));
function display(title, hint) {
  $('h1').textContent = title; $('#hint').textContent = hint;
  $('.orb').classList.toggle('active', active || busy);
  mic.classList.toggle('on', active); $('#mic span').textContent = active ? '인식 중지' : '음성 인식 시작';
  mic.disabled = !canRecord || !ready || (busy && !active);
  $('#questionForm button').disabled = busy;
  $('#questionForm button').textContent = $('#conversation').checked && llmReady ? '보내기' : '기록하기';
  $('#status').textContent = ready ? 'Whisper large-v3-turbo · MeloTTS-Korean' : '음성 모델 서버 준비 중';
  $('#status').classList.toggle('ok', ready);
}
function idle() {
  display('말하면 글로 옮겨 드려요', !canRecord ? '이 브라우저에서 마이크를 사용할 수 없어요. HTTPS 주소를 기본 브라우저로 열거나 직접 입력해 주세요.' :
    ready ? '마이크 권한을 허용하고 말씀해 주세요. 음성은 운영자의 Mac에서 처리합니다.' : '모델 서버에 연결하고 있어요. 준비가 끝나면 마이크를 사용할 수 있습니다.');
}
async function check() {
  clearTimeout(healthTimer);
  try {
    const r = await fetch('/api/status', { signal: AbortSignal.timeout(15000) });
    const s = await r.json(); if (!r.ok) throw Error(s.error);
    const changed = ready !== !!s.speechReady;
    ready = !!s.speechReady; llmReady = !!s.ready;
    $('#connectionHint').textContent = ready ? `STT: ${s.stt} / TTS: ${s.tts} / 답변: ${s.model}` : s.speechStatus;
    if (!busy && !active && (changed || !ready)) {
      idle(); if (!ready) $('#hint').textContent = s.speechStatus || '음성 모델을 준비하고 있습니다.';
    }
  } catch (e) {
    ready = llmReady = false;
    $('#connectionHint').textContent = e.message || 'Mac 모델 서버를 확인해 주세요.';
    if (!busy && !active) display('모델 서버 연결 대기 중', '운영자의 Mac 모델 서버가 켜져 있어야 합니다. 잠시 후 자동으로 다시 연결합니다.');
  } finally { if (pageActive) healthTimer = setTimeout(check, ready ? 15000 : 5000); }
}
function draw() {
  const log = $('#log'); log.textContent = history.length ? '' : '아직 기록이 없어요.';
  for (const m of history) { const d = document.createElement('div'); d.textContent = (m.role === 'user' ? '나 · ' : 'AI · ') + m.content; log.append(d); }
  log.scrollTop = log.scrollHeight;
}
function record(text) {
  transcript.push(text); $('#transcript').value = transcript.join('\n');
  $('#transcript').scrollTop = $('#transcript').scrollHeight;
  history.push({ role: 'user', content: text }); draw();
}
function releaseMic() {
  if (node) { node.onaudioprocess = null; node.disconnect(); node = null; }
  input?.disconnect(); input = null; stream?.getTracks().forEach(t => t.stop()); stream = null;
  frames = []; samples = quiet = voiced = 0;
}
function cancelVoice() {
  voice.onended = voice.onerror = voice.onpause = voice.onplay = null; voice.pause(); voice.removeAttribute('src'); voice.load(); voice.hidden = true;
  if (clipURL) URL.revokeObjectURL(clipURL); clipURL = null;
}
function stop() {
  active = false; sequence++; controller?.abort(); releaseMic(); cancelVoice(); busy = false; $('#skip').hidden = true; idle();
}
function pcmAt16k(chunks, size, rate) {
  const joined = new Float32Array(size); let offset = 0;
  for (const chunk of chunks) { joined.set(chunk, offset); offset += chunk.length; }
  if (rate === 16000) return joined;
  const ratio = rate / 16000, out = new Float32Array(Math.floor(size / ratio));
  for (let i = 0; i < out.length; i++) {
    const from = Math.floor(i * ratio), to = Math.max(from + 1, Math.floor((i + 1) * ratio)); let sum = 0;
    for (let j = from; j < to && j < joined.length; j++) sum += joined[j];
    out[i] = sum / (to - from);
  }
  return out;
}
async function listen() {
  if (!active || busy || stream) return;
  const id = sequence;
  try {
    const Audio = window.AudioContext || window.webkitAudioContext;
    context ??= new Audio({ sampleRate: 16000 }); await context.resume();
    const acquired = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    if (!active || id !== sequence) { acquired.getTracks().forEach(t => t.stop()); return; }
    stream = acquired; input = context.createMediaStreamSource(stream);
    node = context.createScriptProcessor(4096, 1, 1); input.connect(node); node.connect(context.destination);
    frames = []; samples = quiet = voiced = 0;
    node.onaudioprocess = event => {
      if (!active || busy) return;
      const a = event.inputBuffer.getChannelData(0).slice();
      const rms = Math.sqrt(a.reduce((sum, x) => sum + x * x, 0) / a.length);
      if (rms > 0.008) { voiced += a.length; quiet = 0; } else quiet += a.length;
      frames.push(a); samples += a.length;
      if (!voiced && samples > context.sampleRate) { samples -= frames.shift().length; }
      if ((voiced > context.sampleRate * 0.2 && quiet > context.sampleRate * 0.8) || samples >= context.sampleRate * 29) {
        const pcm = pcmAt16k(frames, samples, context.sampleRate); releaseMic(); process(pcm);
      }
    };
    display('듣고 있어요', '말씀을 마치고 잠시 멈추면 Whisper가 한국어를 인식합니다. 한 번에 최대 30초씩 처리합니다.');
  } catch (e) {
    active = false; releaseMic();
    display('마이크를 사용할 수 없어요', e.name === 'NotAllowedError' ? '브라우저에서 마이크 사용을 허용하고 다시 시작해 주세요.' : '마이크 연결과 HTTPS 접속을 확인하거나 직접 입력해 주세요.');
  }
}
mic.onclick = () => {
  if (active) {
    active = false;
    if (!busy && samples && voiced) { const pcm = pcmAt16k(frames, samples, context.sampleRate); releaseMic(); process(pcm); }
    else stop();
  } else { active = true; sequence++; cancelVoice(); listen(); }
};
async function request(route, body, signal) {
  const r = await fetch('/api/' + route, { method: 'POST', headers: { 'X-Sori': '1', 'Content-Type': body instanceof Float32Array ? 'application/octet-stream' : 'application/json' }, body: body instanceof Float32Array ? body : JSON.stringify(body), signal });
  if (!r.ok) { let error; try { error = (await r.json()).error; } catch {} throw Error(error || '모델 서버 응답을 확인해 주세요.'); }
  return r;
}
async function speak(text, id) {
  display('MeloTTS가 음성을 만들고 있어요', '한국어 음성을 준비합니다.');
  const r = await request('speak', text, controller.signal), blob = await r.blob(); if (id !== sequence) return;
  clipURL = URL.createObjectURL(blob); voice.src = clipURL; voice.hidden = false;
  voice.onplay = () => { if (id !== sequence) return; releaseMic(); busy = true; display('MeloTTS 음성을 재생하고 있어요', text); };
  voice.onpause = () => { if (id !== sequence || voice.ended) return; busy = active = false; $('#skip').hidden = true; display('음성을 일시 정지했어요', '재생을 계속하거나 다음 내용을 입력할 수 있어요.'); };
  voice.onended = () => { if (id !== sequence) return; busy = false; $('#skip').hidden = true; idle(); listen(); };
  voice.onerror = () => { if (id !== sequence) return; busy = false; active = false; display('음성을 재생하지 못했어요', '아래 재생 버튼으로 다시 시도해 주세요.'); };
  $('#skip').hidden = false; display('MeloTTS 음성을 재생하고 있어요', text);
  try { await voice.play(); } catch { busy = false; active = false; $('#skip').hidden = true; display('답변 음성이 준비됐어요', '브라우저에서 자동 재생이 차단됐어요. 아래 재생 버튼을 눌러 주세요.'); }
}
async function process(value) {
  releaseMic();
  const id = ++sequence; busy = true; controller?.abort(); controller = new AbortController(); cancelVoice();
  try {
    let text = value;
    if (value instanceof Float32Array) {
      display('Whisper가 음성을 인식하고 있어요', '녹음을 운영자의 Mac 모델 서버에서 처리합니다.');
      text = (await (await request('listen', value, controller.signal)).json()).text;
    }
    if (id !== sequence) return;
    if (!text.trim()) { busy = false; idle(); listen(); return; }
    record(text);
    if ($('#conversation').checked) {
      if (!llmReady) throw Error('AI 답변 모델이 준비되지 않았어요. 음성 인식 결과는 기록했습니다.');
      display('AI가 답변을 생각하고 있어요', text);
      const result = await (await request('reply', history.slice(-8), controller.signal)).json();
      if (id !== sequence) return;
      history.push({ role: 'assistant', content: result.text }); draw(); $('#answer').textContent = result.text; $('#answer').hidden = false;
      await speak(result.text, id);
    } else { busy = false; display('음성을 글로 기록했어요', text); listen(); }
  } catch (e) {
    if (id !== sequence) return; active = busy = false; releaseMic(); display('처리하지 못했어요', e.message);
  }
}
form.onsubmit = e => { e.preventDefault(); const text = $('#questionForm input').value.trim(); if (text && !busy) { $('#questionForm input').value = ''; process(text); } };
$('#readTranscript').onclick = () => { const text = $('#transcript').value.slice(-500); if (!text || busy || !ready) return; active = false; releaseMic(); controller = new AbortController(); busy = true; speak(text, ++sequence).catch(e => { busy = false; display('음성 생성 실패', e.message); }); };
$('#skip').onclick = stop;
$('#historyBtn').onclick = () => { $('#historyDialog').showModal(); draw(); };
$('#close').onclick = () => $('#historyDialog').close();
$('#clear').onclick = () => { stop(); history = []; transcript = []; $('#transcript').value = ''; $('#answer').hidden = true; draw(); };
$('#clearTranscript').onclick = () => { transcript = []; $('#transcript').value = ''; $('#copyHint').textContent = ''; };
$('#copyTranscript').onclick = async () => { try { await navigator.clipboard.writeText($('#transcript').value); $('#copyHint').textContent = '복사했어요.'; } catch { $('#transcript').focus(); $('#transcript').select(); $('#copyHint').textContent = '선택한 내용을 직접 복사해 주세요.'; } };
$('#type').onclick = () => $('#questionForm input').focus();
$('#conversation').onchange = () => { if (!active && !busy) idle(); };
$('#settingsBtn').onclick = () => $('#settingsDialog').showModal();
$('#settingsClose').onclick = () => $('#settingsDialog').close();
$('#connectLocal').onclick = check;
window.addEventListener('pagehide', () => { pageActive = false; clearTimeout(healthTimer); stop(); });
window.addEventListener('pageshow', () => { pageActive = true; check(); });
window.addEventListener('online', check);
idle(); check();
