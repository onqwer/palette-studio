"""실측용 로컬 서버: python -I dev/gpu/serve.py [포트=8793] [덮어쓸 파일 폴더]
/__demo.js 로 측정 함수를 주고, /__save/이름.png 으로 받은 그림을 dev/gpu/out/ 에 저장한다.
덮어쓸 폴더를 주면 그 안에 있는 파일이 저장소 파일 대신 나간다(전후 비교용)."""
import http.server,sys,pathlib,re
here=pathlib.Path(__file__).resolve().parent;root=here.parents[1];out=here/'out';out.mkdir(exist_ok=True)
port=int(sys.argv[1]) if len(sys.argv)>1 else 8793
over=pathlib.Path(sys.argv[2]).resolve() if len(sys.argv)>2 else None
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(s,*a,**k): super().__init__(*a,directory=str(root),**k)
    def log_message(s,*a): pass
    def translate_path(s,p):
        q=super().translate_path(p)
        if over:
            o=over/pathlib.Path(q).relative_to(root)
            if o.is_file(): return str(o)
        return q
    def do_GET(s):
        if s.path=='/__demo.js':
            d=(here/'demo.js').read_bytes(); s.send_response(200); s.send_header('Content-Type','text/javascript; charset=utf-8'); s.send_header('Cache-Control','no-store'); s.end_headers(); s.wfile.write(d); return
        super().do_GET()
    def do_POST(s):
        m=re.fullmatch(r'/__save/([a-z0-9-]+\.(?:png|bin|json))',s.path)
        if not m or s.headers.get('Origin')!=f'http://127.0.0.1:{port}': return s.send_error(403)
        (out/m[1]).write_bytes(s.rfile.read(int(s.headers['Content-Length']))); s.send_response(204); s.end_headers()
http.server.ThreadingHTTPServer(('127.0.0.1',port),H).serve_forever()
