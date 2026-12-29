from pathlib import Path
import subprocess, re, threading, os,sys
from http.server import ThreadingHTTPServer
from lan_shared import Proxy
work=Path(__file__).resolve().parent.parent/'work'
info=work.parent/'outputs'/'외부접속.txt'
server=ThreadingHTTPServer(('127.0.0.1',8767),Proxy)
server.domain=''
threading.Thread(target=server.serve_forever,daemon=True).start()
p=subprocess.Popen([str(work/'cloudflared.exe'),'tunnel','--no-autoupdate','--protocol','http2','--url','http://127.0.0.1:8767'],stderr=subprocess.PIPE,text=True,encoding='utf8',errors='replace')
try:
    for line in p.stderr:
        print(line,flush=True)
        m=re.search(r'https://([a-z0-9-]+\.trycloudflare\.com)',line)
        if m and not server.domain:
            server.domain=m[1]
            info.write_text(m[0]+'/\n아이디 sori\n비밀번호 '+(work/'lan/password.txt').read_text()+'\n임시 주소입니다. 접속 정보는 신뢰하는 사람에게만 알려 주세요.',encoding='utf-8-sig')
    if not server.domain: print('링크 발급 실패. 네트워크에서 Cloudflare Quick Tunnels를 허용하는지 확인하세요.')
except KeyboardInterrupt:
    pass
finally:
    p.terminate()
    server.shutdown()
    if server.domain: info.write_text('외부 공유가 종료되었습니다.',encoding='utf-8-sig')

