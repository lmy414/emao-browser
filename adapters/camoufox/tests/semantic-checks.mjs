import assert from 'node:assert/strict';

export async function semanticChecks({call,evaluate,identity,otherIdentity,otherPageId,url,check}){
  const page=(await call(identity,{action:'new_page',url:new URL('/semantic',url).href})).pageId;
  const act=args=>call(identity,{pageId:page,...args});
  try{
    const s=await act({action:'snapshot'}),get=n=>s.controls.find(c=>c.name===n);
    check('semantic_names_labels_description',get('订单名称')?.description==='填写便于识别的名称'&&get('备注信息')?.role==='textbox');
    check('semantic_password_redacted',get('密码')?.sensitive&&!JSON.stringify(s).includes('SECRET_MUST_NOT_LEAK'));
    check('semantic_states_and_options',get('通知')?.states.checked===true&&get('锁定输入')?.states.disabled&&get('更多选项')?.states.expanded==='false'&&get('配送方式')?.options.some(o=>o.value==='retired'&&o.disabled));
    check('semantic_context_and_structure',get('订单名称')?.context.some(c=>c.name==='编辑订单')&&s.structure.some(c=>c.role==='heading'&&c.name==='订单管理'));
    check('semantic_hidden_and_unnamed',!get('隐藏按钮')&&s.controls.some(c=>c.nameMissing&&c.role==='button'));
    check('semantic_open_shadow_dom',get('影子备注')?.role==='textbox'&&!!get('影子保存'));
    const s2=await act({action:'snapshot'});check('semantic_refs_stable_across_observations',s2.controls.find(c=>c.name==='订单名称')?.ref===get('订单名称').ref);
    await assert.rejects(act({action:'click',role:'button',name:'处理'}),/AMBIGUOUS_TARGET/);check('semantic_ambiguous_role_rejected',true);
    const found=await act({action:'find',query:'B-200'}),button=found.controls.find(c=>c.name==='处理');assert.ok(button);
    const click=await act({action:'click',ref:button.ref,revision:found.revision});
    check('semantic_action_feedback_is_observed_not_assumed',click.outcome==='dispatched'&&click.businessOutcome==='unverified'&&click.observation.alerts.some(a=>a.text==='已处理 B-200'));
    const filled=await act({action:'fill',ref:get('订单名称').ref,text:'新订单'});check('semantic_fill_verifies_local_state',filled.outcome==='state_verified'&&filled.after.value==='新订单');
    const password=await act({action:'fill',ref:get('密码').ref,text:'SECOND_SECRET'});check('semantic_password_feedback_redacted',password.stateChangeVerified&&!JSON.stringify(password).includes('SECOND_SECRET'));
    await assert.rejects(act({action:'fill',ref:get('锁定输入').ref,text:'不可写'}),/TARGET_DISABLED/);check('semantic_disabled_fieldset_rejected',true);
    await assert.rejects(act({action:'select',ref:get('配送方式').ref,text:'retired'}),/OPTION_DISABLED/);check('semantic_disabled_option_rejected',true);
    await act({action:'fill',ref:get('影子备注').ref,text:'影子内输入'});check('semantic_shadow_ref_action',await evaluate(identity,page,"document.querySelector('#shadow').shadowRoot.querySelector('input').value")==='影子内输入');
    const target=get('稍后替换');await evaluate(identity,page,"()=>{const b=document.querySelector('#replace');b.replaceWith(b.cloneNode(true));return true}");
    await assert.rejects(act({action:'click',ref:target.ref}),/STALE_REF/);check('semantic_replaced_dom_ref_rejected',true);
    await evaluate(identity,page,"()=>{document.querySelector('#recycle').textContent='新用途';return true}");await assert.rejects(act({action:'click',ref:get('旧用途').ref}),/STALE_REF/);check('semantic_recycled_dom_meaning_rejected',true);
    const paged=await act({action:'snapshot',limit:3,maxText:0});check('semantic_explicit_pagination',paged.controls.length===3&&paged.pagination.nextOffset===3&&paged.truncated.controls&&paged.text==='');
    const late=await act({action:'find',query:'深处按钮 349'});check('semantic_find_beyond_default_cutoff',late.controls.length===1&&late.controls[0].name==='深处按钮 349');
    const frames=(await act({action:'snapshot'})).frames,frame=frames.find(f=>f.url.includes('/semantic-frame'));assert.ok(frame);
    const nested=await act({action:'snapshot',frameId:frame.frameId}),field=nested.controls.find(c=>c.name==='框架备注');assert.ok(field);
    await act({action:'fill',frameId:frame.frameId,ref:field.ref,text:'FRAME_ONLY'});
    check('semantic_cross_origin_frame_ref',nested.frameId===frame.frameId&&nested.identity===identity);
    await assert.rejects(act({action:'fill',ref:field.ref,text:'WRONG_FRAME'}),/STALE_REF/);check('semantic_frame_refs_do_not_cross',true);
    await assert.rejects(call(otherIdentity,{action:'click',pageId:otherPageId,ref:button.ref}),/STALE_REF/);check('semantic_identity_documents_do_not_share_refs',true);
  }finally{await act({action:'close_page'});}
}
