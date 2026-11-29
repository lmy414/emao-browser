import React, {useState, useEffect} from 'react';
import ReactDOM from 'react-dom';
import {Editor, EditorState, ContentState, convertToRaw, convertFromRaw} from 'draft-js';

const embedded=new URLSearchParams(location.search).has('embedded');
const storageKey='draft-native-regression-'+(embedded?'frame':'page');
const initial='原'.repeat(934)+'\n'+'稿'.repeat(933);
window.__editorEvents=[];
for(const type of ['keydown','beforeinput','input','change'])document.addEventListener(type,e=>window.__editorEvents.push({type,key:e.key,ctrl:e.ctrlKey,trusted:e.isTrusted}),true);

function ReplacingTitle(){
  const [title,setTitle]=useState(''),[generation,setGeneration]=useState(0);
  return <section aria-label="重渲染区域"><div key={generation} id="replacing-title" contentEditable suppressContentEditableWarning role="textbox" aria-label="重渲染标题" data-placeholder="请输入标题" onInput={e=>{setTitle(e.currentTarget.textContent);setGeneration(g=>g+1);}}>{title}</div><output id="title-value">{title}</output></section>;
}

function SameOriginFrame(){
  return <iframe id="ueditor_0" title="同源空白编辑器" ref={el=>{if(el&&!el.dataset.initialized){el.dataset.initialized='1';const doc=el.contentDocument;doc.body.innerHTML='<div contenteditable="true" role="textbox" aria-label="框架正文" data-placeholder="请输入正文"></div><p id="saved">待保存</p>';doc.querySelector('[contenteditable]').addEventListener('input',()=>{doc.querySelector('#saved').textContent='已保存：'+doc.querySelector('[contenteditable]').textContent;});}}}/>;
}

function App(){
  const [editorState,setEditorState]=useState(()=>EditorState.createWithContent(localStorage.getItem(storageKey)?convertFromRaw(JSON.parse(localStorage.getItem(storageKey))):ContentState.createFromText(initial)));
  const [saved,setSaved]=useState(false),[files,setFiles]=useState([]);
  const text=editorState.getCurrentContent().getPlainText('\n');
  useEffect(()=>{setSaved(false);const timer=setTimeout(()=>{localStorage.setItem(storageKey,JSON.stringify(convertToRaw(editorState.getCurrentContent())));setSaved(true);},120);return()=>clearTimeout(timer);},[text]);
  window.editorApi={text:()=>text,savedText:()=>{const raw=localStorage.getItem(storageKey);return raw?convertFromRaw(JSON.parse(raw)).getPlainText('\n'):null;},replace:value=>setEditorState(EditorState.createWithContent(ContentState.createFromText(value)))};
  return <main>
    <h1>Draft.js 原生输入回归</h1>
    <p>受控 EditorState，自动保存后刷新验证</p>
    <section aria-label="文章正文"><Editor ariaLabel="文章正文" editorState={editorState} onChange={setEditorState}/></section>
    <p role="status">字数：<span id="count">{text.replace(/\n/g,'').length}</span> · <span id="saved">{saved?'已自动保存':'保存中'}</span></p>
    <label>普通文本<input id="plain"/></label>
    <label>只读文本<input id="readonly" readOnly value="锁定"/></label>
    <label>隐藏文档<input id="hidden-file" type="file" accept=".txt" multiple style={{display:'none'}} onChange={async e=>{const selected=[...e.target.files];setFiles(await Promise.all(selected.map(async f=>({name:f.name,text:await f.text()}))));}}/></label>
    <output id="upload-result">{JSON.stringify(files)}</output>
    <button id="hidden-button" hidden>隐藏测试按钮</button>
    <div id="plain-publish" onClick={()=>document.querySelector('#plain-publish').dataset.clicked='yes'}><span>发布图文</span></div>
    <ReplacingTitle/>
    {!embedded&&<><SameOriginFrame/><iframe title="另一个同源空白框架"/><iframe title="同源 srcdoc 编辑器" srcDoc={'<!doctype html><meta charset="utf-8"><div contenteditable="true" role="textbox" aria-label="srcdoc正文"></div>'}/></>}
    <div id="shadow" ref={el=>{if(el&&!el.shadowRoot){const root=el.attachShadow({mode:'open'});root.innerHTML='<label>影子原生输入<input></label>';}}}/>
    {!embedded&&<iframe title="跨域编辑器" src={'http://localhost:'+location.port+'/rich-editor?embedded=1'}/>}
  </main>;
}
ReactDOM.render(<App/>,document.getElementById('app'));
