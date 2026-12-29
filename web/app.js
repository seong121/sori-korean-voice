const $ = s => document.querySelector(s);
const mic = $('#mic'), form = $('#questionForm'), historyDialog = $('#historyDialog');
const settingsDialog = $('#settingsDialog');
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const LOCAL_URL = 'http://127.0.0.1:8765';
let ready = false, model = '', historyList = [], busy = false, active = false, listening = false;
let recognition, utterance, controller, generation = 0;
let checking = false, connectionTimer, pageActive = true;
let connectionMessage = '로컬 AI에 자동으로 연결하고 있어요.';
let localEnabled = false, transcriptParts = [];
try { localEnabled = localStorage.getItem('sori-local-ai') === '1'; } catch {}
function display(title, hint) {
  $('h1').textContent = title; $('#hint').textContent = hint;
  $('.orb').classList.toggle('active', active || !!utterance);
  mic.classList.toggle('on', active); $('#mic span').textContent = active ? '인식 중지' : ready ? '대화 시작' : '음성 인식 시작';
  mic.disabled = !Recognition || (busy && !active);
  $('#questionForm button').disabled = busy;
  $('#questionForm button').textContent = ready ? '보내기' : '기록하기';
  $('#status').textContent = ready ? `로컬 AI · ${model}` : Recognition ? '설치 없이 음성 인식' : '음성 인식 미지원 브라우저';
  $('#status').classList.toggle('ok', !!Recognition || ready);
}
function idle() {
  display(ready ? '무엇이든 물어보세요' : '말하면 글로 옮겨 드려요',
    ready ? '말하거나 글로 질문해 주세요.' : Recognition ?
      '별도 설치 없이 마이크를 눌러 시작하세요. 인식한 내용은 아래에 기록됩니다.' :
      '이 브라우저에서는 음성 인식을 지원하지 않아요. 지원 브라우저로 열거나 직접 입력해 주세요.');
}
function record(text) {
  transcriptParts.push(text);
  $('#transcript').value = transcriptParts.join('\n');
  $('#transcript').scrollTop = $('#transcript').scrollHeight;
  $('#interim').textContent = '';
  historyList.push({ role: 'user', content: text }); draw();
  display(active ? '듣고 있어요' : '글로 기록했어요', active ? '말씀하신 내용을 계속 기록할게요. 중지하려면 인식 중지를 눌러 주세요.' : '인식한 내용은 복사하거나 지울 수 있어요.');
}
function draw() {
  const log = $('#log'); log.textContent = historyList.length ? '' : '아직 대화가 없어요.';
  for (const m of historyList) {
    const d = document.createElement('div');
    d.textContent = (m.role === 'user' ? '나 · ' : '도우미 · ') + m.content; log.append(d);
  }
  log.scrollTop = log.scrollHeight;
}
function cancelVoice() {
  if (utterance) utterance.onend = utterance.onerror = null;
  utterance = null; window.speechSynthesis?.cancel();
}
function stop() {
  generation++; active = false; controller?.abort(); recognition?.abort();
  cancelVoice(); busy = false; $('#skip').hidden = true; idle();
}
function listen() {
  if (!active || busy || listening) return;
  try { recognition.start(); display('듣고 있어요', ready ? '말씀을 마치면 자동으로 답할게요.' : '말씀하신 내용을 글로 기록할게요.'); }
  catch { active = false; idle(); }
}
if (Recognition) {
  recognition = new Recognition(); recognition.lang = 'ko-KR';
  recognition.interimResults = true; recognition.continuous = false;
  recognition.onstart = () => { listening = true; };
  recognition.onresult = e => {
    if (!active || busy) return;
    const final = [], interim = [];
    for (let i = e.resultIndex ?? 0; i < e.results.length; i++) {
      const text = e.results[i][0].transcript.trim();
      if (text) (e.results[i].isFinal ? final : interim).push(text);
    }
    $('#interim').textContent = interim.join(' ');
    if (final.length) {
      const text = final.join(' '); record(text);
      if (ready) turn(text, true);
    }
  };
  recognition.onend = () => { listening = false; if (active && !busy) setTimeout(listen, 300); };
  recognition.onerror = e => {
    if (['aborted', 'no-speech'].includes(e.error)) return;
    active = false;
    const messages = { 'not-allowed': '마이크 사용 권한을 허용하고 다시 시작해 주세요.', 'service-not-allowed': '브라우저의 음성 인식 서비스를 사용할 수 없어요. 다른 지원 브라우저에서 열어 주세요.', 'audio-capture': '마이크를 찾을 수 없어요. 연결 상태를 확인해 주세요.', network: '음성 인식 서비스에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.' };
    display('음성 인식을 사용할 수 없어요', messages[e.error] || '마이크 권한과 네트워크를 확인하거나 글로 입력해 주세요.');
  };
}
mic.onclick = () => { if (active) return stop(); active = true; cancelVoice(); listen(); };
$('#historyBtn').onclick = () => { historyDialog.showModal(); draw(); };
$('#close').onclick = () => historyDialog.close();
$('#clear').onclick = () => { stop(); historyList = []; transcriptParts = []; $('#transcript').value = ''; $('#interim').textContent = ''; $('#answer').hidden = true; $('#replay').hidden = true; draw(); };
$('#type').onclick = () => $('#questionForm input').focus();
$('#settingsBtn').onclick = () => { stop(); settingsDialog.showModal(); };
$('#settingsClose').onclick = () => settingsDialog.close();
async function connectLocal(manual = false) {
  if (!localEnabled || checking || !pageActive) return;
  clearTimeout(connectionTimer); checking = true;
  const button = $('#connectLocal'); button.disabled = true;
  $('#connectionHint').textContent = '로컬 AI에 자동으로 연결하고 있어요. 최초 접근 권한 요청이 나오면 허용해 주세요.';
  const wasReady = ready;
  try {
    const response = await fetch(LOCAL_URL + '/status', {
      targetAddressSpace: 'loopback', signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw Error('로컬 서버 응답을 확인해 주세요.');
    const status = await response.json();
    if (!localEnabled || !pageActive) return;
    if (!status.local || !status.ready) throw Error(status.status || '로컬 AI가 준비되면 자동으로 연결됩니다.');
    ready = true; model = status.model;
    $('#connectionHint').textContent = `연결 완료 · ${model} · API 키 없이 사용할 수 있어요.`;
    if (manual) settingsDialog.close();
    if (!busy && !active && (!wasReady || manual)) idle();
  } catch (error) {
    ready = false;
    connectionMessage = error instanceof TypeError || error.name === 'TimeoutError' ?
      '자동으로 다시 연결하고 있어요. 최초 기기 접근 권한은 허용해 주세요. 계속 연결되지 않으면 연결 상태에서 로컬 화면을 열 수 있어요.' : error.message;
    $('#connectionHint').textContent = connectionMessage;
    if (!busy && !active) idle();
  } finally {
    checking = false; button.disabled = false;
    if (pageActive && localEnabled) connectionTimer = setTimeout(connectLocal, ready ? 15000 : 5000);
  }
}
$('#connectLocal').onclick = () => { localEnabled = true; try { localStorage.setItem('sori-local-ai', '1'); } catch {} connectLocal(true); };
$('#disconnectLocal').onclick = () => { stop(); localEnabled = ready = false; clearTimeout(connectionTimer); try { localStorage.removeItem('sori-local-ai'); } catch {} settingsDialog.close(); idle(); };
$('#copyTranscript').onclick = async () => {
  if (!$('#transcript').value) return;
  try { await navigator.clipboard.writeText($('#transcript').value); $('#copyHint').textContent = '복사했어요.'; }
  catch { $('#transcript').focus(); $('#transcript').select(); $('#copyHint').textContent = '텍스트를 선택했어요. 직접 복사해 주세요.'; }
};
$('#clearTranscript').onclick = () => { transcriptParts = []; $('#transcript').value = ''; $('#interim').textContent = ''; $('#copyHint').textContent = ''; };
form.onsubmit = e => {
  e.preventDefault(); const text = $('#questionForm input').value.trim();
  if (text && !busy) { $('#questionForm input').value = ''; record(text); if (ready) turn(text, true); }
};
$('#skip').onclick = stop;
const replay = document.createElement('button'); replay.id = 'replay'; replay.textContent = '답변 다시 듣기'; replay.hidden = true;
$('#voice').replaceWith(replay);
replay.onclick = () => { active = false; recognition?.abort(); read($('#answer').textContent, generation); };
function read(text, id) {
  cancelVoice();
  if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
    busy = false; active = false; display('도우미의 답변', '이 브라우저에서는 음성 출력이 지원되지 않아요.'); return;
  }
  utterance = new SpeechSynthesisUtterance(text); utterance.lang = 'ko-KR'; utterance.rate = 1;
  const korean = speechSynthesis.getVoices().find(v => v.lang.toLowerCase().startsWith('ko'));
  if (korean) utterance.voice = korean;
  utterance.onend = () => { if (id !== generation) return; utterance = null; busy = false; $('#skip').hidden = true; idle(); listen(); };
  utterance.onerror = () => { if (id !== generation) return; utterance = null; busy = false; active = false; $('#skip').hidden = true; display('도우미의 답변', '음성을 재생하지 못했어요. 답변 다시 듣기를 눌러 주세요.'); };
  busy = true; display('말하고 있어요', '음성이 끝나면 다음 질문을 할 수 있어요.'); $('#skip').hidden = false;
  speechSynthesis.speak(utterance);
}
async function turn(text, recorded = false) {
  const id = ++generation; busy = true; recognition?.abort(); cancelVoice();
  controller?.abort(); controller = new AbortController();
  $('#answer').hidden = replay.hidden = true;
  if (!recorded) historyList.push({ role: 'user', content: text }); draw(); display('답변을 생각하고 있어요', text);
  try {
    const response = await fetch(LOCAL_URL + '/reply', {
      method: 'POST', headers: { 'X-Sori': '1', 'Content-Type': 'application/json' },
      body: JSON.stringify(historyList.slice(-8)), signal: controller.signal, targetAddressSpace: 'loopback',
    });
    const result = await response.json(); if (id !== generation) return;
    if (!response.ok) throw Error(result.error || '답변을 받지 못했어요.');
    historyList.push({ role: 'assistant', content: result.text }); draw();
    $('#answer').textContent = result.text; $('#answer').hidden = replay.hidden = false;
    read(result.text, id);
  } catch (error) {
    if (id !== generation) return;
    busy = false; active = false; if (error instanceof TypeError) { ready = false; display('로컬 AI 연결이 끊겼어요', '자동으로 다시 연결합니다. 최초 브라우저 접근 권한은 허용해 주세요.'); }
    else display('처리하지 못했어요', error.message);
  }
}
window.addEventListener('pagehide', () => { pageActive = false; clearTimeout(connectionTimer); stop(); });
window.addEventListener('pageshow', () => { pageActive = true; connectLocal(); });
window.addEventListener('online', () => connectLocal());
window.speechSynthesis?.getVoices();
idle();
connectLocal();
