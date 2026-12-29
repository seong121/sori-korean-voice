# 소리 · 한국어 음성 대화
마이크로 말하거나 키보드로 질문하면 한국어 텍스트와 소희의 음성으로 답합니다. 녹음 중에는 말이 끝난 시점을 감지하며, 음성 재생이 끝나면 다음 질문을 듣습니다. 대화 기록은 브라우저 메모리에만 보관합니다.

## 로컬 실행
Windows, Python 3.12, NVIDIA GPU가 필요합니다. 로컬 테스트 환경은 RTX A4000 16GB입니다. 아래 명령은 저장소 루트에서 PowerShell로 실행합니다.

~~~powershell
py -3.12 -m venv work/env
work/env/Scripts/python.exe -m pip install uv
work/env/Scripts/uv.exe pip install --python work/env/Scripts/python.exe torch==2.8.0 torchaudio==2.8.0 --index-url https://download.pytorch.org/whl/cu128
work/env/Scripts/uv.exe pip install --python work/env/Scripts/python.exe qwen-asr==0.0.6 qwen-tts==0.1.1 fastapi uvicorn truststore cryptography --override outputs/override.txt
work/env/Scripts/python.exe outputs/download.py
outputs/Start.cmd
~~~

첫 실행 전에 모델을 내려받습니다. 이후 http://127.0.0.1:8765 에서 사용합니다. 종료하려면 실행 창에서 Ctrl+C를 누르세요. 두 음성 패키지의 Transformers 버전 요구가 달라 4.57.6으로 고정했습니다.

| 역할 | 모델 |
| --- | --- |
| 음성 인식 | Qwen3-ASR-0.6B |
| 답변 | Qwen3-4B |
| 음성 합성 | Qwen3-TTS-12Hz-0.6B-CustomVoice / Sohee |

## 공유와 배포
- 로컬 서버는 기본적으로 이 PC에서만 열립니다. 신뢰하는 내부망에서만 환경 변수 SORI_LAN_IP에 PC의 IPv4를 설정한 뒤 가상환경 Python으로 outputs/lan.py를 실행하세요. 같은 /24 대역에서 HTTPS 8766 포트로 접속합니다. 아이디는 sori이고 암호와 자체 서명 인증서는 work/lan에 생성됩니다. 모바일에서는 인증서 신뢰가 필요합니다.
- outputs/PublicShare.cmd는 cloudflared.exe를 work 폴더에 설치하고 위 암호를 먼저 생성한 환경용입니다. 외부 공유가 허용된 네트워크에서만 사용하세요. 음성과 대화가 Cloudflare를 지나며 접속 정보 파일은 공유하면 안 됩니다. 외부 연결은 검증하지 못했습니다.
- deploy/cpu는 Docker Space 실험용입니다. 메모리 절약을 위해 답변 모델을 Qwen3-0.6B로 변경했습니다.
- deploy/zerogpu는 Gradio Space 실험용입니다. 빌드 중 발생한 의존성 충돌을 해결하기 위해 SDK를 고정했으며 재빌드와 실제 동작은 미검증입니다.
- 클라우드 버전은 자체 로그인 없이 서버에서 음성과 질문을 처리합니다. 공개 범위와 사용량을 확인하세요. GitHub에 코드를 올려도 모델 서버가 자동으로 실행되지는 않습니다.
