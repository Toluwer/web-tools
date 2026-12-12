(function(){
  'use strict';
  const ui=window.UI;
  if(!ui)throw Error('Oranges library is unavailable');
  const handles=[];
  const icons={mvBack:'arrow-left',mvFull:'maximize',mvPrev:'chevron-left',mvNext:'chevron-right',beamSearchBtn:'search',beamDrawerBtn:'menu',beamSearchX:'x',beamReplyX:'x',beamEditX:'x',beamWhX:'x',beamEmojiBtn:'smile',chatAttachBtn:'paperclip',beamSend:'send',brookRefresh:'refresh-cw',brookHome:'arrow-left',beamHome:'arrow-left',beamDrawerX:'x'};
  const primary=/^(testBtn|beamEnterBtn|beamSend|beamRetry|beamPwSave|beamAdmGo|beamAdmPost)$/;
  const fields=['assistantPrompt','testInput','listSearch','mvSearch','bkSearch','beamNameIn','beamPwIn','beamTokIn','beamSearchIn','beamMsg','beamPwOld','beamPwNew','beamAdmIn','beamAdmNote'];
  const buttons=['mvRetry','mvPrev','mvNext','mvFull','mvBack','testBtn','testerClear','testHome','brookRefresh','brookHome','beamEnterBtn','beamLogoutBtn','beamModeBtn','beamGuestBtn','beamAcctBtn','beamRelay2','beamHang','beamHome','beamSearchBtn','beamDrawerBtn','beamSearchX','beamReplyX','beamEditX','beamWhX','beamEmojiBtn','chatAttachBtn','beamSend','beamRetry','beamRelayBtn','beamPwSave','beamPwX','beamAdmGo','beamAdmX','beamAdmRoster','beamAdmClear','beamAdmPics','beamAdmTrim','beamAdmPost','beamAdmQuit','beamDrawerX','beamDpic','beamDpw','beamDout','beamExportBtn','beamDhang','beamDadm'];
  function replace(old,handle){
    const el=handle.element;
    for(const a of old.attributes)if(!['data-ui-button','data-ui-icon-button','data-ui-field','data-size','data-variant'].includes(a.name))el.setAttribute(a.name,a.value);
    if(old instanceof HTMLInputElement||old instanceof HTMLTextAreaElement){el.value=old.value;el.defaultValue=old.defaultValue;}
    handles.push(handle);old.replaceWith(el);return el;
  }
  function label(el){return el.getAttribute('aria-label')||el.title||el.labels?.[0]?.textContent.trim()||el.placeholder||el.textContent.trim()||el.id||'Control';}
  function field(old){
    if(!old||old.hasAttribute('data-ui-field'))return;
    const props={label:label(old),placeholder:old.placeholder||'',value:old.value,disabled:old.disabled,readOnly:old.readOnly,required:old.required,name:old.name||''};
    if(old instanceof HTMLTextAreaElement)replace(old,ui.createTextarea({...props,rows:old.rows,resize:'none'}));
    else if(old instanceof HTMLInputElement&&['text','search','email','password','tel','url','number'].includes(old.type))replace(old,ui.createInput({...props,type:old.type}));
  }
  function button(old){
    if(!old||old.hasAttribute('data-ui-button'))return;
    const icon=icons[old.id],variant=primary.test(old.id)?'primary':old.id==='beamAdmClear'?'danger':'ghost';
    const props={label:label(old),variant,disabled:old.disabled,type:old.type||'button'};
    if(icon){replace(old,ui.createIconButton({...props,icon}));}
    else if(!old.querySelector('svg,img,input')&&old.textContent.trim()){replace(old,ui.createButton(props));}
  }
  function surface(old){
    if(!old)return;
    const handle=ui.createSurface({variant:'standard',density:'flush'});
    const el=handle.element;
    for(const attr of old.attributes)el.setAttribute(attr.name,attr.value);
    while(old.firstChild)el.append(old.firstChild);
    el.style.removeProperty('padding');el.style.removeProperty('border-radius');
    if(old.tagName==='SECTION')el.setAttribute('role','region');
    handles.push(handle);old.replaceWith(el);
  }
  document.querySelectorAll('.tester-input-panel,.chat-login').forEach(surface);
  fields.forEach(id=>field(document.getElementById(id)));
  buttons.forEach(id=>button(document.getElementById(id)));
  document.querySelectorAll('#brookTabs button,.mv-tabs button').forEach(button);
  window.WTOrangesControls={handles,field,button};
})();