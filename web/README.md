# 소리 · Vercel + Mac 모델 서버

방문자는 별도 설치 없이 마이크를 사용할 수 있습니다. Whisper large-v3-turbo와 MeloTTS-Korean은 운영자 Mac에서 실행하며, Vercel Function이 Cloudflare 터널로 요청을 중계합니다.

## 웹과 모델 API

| 경로 | 역할 |
| --- | --- |
| `/api/status` | STT·TTS·Ollama 준비 상태 |
| `/api/listen` | 16kHz mono Float32 PCM → Whisper 한국어 텍스트 |
| `/api/speak` | 한국어 텍스트 → MeloTTS WAV |
| `/api/reply` | 대화 기록 → Ministral 답변 |

브라우저는 마이크 신호를 16kHz로 변환하여 최대 30초씩 보냅니다. 음량과 무음 구간을 기준으로 발화 끝을 감지합니다. 브라우저 기본 STT·TTS 엔진을 사용하지 않습니다. Web Audio와 마이크 권한이 필요하며, 모바일에서는 생성된 오디오의 재생 버튼을 눌러야 할 수 있습니다.

## 서버 전용 환경 변수

| 변수 | 역할 |
| --- | --- |
| `SORI_BACKEND_URL` | Mac 서버로 연결되는 Cloudflare HTTPS 주소 |
| `SORI_BRIDGE_TOKEN` | 프록시가 Mac 서버에 제시하는 인증키 |

두 값은 Vercel production의 Secret으로 저장합니다. 브라우저 JavaScript나 Git에 넣지 않습니다. `mac/share.py`는 `work/bridge-token`을 만들고 터널 주소와 키를 CLI 표준입력으로 등록한 후 사이트를 재배포합니다. 등록된 인증키는 다시 등록하지 않으며, 설정 갱신만 실패하면 정상 터널을 유지한 채 재시도합니다.

Vercel Root Directory는 `web`, Framework는 Other입니다. 저장소 루트에서 `npx vercel --prod`로 배포합니다. 현재 주소가 바뀌면 `mac/server.py`의 `WEB_ORIGIN`과 운영 안내도 갱신하세요.

## 공개 연결과 가용성

녹음·텍스트는 Vercel과 Cloudflare를 지나 Mac으로 전달됩니다. 운영자는 공개 연결과 이 외부 전송에 동의한 뒤 `Install-Share.command`를 실행해야 합니다. 방문자에게도 웹 화면에서 처리 경로를 안내합니다.

Mac 서버가 꺼지거나 잠자기에 들어가면 추론을 사용할 수 없습니다. Quick Tunnel은 임시 중계이며 주소 변경 시 DNS 등록, 환경 변수 갱신과 재배포에 시간이 걸립니다. 새 주소는 최대 20분 동안 실제 접속을 확인한 뒤 반영하고, 운영 중 연속 두 번 연결이 실패하면 터널을 자동으로 재시작합니다. 상시 서비스에는 고정 터널 또는 별도 모델 서버 구성이 필요합니다.

공유 서버는 1개의 음성 추론 요청을 처리하며 동시 요청에는 429를 반환합니다. 인증키 없는 터널 요청과 지원하지 않는 경로·초과 크기 요청을 거절합니다. Vercel 프록시는 모델 API 외의 임의 주소나 경로를 전달하지 않습니다.

## 검증

```bash
npm test --prefix web
python3 -m unittest discover -s mac -p 'test_*.py'
```

웹 테스트는 공유 API 호출, Whisper 입력, MeloTTS 오디오 재생, 16kHz 변환, 마이크 거부·서버 중단 안내를 검증합니다. 프록시 테스트는 서버 전용 키, 경로와 크기 제한을 확인합니다. 서버 테스트는 STT·TTS 라우트, 출처와 공유 인증을 검증합니다.

실제 모델 테스트는 한국어 텍스트를 MeloTTS로 합성한 뒤, 합성 오디오를 Whisper로 다시 인식하는 방법으로 확인할 수 있습니다. 사용자 녹음은 저장하지 않습니다.
