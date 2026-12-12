  var aiSendControl;
  function aiBuild() {
    aiFab=el('span'); aiFab.hidden=true;
    aiBack=el('span'); aiBack.hidden=true;
    aiPanel=el('section','ai-workspace');aiPanel.id='aiWorkspace';aiPanel.hidden=true;
    aiPanel.setAttribute('role','region');aiPanel.setAttribute('aria-label','Webtool AI assistant');
    function button(label,cls,action,icon,variant='ghost'){
      var control=UI.createButton({label,variant,...(icon?{icon}:{}),onClick:action});
      control.element.className=cls;return control.element;
    }
    var head=el('header','wt-head'),hl=el('div','wt-hleft'),ht=el('div','wt-ht');
    ht.append(el('span','wt-hname','AI assistant'));
    aiStatEl=el('span','wt-hstat','');ht.append(aiStatEl);hl.append(ht);
    var back=UI.createIconButton({label:'All tools',icon:'house',variant:'ghost',onClick:aiClose}).element;back.className='wt-x';
    head.append(hl,back);aiPanel.append(head);
    aiLogEl=el('div','wt-log');aiLogEl.setAttribute('role','log');aiPanel.append(aiLogEl);
    aiWorkEl=el('div','wt-work');aiWorkEl.hidden=true;
    aiWorkEl.append(UI.createSpinner({label:'',size:'small'}).element);
    aiWorkTx=el('span','wt-wtx','Working');aiWorkEl.append(aiWorkTx);aiPanel.append(aiWorkEl);
    var inrow=el('div','wt-inrow');
    aiIn=UI.createTextarea({label:'Message',placeholder:'Ask anything',rows:2,resize:'none'}).element;aiIn.className='wt-in';
    aiIn.addEventListener('keydown',function(e){if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();aiPanelSend();}});
    aiIn.addEventListener('input',aiAutoSize);
    aiSendControl=UI.createIconButton({label:'Send message',icon:'arrow-up',variant:'primary',onClick:()=>aiPanelSend()});
    aiSendB=aiSendControl.element;aiSendB.className='t-btn wt-send';
    inrow.append(aiIn,aiSendB);aiPanel.append(inrow);cmAttach(aiIn);
    var foot=el('div','wt-foot');
    foot.append(button('New chat','wt-fbtn',function(){aiHist=[];aiHistSave();aiLogEl.textContent='';aiGreeted=true;aiBubble('a','New chat. What do you need?',0);},'plus'));
    foot.append(button('Settings','wt-fbtn',function(){aiSetEl.hidden=!aiSetEl.hidden;},'settings'));
    aiProvEl=el('span','wt-prov','');foot.append(aiProvEl);aiPanel.append(foot);
    aiSetEl=aiSettingsBuild();aiSetEl.hidden=true;aiPanel.append(aiSetEl);
    document.getElementById('workspace').append(aiPanel);
    aiRenderHist();aiApplyCfg();
    document.addEventListener('keydown',function(e){
      if(e.key!=='Escape'||!aiPanel||aiPanel.hidden)return;
      if(aiSetEl&&!aiSetEl.hidden){aiSetEl.hidden=true;return;}
      if(document.querySelector('.bm-fv:not([hidden]),.bm-lb:not([hidden]),.bm-drawer:not([hidden]),.bm-mepop:not([hidden]),.bm-menu:not([hidden])'))return;
      aiClose();
    });
  }
