"""One native Camoufox window with persistent Emao Browser identities.

The chrome adapter registers native containers with Camoufox's fingerprint
registry and resolves exact tabs for native input. Observations and normal DOM
actions continue to use the WebExtension tab API.
"""
import argparse
import json
import os
import re
import secrets
import socket
import threading
import time
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from camoufox.sync_api import Camoufox
from camoufox.fingerprints import generate_context_fingerprint, load_presets
from marionette_driver.marionette import Marionette
from native_actions import execute as native_execute

ROOT=Path(__file__).resolve().parent

def write_json(path,data):
    path.parent.mkdir(parents=True,exist_ok=True)
    temporary=path.with_suffix(path.suffix+'.tmp')
    temporary.write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf-8')
    temporary.replace(path)

def load_json(path,default):
    try:return json.loads(path.read_text(encoding='utf-8-sig'))
    except FileNotFoundError:return default

class Workspace:
    def __init__(self,identity,profile_root,preset=None,state_root=None):
        if not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_-]{0,47}',identity):raise ValueError('无效身份名称')
        self.identity=identity;self.profile_root=Path(profile_root)
        preset_path=self.profile_root/(identity+'.preset.json')
        self.preset=preset or load_json(preset_path,None) or load_presets('156')['presets']['windows'][0]
        if not preset_path.exists():write_json(preset_path,self.preset)
        self.directory=(state_root if state_root is not None else ROOT/'.state')/('browser-'+identity);self.directory.mkdir(parents=True,exist_ok=True)
        self.records=load_json(self.directory/'identities.json',[])
        self.lock=threading.RLock();self.ready=False;self.marionette=None;self.closed=threading.Event()
        self.token=secrets.token_hex(32);self.error=None
        workspace=self
        class Handler(BaseHTTPRequestHandler):
            def log_message(self,*args):pass
            def do_GET(self):self.handle_request()
            def do_POST(self):self.handle_request()
            def handle_request(self):
                if not secrets.compare_digest(self.headers.get('Authorization',''),'Bearer '+workspace.token):
                    self.send_response(401);self.end_headers();return
                try:
                    length=int(self.headers.get('Content-Length','0'))
                    if length>24*1024*1024:raise ValueError('请求超过 24 MiB。')
                    body=json.loads(self.rfile.read(length) or b'{}')
                    with workspace.lock:
                        if self.path=='/bootstrap':result=workspace.status()
                        elif self.path=='/checkpoint' and self.command=='POST':
                            workspace.checkpoint(body.get('tabs'));result={'ok':True}
                        elif self.path=='/native-action' and self.command=='POST':
                            if not workspace.ready:raise RuntimeError('浏览器尚未就绪。')
                            result=native_execute(workspace,body)
                        else:raise ValueError('未知操作')
                    data=json.dumps(result,ensure_ascii=False).encode('utf-8');self.send_response(200)
                except Exception as error:
                    data=json.dumps({'ok':False,'error':str(error)},ensure_ascii=False).encode('utf-8');self.send_response(500)
                self.send_header('Content-Type','application/json; charset=utf-8');self.send_header('Cache-Control','no-store');self.send_header('Content-Length',str(len(data)));self.end_headers()
                try:self.wfile.write(data)
                except (ConnectionError,BrokenPipeError):pass
        self.server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
        self.endpoint={'port':self.server.server_port,'token':self.token,'identity':identity}

    def status(self):
        if self.ready:self.sync_native()
        return {'ok':True,'ready':self.ready,'error':self.error,'rootIdentity':self.identity,
                'identities':[{'id':self.identity,'name':self.identity,'color':'green','cookieStoreId':'firefox-default'},
                *[{k:r[k] for k in ('id','name','color','cookieStoreId') if k in r} for r in self.records if not r.get('deleted')]],
                'restoreTabs':load_json(self.directory/'tabs.json',[])}

    def sync_native(self):
        result=self.marionette.execute_script("const {TargetRegistry}=ChromeUtils.importESModule('chrome://juggler/content/TargetRegistry.js');return TargetRegistry.instance().__emaoNativeIdentities.snapshot()")
        self.records=result['records'];self.error=result.get('error')

    def bootstrap(self,records):
        cookie_path=self.directory/'session-cookies.json'
        persistence={'path':str(cookie_path),'recordsPath':str(self.directory/'identities.json'),
                     'cookies':load_json(cookie_path,{}),'presets':self.fingerprint_pool()}
        result=self.marionette.execute_async_script((ROOT/'container-bootstrap.js').read_text(encoding='utf-8'),script_args=[records,self.identity,persistence])
        if not result.get('ok'):raise RuntimeError(result.get('error'))
        self.records=result['records']

    def fingerprint_pool(self):
        pool=load_presets(self.version)['presets']['windows']
        used={r.get('presetIndex') for r in self.records}
        signature=lambda p:json.dumps([p.get('navigator'),p.get('webgl'),p.get('screen')],sort_keys=True)
        used.update(i for i,preset in enumerate(pool) if signature(preset)==signature(self.preset))
        result=[]
        for index,preset in enumerate(pool):
            if index in used:continue
            fp=generate_context_fingerprint(preset=preset,ff_version=self.version)
            result.append({'presetIndex':index,'initScript':fp['init_script'],'fingerprint':fp['config']})
        return result

    def checkpoint(self,tabs=None):
        if not self.ready:return
        self.sync_native()
        active=[r for r in self.records if not r.get('deleted')]
        cookies=self.marionette.execute_script("""
          const {TargetRegistry}=ChromeUtils.importESModule('chrome://juggler/content/TargetRegistry.js');
          const registry=TargetRegistry.instance();
          return arguments[0].map(id=>({id,cookies:registry.browserContextForUserContextId(id)?.getCookies().filter(c=>c.expires===-1)||[]}));
        """,script_args=[[0,*[r['userContextId'] for r in active]]])
        write_json(self.directory/'session-cookies.json',{str(x['id']):x['cookies'] for x in cookies})
        if isinstance(tabs,list):
            known={self.identity,*[r['id'] for r in active]}
            valid=[{'identity':t['identity'],'url':t['url']} for t in tabs if t.get('identity') in known and isinstance(t.get('url'),str) and t['url'].startswith(('http://','https://','about:blank'))]
            write_json(self.directory/'tabs.json',valid)

    def run(self,start_url=None,headless=False,addon=None):
        sock=socket.socket();sock.bind(('127.0.0.1',0));port=sock.getsockname()[1];sock.close()
        endpoint_path=self.directory/'controller.json';write_json(endpoint_path,self.endpoint)
        os.environ['EMAO_BROWSER_CONTROLLER']=str(endpoint_path)
        os.environ['EMAO_BROWSER_IDENTITY']=self.identity
        threading.Thread(target=self.server.serve_forever,daemon=True).start()
        try:
            with Camoufox(headless=headless,os='windows',persistent_context=True,
                user_data_dir=str(self.profile_root/self.identity),no_viewport=True,
                fingerprint_preset=self.preset,locale=['zh-CN','en-US'],
                addons=[str(addon or ROOT/'extension')],allow_addon_new_tab=True,
                args=['-marionette','-remote-allow-system-access'],
                firefox_user_prefs={'marionette.port':port,'browser.startup.page':0,
                  'extensions.eventPages.enabled':False,
                  'browser.sessionstore.resume_from_crash':False,'browser.tabs.warnOnClose':False,
                  'privacy.userContext.enabled':True,'privacy.userContext.ui.enabled':True,
                  'datareporting.policy.dataSubmissionEnabled':False}) as context:
                self.version=context.browser.version.split('.')[0]
                if self.version!='156':raise RuntimeError('此版本的身份适配已验证 Camoufox 156，请先完成新内核兼容性验证')
                self.marionette=Marionette(host='127.0.0.1',port=port,socket_timeout=30)
                self.marionette.start_session({'strictFileInteractability':False});self.marionette.set_context('chrome')
                with self.lock:
                    self.bootstrap(self.records);self.ready=True
                if start_url:context.pages[0].goto(start_url)
                print(json.dumps({'ready':True,'identity':self.identity,'port':self.server.server_port}),flush=True)
                try:context.wait_for_event('close',timeout=0)
                except Exception:
                    if context.browser.is_connected():raise
        finally:
            self.closed.set();self.ready=False;self.server.shutdown()
            endpoint_path.unlink(missing_ok=True)

def main():
    parser=argparse.ArgumentParser();parser.add_argument('identity',nargs='?',default='workspace')
    parser.add_argument('url',nargs='?');parser.add_argument('--profile-root',default=str(ROOT/'.profiles'))
    parser.add_argument('--headless',action='store_true');parser.add_argument('--addon')
    args=parser.parse_args();Workspace(args.identity,args.profile_root).run(args.url,args.headless,args.addon)

if __name__=='__main__':main()
