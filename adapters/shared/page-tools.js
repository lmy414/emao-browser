import { notifyVisual } from './overlay-controller.js';

(() => {
  if(globalThis.__EMAO_PAGE_TOOLS__)return;
  const refs=new Map(),elementRefs=new WeakMap(),nativeOperations=new Map(),frameOperations=new Map();let sequence=0;
  const ax=globalThis.EmaoA11y;if(!ax)throw Error('ACCESSIBILITY_ASSET_MISSING：请运行 npm run build。');
  const doc=Array.from(crypto.getRandomValues(new Uint8Array(4)),b=>b.toString(16).padStart(2,'0')).join('');
  const clean=(s,n=180)=>String(s||'').replace(/\s+/g,' ').trim().slice(0,n);
  const parent=el=>el.assignedSlot||el.parentElement||el.getRootNode()?.host;
  const overlayNode=el=>el?.matches('emao-overlay,[data-emao-overlay]');
  function insideOverlay(el){
    for(let p=el;p;p=parent(p))if(overlayNode(p))return true;
    return false;
  }
  function visible(el){
    if(!el?.isConnected||!el.getClientRects().length)return false;
    for(let p=el;p;p=parent(p)){if(overlayNode(p))return false;const css=getComputedStyle(p);if(p.hidden||p.getAttribute('aria-hidden')==='true'||css.visibility==='hidden'||css.display==='none')return false;}
    return true;
  }
  const role=el=>ax.getRole(el)||(el.type==='password'?'textbox':el.isContentEditable?'textbox':el.localName==='summary'?'button':el.localName==='iframe'?'iframe':el.tabIndex>=0||el.hasAttribute('onclick')?'generic':null);
  const name=el=>clean(ax.computeAccessibleName(el,{computedStyleSupportsPseudoElements:false}));
  const groups=new Set(['main','navigation','region','form','group','dialog','alertdialog','table','row','listitem','article','tabpanel']);
  function context(el){
    const result=[];for(let p=parent(el);p&&result.length<4;p=parent(p)){const r=role(p);if(groups.has(r))result.unshift({role:r,name:name(p)||clean(p.querySelector('legend,caption,h1,h2,h3,h4')?.textContent)||(['row','listitem'].includes(r)?clean(p.innerText):'')});}return result;
  }
  const signature=el=>JSON.stringify([role(el),name(el),el.type,el.getAttribute('href'),context(el),interactive(el)?null:clean(el.textContent)]);
  function refFor(el){
    const sig=signature(el),old=elementRefs.get(el);if(old&&refs.get(old)?.signature===sig)return old;
    if(old)refs.delete(old);const ref=doc+'-e'+(++sequence);refs.set(ref,{el,signature:sig});elementRefs.set(el,ref);return ref;
  }
  function walk(root=document){
    const nodes=[],seen=new Set(),stack=[...root.children].reverse();let scanned=0;
    while(stack.length&&scanned++<20000){const el=stack.pop();if(seen.has(el)||overlayNode(el))continue;seen.add(el);nodes.push(el);const assigned=el.localName==='slot'?el.assignedElements({flatten:true}):[];stack.push(...[...(assigned.length?assigned:el.shadowRoot?.children||el.children)].reverse());}
    return {nodes,truncated:!!stack.length};
  }
  const interactive=el=>el.matches('a[href],button,input:not([type=hidden]),textarea,select,summary,iframe,frame,[contenteditable=true],[onclick],[tabindex]')||['button','link','textbox','searchbox','checkbox','radio','switch','combobox','listbox','option','tab','menuitem','menuitemcheckbox','menuitemradio','slider','spinbutton','treeitem'].includes(role(el));
  const placeholder=el=>el.placeholder||el.getAttribute('aria-placeholder')||el.getAttribute('data-placeholder')||'';
  const readValue=el=>String(el.isContentEditable?el.textContent:el.value??'').replace(/\r\n?/g,'\n');
  const measured=el=>el.isContentEditable?readValue(el).replace(/\n/g,''):readValue(el);
  const count=s=>Array.from(s).length;
  function insertionState(el, raw = false){
    const length = text => (raw ? text.replace(/\r\n?/g, '\n') : text.replace(/\r|\n/g, '')).length;
    const value=raw?readValue(el):measured(el);let start=value.length,end=start;
    const active=el.getRootNode().activeElement||document.activeElement;
    if(active===el){
      if(typeof el.selectionStart==='number'){start=el.selectionStart;end=el.selectionEnd;}
      else if(el.isContentEditable){const selection=getSelection();if(selection.rangeCount){const r=selection.getRangeAt(0);if(el.contains(r.startContainer)&&el.contains(r.endContainer)){const before=r.cloneRange();before.selectNodeContents(el);before.setEnd(r.startContainer,r.startOffset);start=length(before.toString());end=start+length(r.toString());}}}
    }
    return {value,start,end};
  }
  function states(el){
    const result={disabled:ax.isDisabled(el)||el.matches(':disabled'),readOnly:!!el.readOnly||el.getAttribute('aria-readonly')==='true',required:!!el.required||el.getAttribute('aria-required')==='true'};
    for(const key of ['checked','selected','expanded','pressed','invalid','busy','current'])if(el.hasAttribute('aria-'+key))result[key]=el.getAttribute('aria-'+key);
    if(el.type==='checkbox'||el.type==='radio')result.checked=el.indeterminate?'mixed':el.checked;
    if(el.localName==='option')result.selected=el.selected;
    return result;
  }
  function describe(el){
    const r=role(el)||el.localName,n=name(el),state=states(el),box=el.getBoundingClientRect();
    const result={ref:refFor(el),role:r,name:n,tag:el.localName,type:el.type||undefined,context:context(el),states:{...state,visible:visible(el)},
      inViewport:box.bottom>0&&box.right>0&&box.top<document.documentElement.clientHeight&&box.left<document.documentElement.clientWidth};
    const description=clean(ax.computeAccessibleDescription(el));if(description)result.description=description;
    if(placeholder(el))result.placeholder=clean(placeholder(el));if(!n)result.nameMissing=true;
    if(el.matches('iframe,frame')){result.frameTarget=true;result.frameUrl=el.getAttribute('src')||'about:blank';result.frameHint='使用 frameRef:'+result.ref+' 进入此框架；原 frameId 可指定父框架。';}
    if(el.href)result.href=el.href;
    if(el.type==='password'){result.value='[redacted]';result.sensitive=true;}
    else if('value'in el&&el.type!=='file'&&!['button','submit','reset'].includes(el.type))result.value=clean(el.value,300);
    if(el.isContentEditable)result.value=clean(el.textContent,300);
    if(el instanceof HTMLSelectElement){result.options=[...el.options].slice(0,60).map(o=>({value:o.value,name:o.label,selected:o.selected,disabled:o.disabled||o.parentElement?.disabled===true}));result.optionsTruncated=el.options.length>60;}
    result.actions=[];
    if(interactive(el)&&!state.disabled){if(visible(el)){result.actions.push('click','hover');if(!state.readOnly&&(el.isContentEditable||el instanceof HTMLTextAreaElement||el instanceof HTMLInputElement&&!['checkbox','radio','button','submit','reset','file','hidden','range','color'].includes(el.type)))result.actions.push('fill','type','insert_text','clear');if(el instanceof HTMLSelectElement)result.actions.push('select');if(['checkbox','radio'].includes(el.type))result.actions.push('check');result.actions.push('press');}if(el.type==='file')result.actions.push('upload');}
    return result;
  }
  function locate(a){
    const allowed=el=>visible(el)||(a.action==='upload'&&el.matches('input[type=file]')&&!insideOverlay(el));
    if(a.ref){const record=refs.get(a.ref),el=record?.el;if(!el?.isConnected||signature(el)!==record.signature)throw Error('STALE_REF：引用已失效或元素含义已改变，请重新 snapshot/find；不要盲目重试原操作。');if(!allowed(el))throw Error('TARGET_HIDDEN：目标已隐藏，请重新 snapshot。');return el;}
    let matches=[];
    if(a.selector)matches=[...document.querySelectorAll(a.selector)];
    else if(a.role){
      matches=walk().nodes.filter(el=>role(el)===a.role);
      if(a.name!==undefined)matches=matches.filter(el=>name(el)===a.name);
    }
    matches=matches.filter(allowed);
    if(matches.length!==1)throw Error(matches.length?'AMBIGUOUS_TARGET：匹配到 '+matches.length+' 个元素。请 snapshot/find，根据 context 选择精确 ref。':'TARGET_NOT_FOUND：没有找到目标元素，请 snapshot/find 后重试。');
    return matches[0];
  }
  function edit(el,value){
    if(states(el).disabled||states(el).readOnly)throw Error('TARGET_NOT_EDITABLE：目标输入框不可编辑。');
    el.focus();
    if(el.isContentEditable)throw Error('NATIVE_INPUT_REQUIRED：富文本必须使用原生输入。');
    const proto=el instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;
    const setter=Object.getOwnPropertyDescriptor(proto,'value')?.set;
    if(!setter)throw Error('目标不是文本输入框。');setter.call(el,value);
    el.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText',data:value}));
    el.dispatchEvent(new Event('change',{bubbles:true}));
  }
  function editInFirefox(el, a, before) {
    if (!before.actions.includes(a.action)) throw Error('TARGET_NOT_EDITABLE：目标不是可编辑的文本控件。');
    const text = a.action === 'clear' ? '' : String(a.text ?? '').replace(/\r\n?/g, '\n');
    const replace = a.action === 'fill' || a.action === 'clear';
    const { value, start, end } = insertionState(el, true);
    const inputType = a.action === 'clear' ? 'deleteContentBackward' : 'insertText';
    const input = { bubbles: true, composed: true, inputType, data: a.action === 'clear' ? null : text };
    const range = document.createRange(), selection = getSelection();
    if (el.isContentEditable) {
      range.selectNodeContents(el);
      if (!replace) {
        const selected = (el.getRootNode().activeElement ?? document.activeElement) === el && selection.rangeCount ? selection.getRangeAt(0) : null;
        if (selected && el.contains(selected.startContainer) && el.contains(selected.endContainer)) {
          range.setStart(selected.startContainer, selected.startOffset);
          range.setEnd(selected.endContainer, selected.endOffset);
        } else range.collapse(false);
      }
    }
    el.focus();
    const expected = replace ? text : value.slice(0, start) + text + value.slice(end);
    if (!el.dispatchEvent(new InputEvent('beforeinput', { ...input, cancelable: true }))) return { expected };
    if (el.isContentEditable) {
      range.deleteContents();
      if (text) {
        const node = document.createTextNode(text);
        range.insertNode(node);
        range.setStartAfter(node);
      }
      range.collapse(true);
      selection.removeAllRanges();
      selection.addRange(range);
    } else {
      const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, expected);
      if (typeof el.selectionStart === 'number') {
        const caret = (replace ? 0 : start) + text.length;
        el.setSelectionRange(caret, caret);
      }
    }
    el.dispatchEvent(new InputEvent('input', input));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return { expected };
  }
  function pressInFirefox(el, chord) {
    const parts = String(chord ?? '').split('+');
    const key = parts.pop();
    if (!key) throw Error('请指定按键名称。例如 Enter 或 Control+A。');
    const options = { key, bubbles: true, composed: true, cancelable: true,
      ctrlKey: parts.includes('Control'), shiftKey: parts.includes('Shift'), altKey: parts.includes('Alt'), metaKey: parts.includes('Meta') };
    el.focus();
    el.dispatchEvent(new KeyboardEvent('keydown', options));
    el.dispatchEvent(new KeyboardEvent('keyup', options));
  }
  async function run(a){
    if(a.action==='snapshot'||a.action==='find')return snapshot(a);
    if(a.action==='inspect_target'){
      const el=locate(a);
      return {name:name(el),url:location.href,ref:refFor(el)};
    }
    if(a.action==='frame_prepare'){
      const el=locate(a);if(!el.matches('iframe,frame'))throw Error('TARGET_NOT_FRAME：frameRef 必须指向已观察到的 iframe。');
      let child;try{child=el.contentDocument;}catch{}
      if(!child?.documentElement)throw Error('FRAME_ACCESS_DENIED：无法从父页面读取此框架，请使用 frames 中的 frameId。');
      const attribute='data-emao-frame-'+crypto.randomUUID().replaceAll('-',''),token=crypto.randomUUID();child.documentElement.setAttribute(attribute,token);frameOperations.set(token,{child,attribute});return {attribute,token};
    }
    if(a.action==='frame_release'){const record=frameOperations.get(a.operationId);if(record)record.child.documentElement?.removeAttribute(record.attribute);frameOperations.delete(a.operationId);return {ok:true};}
    if(a.action==='native_prepare'){
      const action=a.nativeAction,hasTarget=a.ref||a.selector||a.role;
      const el=action==='evaluate'?null:hasTarget?locate({...a,action}):action==='press'&&!insideOverlay(document.activeElement)?document.activeElement:null;
      if(action!=='evaluate'&&!el)throw Error('EXPLICIT_TARGET_REQUIRED：请指定输入目标的 ref 或 selector。');
      const before=el?describe(el):null;
      if(before?.states.disabled)throw Error('TARGET_DISABLED：目标处于禁用状态。');
      if(action==='fill'&&!el.isContentEditable)return {needsNative:false};
      if(['type','insert_text','clear','fill'].includes(action)&&!before.actions.includes(action))throw Error('TARGET_NOT_EDITABLE：目标不是可编辑的文本控件。');
      if(action==='upload'&&el.type!=='file')throw Error('目标不是文件上传框。');
      const originalSignature=el?signature(el):null;
      if(a.approachNative&&a.overlayToken&&visible(el)){
        el.scrollIntoView({block:'center',inline:'nearest'});
        const approach=notifyVisual({...a,action},el);
        if(approach){
          await approach;
          if(!el.isConnected||signature(el)!==originalSignature||states(el).disabled)throw Error('STALE_TARGET：原生操作目标已变化。');
        }
      }
      const attribute='data-emao-native-'+crypto.randomUUID().replaceAll('-',''),operationId=crypto.randomUUID();
      document.documentElement.setAttribute(attribute,doc);el?.setAttribute(attribute,operationId);
      nativeOperations.set(operationId,{el,before,attribute,action,signature:originalSignature,insertion:el&&['type','insert_text','fill','clear'].includes(action)?insertionState(el):null});
      return {needsNative:true,proof:{attribute,operationId,documentId:doc}};
    }
    if(a.action==='native_release'||a.action==='native_finish'){
      const record=nativeOperations.get(a.operationId);if(!record)throw Error('STALE_TARGET：原生操作文档已失效。');
      nativeOperations.delete(a.operationId);document.documentElement.removeAttribute(record.attribute);record.el?.removeAttribute(record.attribute);
      if(a.action==='native_release')return {ok:true};
      const {el,before,action,insertion}=record,targetReplaced=!!el&&!el.isConnected;
      // A replacement may be inspected for diagnostics; no input is replayed and
      // the old ref remains stale. Ambiguous replacements are never guessed.
      const replacements=targetReplaced?walk().nodes.filter(n=>visible(n)&&signature(n)===record.signature):[];
      const current=el?.isConnected?el:replacements.length===1?replacements[0]:null,after=current?describe(current):null;
      let verified=null,writeVerification;
      if(insertion){
        const text=el.isContentEditable?String(a.text||'').replace(/\r|\n/g,''):String(a.text||'').replace(/\r\n?/g,'\n');
        const expected=action==='clear'?'':action==='fill'?text:insertion.value.slice(0,insertion.start)+text+insertion.value.slice(insertion.end),actual=current?measured(current):null;
        verified=actual!==null&&actual===expected;
        writeVerification={expectedCharacters:count(action==='clear'?'':text),actualCharacters:actual===null?null:action==='clear'||action==='fill'?count(actual):Math.max(0,count(actual)-count(insertion.value)+count(insertion.value.slice(insertion.start,insertion.end))),matched:verified,targetReplaced};
      }
      const failure=verified===false?{code:targetReplaced?'TARGET_REPLACED_DURING_INPUT':'WRITE_MISMATCH',reason:targetReplaced?'输入期间编辑器节点被替换，写入结果未完整匹配。':'编辑器当前值与预期不一致，可能拒绝输入或自行改写内容。'}:undefined;
      return {ok:true,action,inputSource:'firefox-webdriver',outcome:verified===true?'state_verified':'dispatched',stateChangeVerified:verified,writeVerification,verificationFailure:failure,target:before?{ref:before.ref,role:before.role,name:before.name,context:before.context}:null,before,after,businessOutcome:'unverified',next:failure?'请先重读 snapshot 核对已有内容；该编辑器建议 clear + insert_text，或 clipboard_write 后原生 Control+V。不要直接重试追加，以免重复。':'已派发原生输入；请核对 observation、编辑器字数和自动保存，必要时刷新验证持久化。'};
    }
    if(a.action==='dimensions')return {width:Math.max(innerWidth,document.documentElement.scrollWidth),height:Math.max(innerHeight,document.documentElement.scrollHeight)};
    if(a.action==='exists'){try{return !!locate(a);}catch(e){if(/TARGET_NOT_FOUND|TARGET_HIDDEN|STALE_REF/.test(e.message))return false;throw e;}}
    if(a.action==='scroll'){scrollBy({left:a.x||0,top:a.y??600,behavior:'instant'});return {ok:true};}
    if(!a.domInput&&['press','type','insert_text','clear'].includes(a.action))throw Error('NATIVE_INPUT_REQUIRED：请通过原生浏览器服务执行输入。');
    const el=a.action==='press'&&!a.ref&&!a.selector&&!a.role?document.activeElement:locate(a);
    if(!el||insideOverlay(el))throw Error('EXPLICIT_TARGET_REQUIRED：请指定网页内的控件。');
    const before=describe(el);if(before.states.disabled)throw Error('TARGET_DISABLED：目标处于禁用状态。');el.scrollIntoView({block:'center',inline:'nearest'});
    const approach=notifyVisual(a,el);
    if(approach){
      await approach;
      if(!el.isConnected||locate({...a,ref:before.ref})!==el||states(el).disabled)throw Error('STALE_TARGET：页面操作目标已变化。');
    }
    let domEdit;
    if(a.action==='click'){el.focus();el.click();}
    else if(a.domInput&&['fill','type','insert_text','clear'].includes(a.action))domEdit=editInFirefox(el,a,before);
    else if(a.action==='fill')edit(el,a.text||'');
    else if(a.action==='press')pressInFirefox(el,a.key);
    else if(a.action==='select'){
      if(!(el instanceof HTMLSelectElement))throw Error('目标不是下拉框。');
      const option=[...el.options].find(o=>o.value===a.text||o.label===a.text);if(!option)throw Error('未找到目标选项。');
      if(option.disabled||option.parentElement?.disabled)throw Error('OPTION_DISABLED：选项不可用。');el.value=option.value;el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));
    }else if(a.action==='check'){
      if(el.type!=='checkbox'&&el.type!=='radio')throw Error('目标不是勾选框。');if(el.type==='radio'&&a.checked===false)throw Error('RADIO_CANNOT_UNCHECK：请选择同组其他单选项。');if(el.checked!==(a.checked??true))el.click();
    }else if(a.action==='hover'){
      for(const type of ['pointerover','pointerenter','mouseover','mouseenter']){
        const EventType=a.domInput&&type.startsWith('pointer')?PointerEvent:MouseEvent;
        el.dispatchEvent(new EventType(type,{bubbles:!a.domInput||type.endsWith('over'),pointerType:'mouse'}));
      }
    }else if(a.action==='upload'){
      if(el.type!=='file')throw Error('目标不是文件上传框。');const data=new DataTransfer();
      for(const f of a.filesData||[]){const bytes=Uint8Array.from(atob(f.data),c=>c.charCodeAt(0));data.items.add(new File([bytes],f.name,{type:f.mimeType||'application/octet-stream'}));}
      el.files=data.files;el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));
    }else throw Error('不支持的页面操作：'+a.action);
    const after=el.isConnected?describe(el):null;
    const verified=domEdit?!!after&&readValue(el)===domEdit.expected:a.action==='fill'?!!after&&(el.isContentEditable?el.textContent:el.value)===(a.text||''):a.action==='check'?el.checked===(a.checked??true):a.action==='select'?[...el.selectedOptions].some(o=>o.value===a.text||o.label===a.text):null;
    const mismatch = a.domInput ? '操作未达到预期，请重读 snapshot 核对当前值，再决定后续动作。' : '填写未达到预期，请重读 snapshot；富文本建议 clear + insert_text，或 clipboard_write 后 Control+V。';
    return {ok:true,action:a.action,...(a.domInput&&{inputSource:'dom'}),outcome:verified===true?'state_verified':'dispatched',stateChangeVerified:verified,writeVerification:a.action==='fill'||domEdit?{expectedCharacters:count(domEdit?.expected??(a.text||'')),actualCharacters:after?count(domEdit?readValue(el):measured(el)):null,matched:verified,targetReplaced:!after}:undefined,verificationFailure:verified===false?{code:after?'WRITE_MISMATCH':'TARGET_REPLACED_DURING_INPUT',reason:after?'当前字段值未达到预期，页面可能拒绝或改写了填写内容。':'填写过程中目标节点被替换，原引用已失效。'}:undefined,target:{ref:before.ref,role:before.role,name:before.name,context:before.context},before,after,businessOutcome:'unverified',next:verified===false?mismatch:'根据 observation 中的页面状态确认结果；异步保存未完成时使用 wait 或 snapshot，不要因没有报错就宣称成功。'};
  }
  function snapshot(a={}){
    if(a.action==='find'&&!a.query)throw Error('QUERY_REQUIRED：find 需要 query。');
    for(const [id,record] of refs)if(!record.el.isConnected)refs.delete(id);
    const root=a.ref||a.selector||a.role?locate(a):document,walked=walk(root),nodes=root.nodeType===1?[root,...walked.nodes]:walked.nodes,all=nodes.filter(visible);
    const query=clean(a.query,200).toLowerCase(),candidates=nodes.filter(el=>interactive(el)&&(visible(el)||el.matches('input[type=file]')||a.includeHidden===true));
    const semantic=query?candidates.filter(el=>[role(el),name(el),el.localName,el.type,ax.computeAccessibleDescription(el),placeholder(el),JSON.stringify(context(el))].join(' ').toLowerCase().includes(query)):candidates;
    const textMatches=query?all.filter(el=>!interactive(el)&&!el.matches('script,style,noscript')&&clean(el.innerText||el.textContent,4000).toLowerCase().includes(query)&&![...el.children].some(c=>visible(c)&&clean(c.innerText||c.textContent,4000).toLowerCase().includes(query))):[];
    const matched=[...new Set([...semantic,...textMatches])];
    const offset=Math.max(0,Math.floor(a.offset||0)),limit=Math.max(1,Math.min(500,Math.floor(a.limit||150))),maxText=Math.max(0,Math.min(30000,a.maxText??8000));
    const controls=matched.slice(offset,offset+limit).map(el=>{const d=describe(el),textMatch=textMatches.includes(el);const result={...d,text:textMatch?clean(el.innerText||el.textContent):d.name,disabled:d.states.disabled,...(textMatch?{matchKind:'visible_text',actions:['click','hover']}:{})};if(!a.compact)return result;return {ref:d.ref,role:d.role,name:d.name||undefined,text:textMatch?result.text:undefined,type:d.type,states:Object.fromEntries(Object.entries(d.states).filter(([key,value])=>value!==false||['visible','checked','selected'].includes(key))),value:d.value?.slice(0,120),placeholder:d.placeholder,actions:result.actions,context:d.context.length?d.context.slice(-1):undefined,frameTarget:d.frameTarget,matchKind:result.matchKind};});
    const structure=all.filter(el=>groups.has(role(el))||['heading','alert','status','columnheader','rowheader'].includes(role(el))).slice(0,100).map(el=>({ref:refFor(el),role:role(el),name:name(el)||clean(el.innerText,250),context:context(el)}));
    const text=(root===document?document.body?.innerText:root.innerText)||'',textLimit=a.compact&&a.maxText===undefined?0:maxText;
    return {schemaVersion:2,source:'dom-accessibility',documentId:doc,title:document.title,url:location.href,readyState:document.readyState,
      outputMode:a.compact?'compact':'full',text:query?'':text.slice(0,textLimit),controls,structure:a.compact?undefined:structure,
      alerts:all.filter(el=>['alert','status','alertdialog'].includes(role(el))||el.hasAttribute('aria-live')).slice(0,20).map(el=>({role:role(el)||'live',text:clean(el.innerText,500)})),
      pagination:{offset,limit,total:matched.length,nextOffset:offset+limit<matched.length?offset+limit:null},
      truncated:{scan:walked.truncated,controls:offset+limit<matched.length,text:!query&&text.length>textLimit,structure:!a.compact&&all.filter(el=>groups.has(role(el))||['heading','alert','status','columnheader','rowheader'].includes(role(el))).length>100},
      limitations:['DOM 语义近似，不是浏览器完整无障碍树；无标签控件不会推测名称。','支持开放 Shadow DOM；iframe 用 frames 的 frameId 单独读取；封闭 Shadow DOM、Canvas 需截图或原有工具。']};
  }
  globalThis.__EMAO_PAGE_TOOLS__={run,notifyVisual,hit:(x,y)=>document.elementsFromPoint(x,y).find(el=>!insideOverlay(el))};
})();
