from pathlib import Path
import ipaddress as ip,datetime as dt,secrets,base64,ssl,http.client
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from cryptography import x509
from cryptography.hazmat.primitives import hashes,serialization as enc
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.x509.oid import NameOID,ExtendedKeyUsageOID
root=Path(__file__).resolve().parent.parent/'work'/'lan'
root.mkdir(exist_ok=True)
import os
addr=str(ip.IPv4Address(os.environ['SORI_LAN_IP']))
net=ip.ip_network(addr+'/24',strict=False)
cert,key,pw=[root/n for n in ('sori.crt','key.pem','password.txt')]
if not cert.exists() or ip.ip_address(addr) not in x509.load_pem_x509_certificate(cert.read_bytes()).extensions.get_extension_for_class(x509.SubjectAlternativeName).value.get_values_for_type(x509.IPAddress):
    k=ec.generate_private_key(ec.SECP256R1())
    now=dt.datetime.now(dt.timezone.utc)
    name=x509.Name([x509.NameAttribute(NameOID.COMMON_NAME,addr)])
    c=(x509.CertificateBuilder().subject_name(name).issuer_name(name).public_key(k.public_key())
       .serial_number(x509.random_serial_number()).not_valid_before(now-dt.timedelta(minutes=5))
       .not_valid_after(now+dt.timedelta(days=180))
       .add_extension(x509.SubjectAlternativeName([x509.IPAddress(ip.ip_address(addr))]),False)
       .add_extension(x509.BasicConstraints(ca=False,path_length=None),True)
       .add_extension(x509.ExtendedKeyUsage([ExtendedKeyUsageOID.SERVER_AUTH]),False).sign(k,hashes.SHA256()))
    key.write_bytes(k.private_bytes(enc.Encoding.PEM,enc.PrivateFormat.PKCS8,enc.NoEncryption()))
    cert.write_bytes(c.public_bytes(enc.Encoding.PEM))
if not pw.exists():pw.write_text(secrets.token_hex(7))
auth=b'Basic '+base64.b64encode(('sori:'+pw.read_text().strip()).encode())
class Proxy(BaseHTTPRequestHandler):
    def handle(self):
        try: super().handle()
        except (ssl.SSLError,ConnectionError,TimeoutError): pass
    def do_GET(self):
        if ip.ip_address(self.client_address[0]) not in net or self.headers.get('Host')!=addr+':8766':
            return self.send_error(403)
        if not secrets.compare_digest(self.headers.get('Authorization','').encode(),auth):
            self.send_response(401)
            self.send_header('Content-Length','0')
            self.send_header('WWW-Authenticate','Basic realm="Sori"')
            self.end_headers()
            return
        if self.command=='POST':
            if self.path not in ('/listen','/reply','/speak') or self.headers.get('X-Sori')!='1' or self.headers.get('Origin')!='https://'+addr+':8766':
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
class Server(ThreadingHTTPServer):
    def get_request(self):
        s,a=super().get_request()
        s.settimeout(15)
        import sys
        print('HTTPS',a[0],file=sys.stderr,flush=True)
        return ctx.wrap_socket(s,server_side=True,do_handshake_on_connect=False),a
ctx=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
ctx.load_cert_chain(cert,key)
Server((addr,8766),Proxy).serve_forever()




