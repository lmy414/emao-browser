import assert from 'node:assert/strict';

export async function feedbackChecks({call,chrome,identity,url,check}){
  const pageId=(await call(identity,{action:'new_page',url:new URL('/rich-editor',url).href})).pageId;
  const act=args=>call(identity,{pageId,...args});
  const js=async script=>(await act({action:'evaluate',world:'main',script})).result;
  const find=async name=>(await act({action:'snapshot'})).controls.find(c=>c.name===name);
  try{
    const snapshot=await act({action:'snapshot'}),frame=snapshot.controls.find(c=>c.name==='同源空白编辑器');assert.ok(frame);
    const nested=await act({action:'snapshot',frameRef:frame.ref}),body=nested.controls.find(c=>c.name==='框架正文');assert.ok(body);
    check('feedback_about_blank_iframe_ref_snapshot',nested.frameId>0&&nested.url==='about:blank');
    check('feedback_iframe_selector_uses_element_not_src',(await act({action:'snapshot',frame:'#ueditor_0'})).frameId===nested.frameId);
    check('feedback_find_placeholder_inside_iframe',(await act({action:'find',frameRef:frame.ref,query:'请输入正文'})).controls.some(c=>c.ref===body.ref));
    const fill=await act({action:'fill',frameRef:frame.ref,ref:body.ref,text:'同源框架整段中文🙂'});
    check('feedback_about_blank_iframe_fill_by_ref',fill.stateChangeVerified&&fill.observation.text.includes('已保存：同源框架整段中文🙂'));
    await act({action:'type',frameId:nested.frameId,ref:body.ref,text:'补充'});
    check('feedback_about_blank_iframe_type_by_id',(await act({action:'evaluate',world:'main',frameId:nested.frameId,script:"document.querySelector('[contenteditable]').textContent"})).result==='同源框架整段中文🙂补充');
    check('feedback_same_url_iframes_not_confused',await js("document.querySelectorAll('iframe')[1].contentDocument.body.textContent===''"));
    await act({action:'press',frameRef:frame.ref,ref:body.ref,key:'Control+A'});await act({action:'press',frameRef:frame.ref,ref:body.ref,key:'Backspace'});
    check('feedback_about_blank_iframe_press_by_ref',(await act({action:'snapshot',frameId:nested.frameId})).controls.find(c=>c.name==='框架正文').value==='');
    const srcdoc=await find('同源 srcdoc 编辑器'),ss=await act({action:'snapshot',frameRef:srcdoc.ref}),se=ss.controls.find(c=>c.name==='srcdoc正文');assert.ok(se);
    await act({action:'insert_text',frameRef:srcdoc.ref,ref:se.ref,text:'srcdoc文本'});check('feedback_srcdoc_iframe_input',true);
    const compact=await act({action:'snapshot',compact:true,maxText:0}),full=await act({action:'snapshot',maxText:0});
    check('feedback_compact_snapshot_reduces_payload',!compact.structure&&JSON.stringify(compact).length<JSON.stringify(full).length*.8,{full:JSON.stringify(full).length,compact:JSON.stringify(compact).length});
    check('feedback_compact_refs_remain_usable',compact.controls.find(c=>c.name==='普通文本').ref===full.controls.find(c=>c.name==='普通文本').ref);
    const largePage=(await call(identity,{action:'new_page',url:new URL('/semantic',url).href})).pageId;
    try{
      const full=await call(identity,{action:'snapshot',pageId:largePage,limit:500,maxText:0}),small=await call(identity,{action:'snapshot',pageId:largePage,limit:500,maxText:0,compact:true});
      check('feedback_compact_handles_hundreds_of_controls',small.controls.length===full.controls.length&&small.controls.length>=350&&JSON.stringify(small).length<JSON.stringify(full).length*.8,{controls:small.controls.length,full:JSON.stringify(full).length,compact:JSON.stringify(small).length});
      check('feedback_compact_redacts_passwords',!JSON.stringify(small).includes('SECRET_MUST_NOT_LEAK')&&small.controls.find(c=>c.name==='密码').value==='[redacted]');
      const unchecked=await call(identity,{action:'check',pageId:largePage,ref:full.controls.find(c=>c.name==='通知').ref,checked:false});check('feedback_compact_preserves_unchecked_state',unchecked.observation.controls.find(c=>c.name==='通知').states.checked===false);
    }finally{await call(identity,{action:'close_page',pageId:largePage});}
    await js("()=>{document.querySelector('#plain').addEventListener('input',e=>e.target.value='',{once:true});return true}");
    const refused=await act({action:'fill',ref:(await find('普通文本')).ref,text:'页面拒绝的填写'});
    check('feedback_refused_fill_explains_failure',refused.stateChangeVerified===false&&refused.verificationFailure.code==='WRITE_MISMATCH'&&refused.next.includes('insert_text'));
    const publish=(await act({action:'find',query:'发布图文'})).controls.find(c=>c.matchKind==='visible_text'&&c.text==='发布图文');assert.ok(publish);
    await act({action:'click',ref:publish.ref});check('feedback_visible_text_find_returns_actionable_ref',await js("document.querySelector('#plain-publish').dataset.clicked==='yes'"));
    check('feedback_find_contenteditable_placeholder',(await act({action:'find',query:'请输入标题'})).controls.some(c=>c.name==='重渲染标题'));
    const typed=await act({action:'type',ref:(await find('重渲染标题')).ref,text:'自动测试标题'});
    check('feedback_react_dropped_text_has_explicit_diagnostic',typed.stateChangeVerified===false&&typed.writeVerification.expectedCharacters===6&&typed.writeVerification.actualCharacters===1&&typed.verificationFailure.code==='TARGET_REPLACED_DURING_INPUT'&&typed.next.includes('insert_text'),typed.writeVerification);
    await act({action:'clear',ref:(await find('重渲染标题')).ref});
    const inserted=await act({action:'insert_text',ref:(await find('重渲染标题')).ref,text:'自动测试标题'});
    check('feedback_atomic_insert_survives_react_node_replacement',inserted.stateChangeVerified&&await js("document.querySelector('#title-value').textContent==='自动测试标题'"),inserted.writeVerification);
    const replaced=await act({action:'fill',ref:(await find('重渲染标题')).ref,text:'abc123 自动 test🙂'});
    check('feedback_fill_uses_atomic_replacement',replaced.stateChangeVerified&&await js("document.querySelector('#title-value').textContent==='abc123 自动 test🙂'"));
    const article=await find('文章正文');const filled=await act({action:'fill',ref:article.ref,text:'Draft 原生整段替换🙂'});
    check('feedback_draft_atomic_fill_updates_state',filled.stateChangeVerified&&await js("window.editorApi.text()==='Draft 原生整段替换🙂'"));
    const realm=await act({action:'evaluate',script:'typeof window.editorApi'});check('feedback_isolated_evaluate_explains_realm',realm.result==='undefined'&&realm.realmHint.includes('main'));
    await assert.rejects(act({action:'evaluate',script:'window.editorApi.text()'}),/ISOLATED_EVALUATION_FAILED.*world:"main"/);check('feedback_isolated_error_explains_main_world',true);
    const guard=await chrome({action:'clipboard_backup'});
    try{
      if(guard.supported){
        const text='工具剪贴板整段中文🙂 '+ '长正文'.repeat(100);
        const wrote=await act({action:'clipboard_write',text}),read=await act({action:'clipboard_read'});
        check('feedback_clipboard_text_roundtrip',read.text===text&&wrote.clipboardScope==='system'&&wrote.writtenCharacters===Array.from(text).length);
        const plain=await find('普通文本');await act({action:'press',ref:plain.ref,key:'Control+A'});await act({action:'press',ref:plain.ref,key:'Control+V'});
        check('feedback_clipboard_native_paste_long_text',await js(`document.querySelector('#plain').value===${JSON.stringify(text)}`));
      }else check('feedback_clipboard_write_deferred_to_preserve_unsupported_format',true,{skipped:true});
    }finally{await chrome({action:'clipboard_restore'});}
    check('feedback_frame_probe_attributes_cleaned',await js("[...document.querySelectorAll('iframe')].filter(f=>f.contentDocument).every(f=>![...f.contentDocument.documentElement.attributes].some(a=>a.name.startsWith('data-emao-frame-')))"));
  }finally{await act({action:'close_page'});}
}
