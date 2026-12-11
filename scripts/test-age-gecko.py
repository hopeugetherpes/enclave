"""Maintenance-only real Gecko/Firefox/fork test. Python standard library only.
Usage: python scripts/test-age-gecko.py /path/to/geckodriver /path/to/browser [out/enclave.html]
Uses a disposable WebDriver profile and synthetic files; never uses your normal profile.
"""
import sys, json, time, subprocess, tempfile, pathlib, urllib.request, urllib.error, contextlib, socket
if len(sys.argv) not in (3, 4):
    raise SystemExit(__doc__)
DRIVER, BIN = (str(pathlib.Path(p).resolve()) for p in sys.argv[1:3])
HTML = str(pathlib.Path(sys.argv[3] if len(sys.argv) == 4 else "out/enclave.html").resolve(strict=True))
with socket.socket() as sock:
    sock.bind(("127.0.0.1", 0))
    PORT = str(sock.getsockname()[1])
KEY='element-6066-11e4-a52e-4f735466cecf'
opener=urllib.request.build_opener(urllib.request.ProxyHandler({}))
def request(method,path,data=None):
    req=urllib.request.Request('http://127.0.0.1:'+PORT+path, data=json.dumps(data).encode() if data is not None else None, headers={'Content-Type':'application/json'},method=method)
    try: return json.load(opener.open(req,timeout=100))['value']
    except urllib.error.HTTPError as e: raise RuntimeError(e.read().decode()) from None
def wait(fn,timeout=90):
    end=time.monotonic()+timeout
    while time.monotonic()<end:
        try:
            v=fn()
            if v:return v
        except RuntimeError as e:
            if 'no such element' not in str(e) and 'stale element' not in str(e) and 'element not interactable' not in str(e):raise
        time.sleep(.2)
    raise RuntimeError('timeout '+str(fn))
with tempfile.TemporaryDirectory(prefix='enclave-fork-') as d:
    p=pathlib.Path(d); downloads=p/'downloads';downloads.mkdir(); inputs=p/'inputs';inputs.mkdir()
    with open(p/'webdriver.log','w') as log:
        proc=subprocess.Popen([DRIVER,'--host','127.0.0.1','--port',PORT],stdout=log,stderr=log)
        sid=None
        try:
            time.sleep(.5)
            v=request('POST','/session',{'capabilities':{'alwaysMatch':{'browserName':'firefox','moz:firefoxOptions':{'binary':BIN,'args':['-headless'],'prefs':{
                'browser.download.folderList':2,'browser.download.dir':str(downloads),'browser.download.useDownloadDir':True,'browser.helperApps.neverAsk.saveToDisk':'application/octet-stream,text/plain','browser.download.alwaysOpenPanel':False,'browser.shell.checkDefaultBrowser':False,
                'network.proxy.type':1,'network.proxy.http':'127.0.0.1','network.proxy.http_port':1,'network.proxy.ssl':'127.0.0.1','network.proxy.ssl_port':1,'network.proxy.no_proxies_on':'',
                'browser.startup.homepage_override.mstone':'ignore','browser.aboutwelcome.enabled':False,
            }}}}})
            sid=v['sessionId'];caps=v['capabilities'];print('Browser',caps['browserVersion'],caps['userAgent'],flush=True)
            def call(method,path,data=None):return request(method,'/session/'+sid+path,data)
            def element(using,value):
                return call('POST','/element',{'using':using,'value':value})[KEY]
            def css(v):return wait(lambda:element('css selector',v))
            def button(label):
                xp="//button[normalize-space(.)="+json.dumps(label,ensure_ascii=False)+"]"
                return wait(lambda:element('xpath',xp))
            def click(id):
                wait(lambda:call('GET','/element/'+id+'/enabled'))
                call('POST','/element/'+id+'/click',{})
            def fill(sel,val):
                i=css(sel);call('POST','/element/'+i+'/value',{'text':str(val)})
            def go():call('POST','/url',{'url':pathlib.Path(HTML).as_uri()})
            def file(path):fill('input[aria-label="Choose a file"]',path)
            def download(name):
                path=downloads/name
                def ready():return path.is_file() and path.stat().st_size>0 and not list(downloads.glob('*.part'))
                wait(ready);return path
            payload=bytes(i%251 for i in range(196609))
            private=None
            for mode in ('key','password','both'):
                go();name=mode+'.bin';src=inputs/name;src.write_bytes(payload);file(src)
                click(button('Post-Quantum Encryption'))
                if mode!='key':click(css('input[value="'+mode+'"]'))
                if mode!='password':
                    click(button('Generate hybrid key pair'));click(button('Download private key'))
                    k=download('age-private-key.txt');private=k.read_text();assert private.startswith('AGE-SECRET-KEY-PQ-1');k.unlink()
                    click(button('I saved the private key — use this public key'))
                if mode!='key':fill('input[placeholder="Enter age file password"]','Synthetic browser test #2026 password')
                click(button('Encrypt File'));click(css('input[type=checkbox]'));click(button('Download Encrypted File'))
                cipher=download(name+('.age.age' if mode=='both' else '.age'))
                assert cipher.read_bytes().startswith(b'age-encryption.org/v1\n')
                click(button('Decryption'));file(cipher);click(button('Post-Quantum Encryption'))
                if mode!='key':click(css('input[value="'+mode+'"]'))
                if mode!='password':fill('textarea[placeholder="AGE-SECRET-KEY-PQ-1…"]',private)
                if mode!='key':fill('input[placeholder="Enter age file password"]','Synthetic browser test #2026 password')
                click(button('Decrypt File'));click(button('Download Decrypted File'))
                assert download(name).read_bytes()==payload
                print('PASS',mode,'196609 bytes',flush=True)
                links=call('POST','/execute/sync',{'script':'return performance.getEntriesByType("resource").filter(x=>/^https?:/.test(x.name)).map(x=>x.name)','args':[]});assert links==[],links
            print('PASS all modes with actual browser downloads; HTTP(S) proxy blocked',flush=True)
        finally:
            if sid:
                with contextlib.suppress(Exception):request('DELETE','/session/'+sid)
            proc.terminate()
            with contextlib.suppress(subprocess.TimeoutExpired):
                proc.wait(timeout=10)
            if proc.poll() is None:
                proc.kill()
