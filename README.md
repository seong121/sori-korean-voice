# 소리 · 한국어 음성 대화

한국어 음성을 글로 기록하고, 선택적으로 로컬 AI와 대화할 수 있는 웹 앱입니다.

**음성 인식은 다른 기기에서도 별도 설치나 API 키 없이 사용할 수 있습니다.** 지원 브라우저에서 사이트를 열고 마이크 권한만 허용하세요. AI 답변까지 필요할 때는 Mac의 Ollama `ministral-3:3b` 모델을 선택적으로 연결합니다.

[웹사이트 열기](https://web-blush-two-52.vercel.app) · [Mac 실행 파일 다운로드](https://web-blush-two-52.vercel.app/downloads/sori-mac.zip) · [웹 배포 안내](web/README.md)

## 설치 없이 음성 인식하기

1. [웹사이트](https://web-blush-two-52.vercel.app)를 지원 브라우저로 엽니다.
2. **음성 인식 시작**을 누르고 마이크 사용을 허용합니다.
3. 한국어로 말하면 **인식한 내용**에 텍스트가 쌓입니다. **복사하기**로 가져가거나 **내용 지우기**로 비울 수 있습니다.
4. 완료하면 **인식 중지**를 누릅니다.

기본 음성 인식은 로컬 서버 연결을 시도하지 않으며, Ollama·Python·앱 설치가 필요하지 않습니다. 브라우저 Web Speech API를 사용하므로 인터넷 연결과 브라우저의 음성 인식 지원이 필요합니다. 지원하지 않는 브라우저에는 안내를 표시하며 직접 텍스트를 입력할 수 있습니다. 마이크 음성이 브라우저 제공업체 서버로 전송될 수 있습니다.

**AI 답변 기능은 별도입니다.** 다른 기기에서 음성을 글로 옮기는 데에는 Mac 모델이 필요 없지만, 로컬 AI와 대화하려면 아래 Mac 설정이 필요합니다.

## 로컬 AI 대화 버전 비교

| 항목 | Mac · 현재 버전 | Windows · 원본 버전 |
| --- | --- | --- |
| 답변 모델 | Ollama `ministral-3:3b` | Qwen3-4B |
| 음성 인식 | 브라우저 Web Speech API | Qwen3-ASR-0.6B |
| 음성 출력 | 웹 화면: 브라우저 한국어 음성 / 로컬 화면: macOS Yuna | Qwen3-TTS · Sohee |
| 실행 환경 | Python 3 + Ollama | Windows + Python 3.12 + NVIDIA GPU |
| API 키 | 필요 없음 | 필요 없음 |

대화 기록은 페이지 메모리에만 보관하며, 새로고침하면 사라집니다. Mac 버전의 목소리는 원본의 소희 목소리와 다릅니다.

## Mac에서 빠르게 시작하기

### 1. 준비

- [Python 3](https://www.python.org/downloads/macos/)와 [Ollama](https://ollama.com/download/mac)를 설치합니다.
- 위의 Mac 실행 파일을 내려받아 압축을 풀거나, 저장소를 복제합니다.

```bash
git clone https://github.com/seong121/sori-korean-voice.git
cd sori-korean-voice
```

### 2. 처음 실행하기

`Start-Mac.command`를 더블클릭합니다. 터미널에서는 다음과 같이 실행할 수 있습니다.

```bash
chmod +x Start-Mac.command Install-Autostart.command
./Start-Mac.command
```

첫 실행에는 `ministral-3:3b` 모델 약 3GB를 내려받습니다. 준비가 끝나면 웹사이트가 열립니다. **AI 연결 · 선택 → 로컬 AI 연결**을 누르면 해당 기기의 모델로 대화할 수 있습니다. 추가 Python 패키지는 필요하지 않습니다.

브라우저가 **기기 내 앱·로컬 네트워크 접근**을 요청하면 허용하세요. 음성 대화를 사용하려면 마이크 권한도 허용해야 합니다. 마이크를 지원하지 않는 브라우저에서는 글로 질문할 수 있습니다.

### 3. 다음 로그인부터 자동 시작하기

처음 실행한 터미널 창에서 `Ctrl+C`로 수동 서버를 종료한 뒤, `Install-Autostart.command`를 한 번 실행합니다.

```bash
./Install-Autostart.command
```

이후에는 Mac에 로그인할 때 로컬 서버를 자동으로 실행합니다. Ollama가 꺼져 있으면 함께 시작하고, 로컬 서버가 종료되면 다시 실행합니다. 로컬 AI 연결을 선택했던 브라우저는 페이지를 열 때 자동 연결하며 연결이 끊기면 재시도합니다. **음성 인식만 사용**을 선택하면 기본 모드로 돌아갑니다.

**설치와 최초 연결 선택을 마친 Mac에서는 사이트만 열면 됩니다.** Mac이 켜져 있어야 하며, 최초 브라우저 접근 권한은 직접 허용해야 합니다.

## 어떻게 동작하나요?

```text
기본 음성 인식: 웹 화면 → 브라우저 음성 인식 → 텍스트 기록
선택한 AI 대화: 브라우저 → 내 Mac의 서버 → Ollama 로컬 모델
                               8765 포트       11434 포트
```

- **Vercel**은 화면과 Mac 실행 파일을 제공합니다. AI 모델을 실행하지 않습니다.
- **질문과 답변 생성**은 브라우저에서 내 Mac의 로컬 서버로 직접 전달되어 처리됩니다. OpenAI 등 외부 AI 답변 API를 호출하지 않습니다.
- **마이크 인식**은 브라우저 제공업체 서버로 음성이 전송될 수 있습니다. 모든 음성 처리가 오프라인인 구성은 아닙니다.
- **음성 출력**은 웹 화면에서 브라우저 한국어 음성, 로컬 화면에서 macOS Yuna 음성을 사용합니다.
- **다른 기기에서 접속**해도 음성 인식만 사용할 때는 설치가 필요 없습니다. AI 답변을 사용하려면 그 기기에 모델과 로컬 서버가 필요합니다. 이 Mac의 모델이 다른 방문자에게 공유되지는 않습니다.

로컬 서버는 `127.0.0.1`에서만 연결을 받고, 브라우저 연결은 현재 배포 사이트와 로컬 화면에만 허용합니다.

## 실행 관리와 문제 해결

| 상황 | 방법 |
| --- | --- |
| 브라우저에서 로컬 연결이 차단됨 | 접근 권한을 확인하거나 [로컬 화면](http://127.0.0.1:8765)을 엽니다. |
| 웹사이트에 연결 대기 표시가 나옴 | Ollama와 로컬 서버의 실행 상태를 확인합니다. 사이트가 자동으로 재연결합니다. |
| 수동 실행한 서버 종료 | 해당 터미널에서 `Ctrl+C`를 누릅니다. |
| 자동 실행 로그 확인 | `~/Library/Logs/Sori/server.log`, `error.log`를 확인합니다. |
| 저장소 폴더를 옮김 | 옮긴 폴더에서 `Install-Autostart.command`를 다시 실행합니다. |

로컬 화면만 직접 열려면 다음 명령을 사용합니다. 자동 실행 서버가 이미 켜져 있으면 주소로 바로 접속하면 됩니다.

```bash
python3 mac/server.py --open
```

다른 Ollama 모델은 먼저 설치한 뒤 **수동 실행 시** `SORI_MODEL` 환경 변수로 선택할 수 있습니다. 로컬 화면의 macOS 음성은 `SORI_VOICE`로 지정합니다. 자동 실행 서비스의 기본 모델은 `ministral-3:3b`입니다.

자동 시작을 해제하려면 다음 명령을 실행합니다.

```bash
launchctl bootout "gui/$(id -u)/kr.sori.local-ai"
rm ~/Library/LaunchAgents/kr.sori.local-ai.plist
```

## 개발과 배포

| 경로 | 내용 |
| --- | --- |
| `mac/` | Mac 로컬 서버, 자동 실행 서비스, 서버 테스트 |
| `web/` | Vercel 웹 화면, 자동 연결 로직, 웹 테스트, 다운로드 파일 |
| `Start-Mac.command` | 모델 준비 및 수동 실행 |
| `Install-Autostart.command` | 로그인 시 자동 실행 설정 |
| `outputs/` | Windows 원본 서버와 화면 |
| `deploy/` | Hugging Face CPU / ZeroGPU 실험 버전 |

저장소 루트에서 검증합니다. 웹 테스트에는 Node.js가 필요합니다.

```bash
npm test --prefix web
python3 -m unittest discover -s mac -p 'test_*.py'
```

Vercel 프로젝트의 **Root Directory는 `web`**으로 설정합니다. 자동 연결, 허용 출처, 다운로드 묶음 갱신 방법은 [웹 배포 안내](web/README.md)를 참고하세요.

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
