"""Firefox-native input and main-world JS, bound to an extension tab and document."""
from pathlib import Path
from marionette_driver.marionette import ActionSequence
from marionette_driver.keys import Keys


KEYS = {
    'Control': Keys.CONTROL, 'ControlOrMeta': Keys.CONTROL, 'Ctrl': Keys.CONTROL,
    'Shift': Keys.SHIFT, 'Alt': Keys.ALT, 'Meta': Keys.META,
    'Enter': Keys.ENTER, 'Return': Keys.RETURN, 'Tab': Keys.TAB,
    'Backspace': Keys.BACK_SPACE, 'Delete': Keys.DELETE, 'Escape': Keys.ESCAPE,
    'Space': ' ', 'ArrowLeft': Keys.LEFT, 'ArrowRight': Keys.RIGHT,
    'ArrowUp': Keys.UP, 'ArrowDown': Keys.DOWN, 'Home': Keys.HOME,
    'End': Keys.END, 'PageUp': Keys.PAGE_UP, 'PageDown': Keys.PAGE_DOWN,
    'Insert': Keys.INSERT, **{f'F{i}': getattr(Keys, f'F{i}') for i in range(1, 13)},
}


def key_sequence(key):
    parts = key.split('+') if key != '+' else ['+']
    if key.endswith('++'):
        parts = parts[:-2] + ['+']
    if not parts or any(p not in ('Control', 'ControlOrMeta', 'Ctrl', 'Shift', 'Alt', 'Meta') for p in parts[:-1]):
        raise ValueError('INVALID_KEY：组合键格式应为 Control+A、Shift+Enter 等。')
    result = []
    for part in parts:
        if part in KEYS:
            result.append(KEYS[part])
        elif len(part) == 1:
            result.append(part)
        else:
            raise ValueError('INVALID_KEY：未知键名 ' + part)
    return result


def press(driver, key):
    values = key_sequence(key)
    action = ActionSequence(driver, 'key', 'emao-native-keyboard')
    for value in values:
        action.key_down(value)
    for value in reversed(values):
        action.key_up(value)
    try:
        action.perform()
    finally:
        # Release modifiers even when navigation or a page handler interrupts input.
        driver.actions.release()


def insert_text(driver, element, text):
    # Use Firefox's native editor: a single beforeinput/input transaction.
    # The system sandbox is internal only; user evaluate never receives it.
    driver.execute_script("""
      const [el,text]=arguments,win=el.ownerDocument.defaultView;
      const editor=el.editor||win.docShell.editingSession.getEditorForWindow(win);
      if(!editor)throw Error('NATIVE_INSERT_UNAVAILABLE：无法取得当前控件的原生编辑器。');
      if(typeof editor.insertText!=='function')throw Error('NATIVE_INSERT_UNAVAILABLE：当前原生编辑器没有 insertText 接口。');
      editor.insertText(text);
    """, script_args=[element, text], sandbox='system')


