const $ = s => document.querySelector(s);
const mic = $('#mic'), form = $('#questionForm'), historyDialog = $('#historyDialog');
const settingsDialog = $('#settingsDialog');
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const LOCAL_URL = 'http://127.0.0.1:8765';
let ready = false, model = '', historyList = [], busy = false, active = false, listening = false;
let recognition, utterance, controller, generation = 0;
let checking = false, connectionTimer, pageActive = true;
let connectionMessage = '로컬 AI에 자동으로 연결하고 있어요.';
function display(title, hint) {
  $('h1').textContent = title; $('#hint').textContent = hint;
  $('.orb').classList.toggle('active', active || !!utterance);
  mic.classList.toggle('on', active); $('#mic span').textContent = active ? '대화 종료' : '대화 시작';
  mic.disabled = !ready || !Recognition || (busy && !active);
  $('#questionForm button').disabled = !ready || busy;
  $('#status').textContent = ready ? `로컬 AI · ${model}` : '로컬 AI 자동 연결 중';
  $('#status').classList.toggle('ok', !!ready);
}
function idle() {
  display(ready ? '무엇이든 물어보세요' : '한국어로 편하게 이야기해요',
    !ready ? connectionMessage :
      Recognition ? '말하거나 글로 질문해 주세요.' : '이 브라우저에서는 아래에 글로 질문해 주세요.');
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
  try { recognition.start(); display('듣고 있어요', '말씀을 마치면 자동으로 답할게요.'); }
  catch { active = false; idle(); }
}
if (Recognition) {
  recognition = new Recognition(); recognition.lang = 'ko-KR';
  recognition.interimResults = false; recognition.continuous = false;
  recognition.onstart = () => { listening = true; };
  recognition.onresult = e => {
    const text = e.results[0][0].transcript.trim(); if (active && !busy && text) turn(text);
  };
  recognition.onend = () => { listening = false; if (active && !busy) setTimeout(listen, 300); };
  recognition.onerror = e => {
    if (['aborted', 'no-speech'].includes(e.error)) return;
    active = false;
    display('음성 인식을 사용할 수 없어요', '마이크 권한과 네트워크를 확인하거나 글로 입력해 주세요.');
  };
}
mic.onclick = () => { if (active) return stop(); active = true; cancelVoice(); listen(); };
$('#historyBtn').onclick = () => { historyDialog.showModal(); draw(); };
$('#close').onclick = () => historyDialog.close();
$('#clear').onclick = () => { stop(); historyList = []; $('#answer').hidden = true; $('#replay').hidden = true; draw(); };
$('#type').onclick = () => $('#questionForm input').focus();
$('#settingsBtn').onclick = () => { stop(); settingsDialog.showModal(); };
$('#settingsClose').onclick = () => settingsDialog.close();
async function connectLocal(manual = false) {
  if (checking || !pageActive) return;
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
    if (!status.local || !status.ready) throw Error(status.status || '로컬 AI가 준비되면 자동으로 연결됩니다.');
    ready = true; model = status.model;
    $('#connectionHint').textContent = `연결 완료 · ${model} · API 키 없이 사용할 수 있어요.`;
    if (manual) settingsDialog.close();
    if (!busy && (!wasReady || manual)) idle();
  } catch (error) {
    ready = false;
    connectionMessage = error instanceof TypeError || error.name === 'TimeoutError' ?
      '자동으로 다시 연결하고 있어요. 최초 기기 접근 권한은 허용해 주세요. 계속 연결되지 않으면 연결 상태에서 로컬 화면을 열 수 있어요.' : error.message;
    $('#connectionHint').textContent = connectionMessage;
    if (!busy) idle();
  } finally {
    checking = false; button.disabled = false;
    if (pageActive) connectionTimer = setTimeout(connectLocal, ready ? 15000 : 5000);
  }
}
$('#connectLocal').onclick = () => connectLocal(true);
form.onsubmit = e => {
  e.preventDefault(); const text = $('#questionForm input').value.trim();
  if (text && ready && !busy) { $('#questionForm input').value = ''; turn(text); }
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
async function turn(text) {
  const id = ++generation; busy = true; recognition?.abort(); cancelVoice();
  controller?.abort(); controller = new AbortController();
  $('#answer').hidden = replay.hidden = true;
  historyList.push({ role: 'user', content: text }); draw(); display('답변을 생각하고 있어요', text);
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
