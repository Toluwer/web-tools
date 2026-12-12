  function aiSettingsBuild() {
    var panel=el('section','wt-set assistant-settings');
    panel.setAttribute('aria-label','Assistant settings');
    var header=el('header','assistant-settings-header');
    header.append(el('h2','wt-sh','Settings'));
    var close=UI.createIconButton({label:'Close settings',icon:'x',variant:'ghost',onClick:()=>{panel.hidden=true;}}).element;
    header.append(close);panel.append(header);
    var body=el('div','assistant-settings-body');panel.append(body);
    function group(title){var g=el('section','assistant-settings-group');g.append(el('h3','wt-sh2',title));body.append(g);return g;}
    function row(parent,label,control,hint){
      var r=el('div','wt-srow'),caption=el('div','assistant-setting-label');caption.append(el('span','wt-slab',label));if(hint)caption.append(el('small','wt-shint',hint));
      r.append(caption,control.element);parent.append(r);return control;
    }
    function field(parent,label,type,value,change,placeholder){
      var wrap=el('label','assistant-setting-field');wrap.append(el('span','wt-slab',label));
      var control=UI.createInput({label,type,value:String(value??''),placeholder:placeholder||'',onChange:change});control.element.className='wt-sin';wrap.append(control.element);parent.append(wrap);return control;
    }
    function toggle(parent,label,checked,change){
      return row(parent,label,UI.createToggle({label,checked,onChange:change}));
    }
    var general=group('General');
    toggle(general,'Enable assistant',!!aiCfg.on,v=>{aiCfg.on=v?1:0;aiCfgSave();aiApplyCfg();});
    toggle(general,'Answer mentions in Chat',!!aiCfg.at,v=>{aiCfg.at=v?1:0;aiCfgSave();});
    var providers=group('Provider');
    var current=aiCfg.url?'own':aiCfg.prov==='free'?'free':'gemini';
    var secG,secF,secO,url;
    var select=UI.createSelect([{value:'gemini',label:'Gemini'},{value:'free',label:'Free AI'},{value:'own',label:'Custom endpoint'}],{label:'AI provider',value:current,onChange:v=>{
      current=v;aiCfg.prov=v;
      if(v!=='own'){aiCfg.url='';url?.setProps({value:''});}
      aiCfgSave();aiApplyCfg();sync();
    }});
    select.element.className='wt-sel';row(providers,'Provider',select);
    secG=el('div','assistant-provider-fields');secF=el('div','assistant-provider-fields');secO=el('div','assistant-provider-fields');
    providers.append(secG,secF,secO);
    var model=field(secG,'Model','text',aiCfg.gm,v=>{aiCfg.gm=v.trim().slice(0,60);aiCfgSave();aiApplyCfg();},AI_MODEL);
    var dl=el('datalist');dl.id='wtAiModels';['gemini-3.5-flash-lite','gemini-3.8-flash','gemini-3.6-flash'].forEach(v=>{var opt=el('option');opt.value=v;dl.append(opt);});secG.append(dl);model.element.setAttribute('list',dl.id);
    field(secG,'API key','password',aiCfg.gkey,v=>{aiCfg.gkey=v.trim();aiCfgSave();},'Optional');
    var free=UI.createSelect([{value:'openai-fast',label:'Fast'},{value:'openai',label:'Smarter'}],{label:'Model',value:aiCfg.model==='openai'?'openai':'openai-fast',onChange:v=>{aiCfg.model=v;aiCfgSave();}});
    free.element.className='wt-sel';row(secF,'Model',free);
    url=field(secO,'Endpoint URL','text',aiCfg.url,v=>{aiCfg.url=v.trim();aiCfgSave();aiApplyCfg();},'https://…/v1/chat/completions');
    field(secO,'API key','password',aiCfg.key,v=>{aiCfg.key=v.trim();aiCfgSave();},'Optional');
    field(secO,'Model','text',aiCfg.m,v=>{aiCfg.m=v.trim();aiCfgSave();},'Model name');
    function sync(){secG.hidden=current!=='gemini';secF.hidden=current!=='free';secO.hidden=current!=='own';}
    sync();
    var footer=el('footer','assistant-settings-footer');
    var done=UI.createButton({label:'Done',variant:'primary',onClick:()=>{panel.hidden=true;}}).element;done.className='wt-sdone';
    footer.append(done);panel.append(footer);
    return panel;
  }
