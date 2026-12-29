# 소리 · 한국어 음성 대화

**Whisper large-v3-turbo**로 한국어를 인식하고, **MeloTTS-Korean**으로 음성을 생성하는 웹 서비스입니다. 방문자는 사이트에서 마이크 권한만 허용하면 되며 별도 앱·모델·API 키를 설치하거나 준비할 필요가 없습니다.

[웹사이트 열기](https://web-blush-two-52.vercel.app) · [서버 운영 및 배포 안내](web/README.md)

## 사용 모델

| 역할 | 모델 | 실행 위치 |
| --- | --- | --- |
| STT · 음성 → 텍스트 | Whisper large-v3-turbo | 운영자 Mac · faster-whisper / CTranslate2 CPU INT8 |
| TTS · 텍스트 → 음성 | `myshell-ai/MeloTTS-Korean` | 운영자 Mac · MeloTTS 한국어 모델 |
| AI 답변 · 선택 기능 | `ministral-3:3b` | 운영자 Mac · Ollama |

Whisper는 원본 large-v3-turbo의 CTranslate2 변환 가중치를 `faster-whisper`의 `turbo` 별칭으로 불러옵니다. 브라우저의 SpeechRecognition·SpeechSynthesis나 macOS Yuna로 대체하지 않습니다. 원본 Windows Qwen 버전은 `outputs/`에 별도로 보관합니다.

## 사용 방법

1. HTTPS 웹사이트를 열고 **음성 인식 시작**을 누릅니다.
2. 마이크 사용을 허용하고 한국어로 말합니다.
3. 말이 끝나고 잠시 조용해지면 녹음을 Whisper로 보내 텍스트로 기록합니다. 한 번에 최대 30초씩 처리합니다.
4. **복사하기**로 결과를 가져가거나 **MeloTTS로 듣기**로 기록된 내용을 들을 수 있습니다.
5. **AI 답변 듣기**를 선택하면 Ministral의 답변을 MeloTTS 음성으로 듣습니다.

자동 재생이 차단되면 생성된 음성의 재생 버튼을 눌러 주세요. 브라우저의 마이크·Web Audio API 지원과 인터넷 연결이 필요합니다. CPU 추론이므로 발화 길이와 서버 상태에 따라 응답 시간이 달라집니다.

## 처리 구조와 데이터

```text
방문자 브라우저 → Vercel API → Cloudflare HTTPS 터널 → 운영자 Mac
                                                     ├─ Whisper STT
                                                     ├─ MeloTTS TTS
                                                     └─ Ollama LLM
```

- 모델은 운영자의 Mac에서 실행하므로 방문자 기기에는 설치가 필요 없습니다.
- 녹음과 텍스트가 Vercel·Cloudflare를 거쳐 운영자 Mac으로 전달됩니다. 브라우저 음성 인식 제공업체는 사용하지 않습니다.
- 대화·인식 결과는 페이지 메모리에 보관하며 새로고침하면 사라집니다. 서버는 요청 오디오·텍스트를 파일로 저장하지 않습니다.
- Mac 서버는 loopback에 바인딩합니다. 터널 경유 요청은 서버 전용 인증키로 검증하며, 키는 방문자 브라우저에 전달하지 않습니다.
- 운영자의 Mac이 켜져 있고 인터넷에 연결되어 있어야 합니다. 다른 요청을 처리 중이면 잠시 후 다시 시도하라는 안내를 표시합니다.

## 운영자 Mac 설정

방문자에게는 아래 설치가 필요하지 않습니다. 모델을 실행할 운영자만 설정합니다.

### 1. 환경과 모델 준비

Python 3, Ollama, Node.js, Git를 설치하고 저장소를 복제합니다.

```bash
git clone https://github.com/seong121/sori-korean-voice.git
cd sori-korean-voice
chmod +x *.command
./Setup-Speech.command
ollama pull ministral-3:3b
./Start-Mac.command
```

설치 스크립트가 Python 3.11 전용 환경과 모델 의존성을 준비합니다. 첫 서버 실행 시 음성 모델과 한국어 전처리 자료를 내려받습니다. 추가 다운로드가 끝날 때까지 모델 준비 상태가 표시됩니다.

MeloTTS의 `MeCab`과 한국어 `mecab` 패키지는 Mac 파일시스템에서 충돌할 수 있어 `work/speech-env`와 `work/ko-site`에 나누어 설치합니다. 가중치와 환경은 `work/`에 보관하며 Git에 포함하지 않습니다.

### 2. 모델 서버 자동 실행

수동 실행 창을 `Ctrl+C`로 종료한 뒤 다음 명령을 실행합니다.

```bash
./Install-Autostart.command
```

로그인 시 모델 서버를 시작하고, Ollama가 꺼져 있으면 함께 시작합니다. 로컬 화면은 `http://127.0.0.1:8765`에서 사용할 수 있습니다.

### 3. 다른 기기를 위한 공개 연결

공개 연결은 녹음·텍스트의 Vercel·Cloudflare 경유 전송과 공개 사이트 이용자의 Mac 모델 사용을 허용하는 운영 구성이며, 운영자가 동의한 경우에만 실행합니다.

```bash
brew install cloudflared
npx vercel login
npx vercel link
./Install-Share.command
```

Vercel 프로젝트의 Root Directory는 `web`으로 설정합니다. 공유 서비스는 Cloudflare Quick Tunnel 주소와 서버 인증키를 Vercel의 서버 전용 환경 변수로 등록하고 재배포합니다. 터널이 다시 시작되어 주소가 바뀌면 자동으로 갱신합니다. 운영자의 Vercel 로그인이 유지되어야 합니다.

Quick Tunnel은 임시 중계이므로 장기 운영용 고정 도메인·상시 서버를 보장하지 않습니다. 터널 재연결 및 재배포 중에는 잠시 연결이 끊길 수 있습니다.

## 관리와 개발

| 경로 | 역할 |
| --- | --- |
| `web/` | 웹 화면, 녹음, PCM 변환, 재생, Vercel 프록시 |
| `mac/server.py` | 로컬 HTTP API와 공유 인증 |
| `mac/speech.py` | Whisper STT와 MeloTTS TTS |
| `mac/service.py` | 모델 서버 자동 시작 |
| `mac/share.py` | 공유 터널과 Vercel 연결 갱신 |
| `Setup-Speech.command` | 전용 Python·음성 모델 의존성 설치 |
| `outputs/`, `deploy/` | Windows 원본 및 이전 배포 실험 |

검증은 저장소 루트에서 실행합니다.

```bash
npm test --prefix web
python3 -m unittest discover -s mac -p 'test_*.py'
```

로그는 `~/Library/Logs/Sori/`의 `server.log`, `error.log`, `share.log`, `share-error.log`에서 확인합니다. 저장소를 옮기면 자동 실행 스크립트들을 다시 실행하세요.

자동 시작과 공유를 해제하려면 다음 명령을 실행합니다.

```bash
launchctl bootout "gui/$(id -u)/kr.sori.share"
launchctl bootout "gui/$(id -u)/kr.sori.local-ai"
rm ~/Library/LaunchAgents/kr.sori.share.plist
rm ~/Library/LaunchAgents/kr.sori.local-ai.plist
```

## Windows 원본 실행

<details>
<summary>Python 3.12 + NVIDIA GPU 설치 및 실행 명령</summary>

원본 로컬 테스트 환경은 RTX A4000 16GB입니다. 아래 명령은 저장소 루트에서 PowerShell로 실행합니다.

```powershell
py -3.12 -m venv work/env
work/env/Scripts/python.exe -m pip install uv
work/env/Scripts/uv.exe pip install --python work/env/Scripts/python.exe torch==2.8.0 torchaudio==2.8.0 --index-url https://download.pytorch.org/whl/cu128
work/env/Scripts/uv.exe pip install --python work/env/Scripts/python.exe qwen-asr==0.0.6 qwen-tts==0.1.1 fastapi uvicorn truststore cryptography --override outputs/override.txt
work/env/Scripts/python.exe outputs/download.py
outputs/Start.cmd
```

모델을 내려받은 뒤 `http://127.0.0.1:8765`에 접속합니다. 종료하려면 실행 창에서 `Ctrl+C`를 누릅니다. 두 음성 패키지의 Transformers 버전 요구가 달라 `4.57.6`으로 고정했습니다.

</details>

<details>
<summary>원본의 LAN 공유 및 클라우드 실험 버전</summary>

- **LAN 공유:** 신뢰하는 내부망에서 `SORI_LAN_IP`에 PC의 IPv4를 지정하고 가상환경 Python으로 `outputs/lan.py`를 실행합니다. 같은 `/24` 대역에서 HTTPS 8766 포트로 접속합니다. 아이디는 `sori`이며 암호와 자체 서명 인증서는 `work/lan`에 생성됩니다. 모바일에서는 인증서 신뢰가 필요합니다.
- **외부 공유:** `outputs/PublicShare.cmd`는 `cloudflared.exe`와 공유용 암호가 준비된 Windows 환경용입니다. 음성과 대화가 Cloudflare를 통과하며, 접속 정보 파일은 공개하면 안 됩니다. 외부 연결은 미검증입니다.
- **CPU Space:** `deploy/cpu`는 Docker Space 실험용이며, 답변 모델은 Qwen3-0.6B입니다.
- **ZeroGPU Space:** `deploy/zerogpu`는 Gradio Space 실험용입니다. 의존성 충돌 대응을 위해 SDK를 고정했으며 재빌드와 실제 동작은 미검증입니다.

Space 버전은 서버에서 음성과 질문을 처리하며 별도 앱 로그인이 없습니다. 현재 Vercel 화면 + Mac 로컬 모델 구성과는 별개입니다.

</details>
