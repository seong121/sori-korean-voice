# 소리 · 웹 배포 안내

Vercel은 화면을 제공하고, AI 답변은 방문자의 Mac에서 생성합니다. API 키는 필요하지 않습니다.

[현재 배포 사이트](https://web-blush-two-52.vercel.app) · [Mac 설치 및 사용법](../README.md#mac에서-빠르게-시작하기)

## 연결 구조

| 구성 요소 | 역할 |
| --- | --- |
| `index.html`, `app.js` | 화면, 대화 기록, 자동 연결, 브라우저 음성 입출력 |
| `http://127.0.0.1:8765/status` | 로컬 모델 준비 상태 확인 |
| `http://127.0.0.1:8765/reply` | Mac 서버에 질문 전달 |
| `http://127.0.0.1:11434/api/chat` | Mac 서버가 호출하는 Ollama API |
| `downloads/sori-mac.zip` | Mac 실행 파일 묶음 |

기본 모델은 `ministral-3:3b`입니다. 대화 기록은 페이지 메모리에만 보관합니다. 질문을 Vercel의 AI 함수나 외부 답변 API로 전달하지 않습니다.

## 자동 연결

- 페이지를 열면 로컬 서버 상태를 확인하고 준비가 끝나면 바로 질문할 수 있습니다.
- 연결되지 않으면 5초 간격으로 다시 시도하며, 연결 후에는 15초 간격으로 상태를 확인합니다.
- **연결 상태** 버튼에서는 수동 재확인과 Mac 실행 파일 다운로드가 가능합니다.
- 최초 브라우저의 기기 내 앱·로컬 네트워크 접근 권한은 직접 허용해야 합니다.
- 로컬 연결이 차단되는 브라우저에서는 `http://127.0.0.1:8765`의 로컬 화면을 사용합니다.

각 방문자는 웹사이트를 연 기기에 로컬 서버가 있어야 합니다. 다른 Mac의 모델을 공유하는 구조가 아닙니다. 마이크 음성은 브라우저 제공업체 서버로 전송될 수 있으며, 음성 출력은 브라우저의 한국어 음성을 사용합니다.

## Vercel 설정

1. 저장소를 Vercel 프로젝트에 연결합니다.
2. **Root Directory**를 `web`으로 설정합니다.
3. Framework는 **Other**를 사용합니다. 별도 빌드 명령이나 API 키 환경 변수는 필요하지 않습니다.
4. 배포 주소를 변경하면 `mac/server.py`의 `WEB_ORIGIN`도 함께 변경합니다. 로컬 서버가 해당 웹사이트의 요청을 허용하는 데 사용됩니다.

현재 프로젝트에 연결된 저장소 루트에서는 다음과 같이 배포합니다.

```bash
npx vercel --prod
```

프로젝트 연결 정보인 `.vercel/`은 Git에 포함하지 않습니다. 새 작업 환경에서는 Vercel에 로그인하고 해당 프로젝트를 연결해야 합니다.

## 검증

저장소 루트에서 실행합니다.

```bash
npm test --prefix web
python3 -m unittest discover -s mac -p 'test_*.py'
```

웹 테스트는 페이지 진입 시 자동 연결, 연결 실패 후 재시도, 답변 도중 상태 확인을 검증합니다. 서버 테스트는 허용 출처, CORS, 로컬 모델 호출 및 잘못된 요청 처리를 검증합니다. 브라우저 권한과 실제 음성 지원 여부는 사용하는 브라우저에서 확인해야 합니다.

## Mac 다운로드 파일 갱신

Mac 코드나 루트 README를 수정하면 배포 전에 다운로드 파일도 다시 만듭니다. 저장소 루트에서 실행하세요.

```bash
python3 - <<'PY'
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

output = Path('web/downloads/sori-mac.zip')
output.parent.mkdir(parents=True, exist_ok=True)
files = [
    'Start-Mac.command',
    'Install-Autostart.command',
    'mac/server.py',
    'mac/service.py',
    'mac/index.html',
    'README.md',
]
with ZipFile(output, 'w', ZIP_DEFLATED) as archive:
    for name in files:
        archive.write(name, f'sori-mac/{name}')
PY
```

실행 파일의 권한을 유지하려면 `.command` 파일에 실행 권한이 있는 상태에서 묶으세요. 개인별 LaunchAgent 설정, 로그, 모델 파일은 포함하지 않습니다.