def execute(workspace, request):
    driver = workspace.marionette
    scope = request['identity']
    known = {workspace.identity: 0, **{r['id']: r['userContextId'] for r in workspace.records if not r.get('deleted')}}
    if scope not in known:
        raise ValueError('IDENTITY_MISMATCH：身份已删除，请重新读取页面清单。')
    action = request['action']
    if action not in ('evaluate', 'press', 'type', 'insert_text', 'clear', 'fill', 'upload', 'clipboard_read', 'clipboard_write'):
        raise ValueError('不支持的原生操作')
    driver.set_context('chrome')
    try:
        # These interfaces are checked against the installed Firefox 156 sources.
        # No URL/title/order matching, and no cached Playwright Page after tab moves.
        target = driver.execute_script("""
          const {ExtensionParent}=ChromeUtils.importESModule('resource://gre/modules/ExtensionParent.sys.mjs');
          const {NavigableManager}=ChromeUtils.importESModule('chrome://remote/content/shared/NavigableManager.sys.mjs');
          const tab=ExtensionParent.apiManager.global.tabTracker.getTab(arguments[0],null);
          const browser=tab?.linkedBrowser;
          if(!browser || browser.browsingContext.originAttributes.userContextId!==arguments[1])throw Error('IDENTITY_MISMATCH：标签已关闭或身份已改变。');
          const top=browser.browsingContext,frame=arguments[2]?BrowsingContext.get(arguments[2]):top;
          if(!frame||frame.top!==top)throw Error('STALE_TARGET：iframe 已失效。');
          const path=[];for(let f=frame;f.parent;f=f.parent)path.unshift(f.parent.children.indexOf(f));
          return {handle:NavigableManager.getIdForBrowser(browser),path};
        """, script_args=[request['tabId'], known[scope], request.get('frameId', 0)])
        if action in ('clipboard_read', 'clipboard_write'):
            if action == 'clipboard_write':
                text=request.get('text')
                if not isinstance(text,str):raise ValueError('TEXT_REQUIRED：clipboard_write 需要 text。')
                driver.execute_script("Cc['@mozilla.org/widget/clipboardhelper;1'].getService(Ci.nsIClipboardHelper).copyString(arguments[0]);",script_args=[text])
                return {'ok':True,'writtenCharacters':len(text),'clipboardScope':'system'}
            text=driver.execute_script("""
              const trans=Cc['@mozilla.org/widget/transferable;1'].createInstance(Ci.nsITransferable);trans.init(null);trans.addDataFlavor('text/plain');
              Services.clipboard.getData(trans,Ci.nsIClipboard.kGlobalClipboard);const data={};
              try{trans.getTransferData('text/plain',data);return {text:data.value.QueryInterface(Ci.nsISupportsString).data,hasText:true};}catch{return {text:'',hasText:false};}
            """)
            return {'ok':True,**text,'clipboardScope':'system'}
        driver.set_context('content')
        driver.switch_to_window(target['handle'], focus=False)
        driver.switch_to_default_content()
        for index in target['path']:
            driver.switch_to_frame(index)
        proof = request['proof']
        # The nonce is issued only after ref semantics and visibility are checked.
        # A reload, iframe navigation, or removed target invalidates it.
        element = driver.execute_script("""
          const [attribute,documentId,operationId,needsElement]=arguments;
          if(document.documentElement.getAttribute(attribute)!==documentId)throw Error('STALE_TARGET：文档已变化或操作已取消。');
          if(!needsElement)return null;
          function find(root){for(const el of root.querySelectorAll('*')){if(el.getAttribute(attribute)===operationId)return el;const nested=el.shadowRoot&&find(el.shadowRoot);if(nested)return nested;}return null;}
          const el=find(document);if(!el)throw Error('STALE_REF：操作目标已移除或操作已取消。');return el;
        """, script_args=[proof['attribute'], proof['documentId'], proof['operationId'], action != 'evaluate'])
        if action == 'evaluate':
            # Compile through WebDriver in the page realm. No <script>, eval(),
            # page CSP changes, DOM attributes carrying results, or page message bus.
            script = request.get('script', '')
            if not script:
                raise ValueError('SCRIPT_REQUIRED：evaluate 需要 script。')
            return driver.execute_async_script(
                "const done=arguments[arguments.length-1];(async()=>{const value=(" + script +
                ");return typeof value==='function'?await value():await value;})().then(result=>done({ok:true,result}),error=>done({ok:false,error:String(error?.message||error)}));",
                sandbox=None, script_timeout=min(max(request.get('timeout') or 15000, 100), 30000))
        if action == 'upload':
            files = request.get('filesData')
            if files is None:
                raise ValueError('FILES_REQUIRED：upload 需要本地文件列表。')
            paths = [str(Path(f['localPath']).resolve(strict=True)) for f in files]
            # WebDriver send_keys appends to a multiple file input. Reset its
            # selection first to retain set-input-files replacement semantics.
            # Unlike ElementClear, this also works on display:none inputs.
            driver.execute_script("arguments[0].value='';", script_args=[element])
            if not paths:
                driver.execute_script("for(const type of ['input','change'])arguments[0].dispatchEvent(new Event(type,{bubbles:true}));", script_args=[element])
            else:
                element.send_keys('\n'.join(paths))
            return {'ok': True, 'inputSource': 'firefox-webdriver' if paths else 'dom-file-reset', 'uploaded': len(paths)}
        editable = driver.execute_script("const el=arguments[0];if(el.disabled||(['type','insert_text','clear','fill'].includes(arguments[1])&&el.readOnly))throw Error('TARGET_NOT_EDITABLE');return el.isContentEditable||el.localName==='input'||el.localName==='textarea';", script_args=[element, action])
        if editable:
            # ElementSendKeys focuses across out-of-process iframe boundaries;
            # a content-script focus() alone can leave the parent frame active.
            element.send_keys('')
        else:
            driver.execute_script("arguments[0].focus();", script_args=[element])
        driver.execute_script("const el=arguments[0],doc=el.ownerDocument;let active=doc.activeElement;while(active?.shadowRoot?.activeElement)active=active.shadowRoot.activeElement;if(active!==el)throw Error('FOCUS_FAILED：原生输入未能聚焦目标。');", script_args=[element])
        if action == 'press':
            press(driver, request.get('key') or 'Enter')
        else:
            if action in ('clear', 'fill'):
                press(driver, 'Control+A')
            if action == 'clear' or action == 'fill' and not request.get('text'):
                press(driver, 'Backspace')
            if action in ('insert_text', 'fill') and request.get('text'):
                insert_text(driver, element, request['text'])
            elif action == 'type' and request.get('text'):
                element.send_keys(request['text'])
        return {'ok': True, 'inputSource': 'firefox-webdriver'}
    finally:
        driver.set_context('chrome')
