"""Isolated real Camoufox driver. It never opens a daily browser profile."""
import json,os,shutil,sys,threading,importlib.util
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
CAM=ROOT/'adapters'/'camoufox'
sys.path.insert(0,str(CAM))
from workspace_browser import Workspace
run_dir=Path(sys.argv[2])
workspace=Workspace(sys.argv[1],run_dir/'profiles',state_root=run_dir/'camoufox-state')
addon=run_dir/'extension'
shutil.copytree(CAM/'extension',addon,dirs_exist_ok=True)
manifest_path=addon/'manifest.json'
manifest=json.loads(manifest_path.read_text(encoding='utf-8'))
extension_id=manifest['browser_specific_settings']['gecko']['id']
manifest['background']['scripts'].insert(0,'test-native-messaging.js')
manifest_path.write_text(json.dumps(manifest,ensure_ascii=False),encoding='utf-8')
background=addon/'background.js'
background.write_text(background.read_text(encoding='utf-8').replace('browser.runtime.sendNativeMessage(', 'testNativeMessage('),encoding='utf-8')
broker=json.loads((Path(os.environ['EMAO_BROWSER_STATE_DIR'])/'endpoint.json').read_text(encoding='utf-8'))
responses={'endpoint':{'ok':True,**broker},'runtime':{'ok':True,**workspace.endpoint}}
(addon/'test-native-messaging.js').write_text('''
async function testNativeMessage(host, { action }) {
  if (host !== 'com.emaostudio.browser') throw Error('Unexpected native host: ' + host);
  const responses = '''+json.dumps(responses)+''';
  return responses[action];
}
''',encoding='utf-8')
spec=importlib.util.spec_from_file_location('clipboard_backup',CAM/'tests'/'clipboard-backup.py')
module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
clipboard_backup=None
def commands():
 global clipboard_backup
 for line in sys.stdin:
  request={}
  try:
   request=json.loads(line)
   with workspace.lock:
    if not workspace.ready:raise RuntimeError('not ready')
    action=request['action']
    if action=='status':result=workspace.status()
    elif action=='native_create':
     result=workspace.marionette.execute_script("""
       const {ContextualIdentityService:C}=ChromeUtils.importESModule('moz-src:///toolkit/components/contextualidentity/ContextualIdentityService.sys.mjs');
       const identity=C.create(arguments[0],'fingerprint',arguments[2]||'green');
       const w=Services.wm.getMostRecentWindow('navigator:browser');
       w.gBrowser.selectedTab=w.gBrowser.addTab(arguments[1],{userContextId:identity.userContextId,triggeringPrincipal:Services.scriptSecurityManager.getSystemPrincipal()});
       return {cookieStoreId:'firefox-container-'+identity.userContextId,userContextId:identity.userContextId};
     """,script_args=[request['name'],request['url'],request.get('color')])
    elif action=='native_rename':result=workspace.marionette.execute_script("const {ContextualIdentityService:C}=ChromeUtils.importESModule('moz-src:///toolkit/components/contextualidentity/ContextualIdentityService.sys.mjs');return C.update(arguments[0],arguments[1],'fingerprint','green')",script_args=[request['userContextId'],request['name']])
    elif action=='native_delete':result=workspace.marionette.execute_script("const {ContextualIdentityService:C}=ChromeUtils.importESModule('moz-src:///toolkit/components/contextualidentity/ContextualIdentityService.sys.mjs');C.closeContainerTabs(arguments[0]);return C.remove(arguments[0])",script_args=[request['userContextId']])
    elif action=='chrome_state':
     result=workspace.marionette.execute_script("""
       return [...Services.wm.getEnumerator('navigator:browser')].map(w=>({
         version:Services.appinfo.version,
         hasExtensionSidebar:[...w.SidebarController.sidebars].some(([,v])=>v.extensionId===arguments[0]),
         tabs:[...w.gBrowser.tabs].map(t=>({container:t.userContextId,url:t.linkedBrowser.currentURI.spec,
           selected:t.selected,groupId:t.group?.id??null,groupLabel:t.group?.label??null}))
       }));
     """,script_args=[extension_id])
    elif action=='clipboard_backup':clipboard_backup=module.ClipboardBackup();result={'supported':clipboard_backup.supported,'formats':len(clipboard_backup.data)}
    elif action=='clipboard_restore':
     if clipboard_backup:clipboard_backup.restore();clipboard_backup=None
     result=True
    elif action=='screenshot':Path(request['path']).write_bytes(workspace.marionette.screenshot(full=False,format='binary'));result=True
    elif action=='close':
     workspace.checkpoint()
     try:workspace.marionette.execute_script('Services.startup.quit(Ci.nsIAppStartup.eAttemptQuit)')
     except Exception:pass
     result=True
    else:raise ValueError('unknown action')
   print(json.dumps({'id':request['id'],'ok':True,'result':result}),flush=True)
  except Exception as e:print(json.dumps({'id':request.get('id'),'ok':False,'error':str(e)}),flush=True)
threading.Thread(target=commands,daemon=True).start()
workspace.run(sys.argv[3],True,addon)
