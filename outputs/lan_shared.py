from pathlib import Path
from http.server import BaseHTTPRequestHandler
import secrets,base64,http.client,ssl
pw=Path(__file__).resolve().parent.parent/'work'/'lan'/'password.txt'
auth=b'Basic '+base64.b64encode(('sori:'+pw.read_text().strip()).encode())
class Proxy(BaseHTTPRequestHandler):
    def handle(self):
        try: super().handle()
        except (ssl.SSLError,ConnectionError,TimeoutError): pass
    def do_GET(self):
        if not self.server.domain or self.headers.get('Host')!=self.server.domain:
            return self.send_error(403)
        if not secrets.compare_digest(self.headers.get('Authorization','').encode(),auth):
            self.send_response(401)
            self.send_header('Content-Length','0')
            self.send_header('WWW-Authenticate','Basic realm="Sori"')
            self.end_headers()
            return
        if self.command=='POST':
            if self.path not in ('/listen','/reply','/speak') or self.headers.get('X-Sori')!='1' or self.headers.get('Origin')!='https://'+self.server.domain:
                return self.send_error(403)
        elif self.path not in ('/','/status'):return self.send_error(404)
        size=self.headers.get('Content-Length','0')
        if not size.isdecimal() or len(size)>7 or int(size)>2100000:return self.send_error(413)
        conn=http.client.HTTPConnection('127.0.0.1',8765,timeout=180)
        try:
            conn.request(self.command,self.path,self.rfile.read(int(size)),{'X-Sori':'1'})
            r=conn.getresponse()
            data=r.read()
            self.send_response(r.status)
            self.send_header('Content-Type',r.getheader('Content-Type','text/plain'))
            self.send_header('Cache-Control','no-store')
            self.send_header('X-Frame-Options','DENY')
            self.send_header('Content-Length',str(len(data)))
            self.end_headers()
            self.wfile.write(data)
        except OSError:self.send_error(503)
        finally:conn.close()
    do_POST=do_GET

