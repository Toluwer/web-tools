  var labelBeforeBuilds=aiToolLabel,buildLabels={create_build:'Planning the project',write_build_file:'Writing source',read_build_file:'Reading source',office_api:'Checking the Office API',add_build_asset:'Loading artwork',run_build:'Building the file',inspect_build:'Reviewing pages',finalize_build:'Finishing the file',list_builds:'Finding saved projects'};aiToolLabel=function(name){return buildLabels[name]||labelBeforeBuilds(name);};
  Object.entries(WTBuild.definitions).forEach(function([name,definition]){AI_TOOLS[name]={run:definition.run};AI_FN_TOOLS.push({type:'function',function:{name,description:definition.description,parameters:definition.parameters}});});
  var generationSystem=aiSysFor;
  aiSysFor=function(){return generationSystem().replace(/Use at most \d+ tool calls per question[^\n]*/g,'Continue tool work until the request is complete. Save source and checkpoints for long projects.').replace(/at most \d+ calls per question/g,'as many incremental calls as the task requires')+WTBuild.prompt+'\nAVAILABLE TOOL DEFINITIONS (also apply to JSON protocol): '+JSON.stringify(AI_FN_TOOLS.map(t=>t.function));};
  ['create_document','create_presentation'].forEach(function(name){var previous=AI_TOOLS[name].run;AI_TOOLS[name].run=function(args){if(WTAgent.project())throw Error('This job has a native source project. Use write_build_file, run_build, inspect_build and finalize_build; do not replace it with the quick structured exporter.');return previous(args);};});
  var conversationClearEpoch=0,historyWindow=80;
  try{var scopedHistory=localStorage.getItem('webtool-ai-cache:'+WTConversation.active());if(scopedHistory)aiHist=JSON.parse(scopedHistory);else if(WTConversation.active()!=='main')aiHist=[];}catch{aiHist=[];}
  aiHistSave=function(){var clear=aiHist.length===0;if(clear)conversationClearEpoch++;var rows=structuredClone(aiHist),conversationId=WTConversation.active();WTConversation.save(rows,clear,conversationId).catch(()=>aiBubbleErr('History could not be saved in browser storage. Export or download important work before closing.'));try{localStorage.setItem('webtool-ai-cache:'+conversationId,JSON.stringify(rows.slice(-40)));if(conversationId==='main')localStorage.setItem(LS_AIH,JSON.stringify(rows.slice(-40)));}catch{}};
  aiRenderHist=function(){aiLogEl.textContent='';if(aiHist.length>historyWindow){var older=el('button','office-button','Load earlier messages');older.type='button';older.onclick=function(){historyWindow+=80;aiRenderHist();};aiLogEl.append(older);}aiHist.slice(-historyWindow).forEach(function(m){aiBubble(m.r==='u'?'u':'a',m.x,m.ts);(m.files||[]).forEach(f=>aiLogEl.append(WTOffice.card(f)));});};
  var restoreConversationEpoch=conversationClearEpoch;WTConversation.load().then(function(rows){if(restoreConversationEpoch!==conversationClearEpoch)return;aiHist=WTConversation.merge(rows,aiHist);if(aiLogEl&&!aiRunning)aiRenderHist();}).catch(()=>{});
  var attachmentQueue=[],openingSavedRun=false;
  aiRunPanel=async function(prompt,resumeId){
    aiRunning=true;
    aiFab?.classList.add('busy');
    aiWorkEl.hidden=false;
    aiWork('thinking');
    var cards=[];
    try{
      var prior=resumeId?[]:aiHist.slice(0,-1).slice(-12).filter(m=>m.x).map(m=>({
        role:m.r==='u'?'user':'assistant',
        content:String(m.x)+((m.files||[]).length?'\nLocal file references: '+JSON.stringify(m.files):'')
      }));
      var request=resumeId?'':'CONTEXT: '+aiContextLine()+'.\n'+prompt;
      var out=await aiAgent(request,prior,function(kind,data){
        if(kind==='tool'){clearInterval(aiWaitT);aiWork(aiToolLabel(data.name));}
        else if(kind==='result'){
          if(data.res?._office)cards.push(...(Array.isArray(data.res._office)?data.res._office:[data.res._office]));
          var artifact=aiArtifact(data.name,data.res);
          if(artifact){aiLogEl.append(artifact);aiScroll();}
          aiWork('thinking');
        }else if(kind==='wait'||kind==='cool')aiWaitCount(data);
      },{resumeId,panel:true});
      var at=Date.now();
      aiHist.push({r:'a',x:out.text,ts:at,...(cards.length?{files:cards}:{})});
      aiHistSave();
      aiBubble('a',out.text,at);
    }catch(e){
      aiBubbleErr(e.message);
      if(e.runId){
        var runId=e.runId,resume=el('button','office-button','Resume work');
        resume.type='button';resume.onclick=()=>WTResumeRun(runId);
        aiLogEl.append(resume);
      }
    }finally{
      aiRunning=false;
      aiWorkEl.hidden=true;
      clearInterval(aiWaitT);
      aiFab?.classList.remove('busy');
    }
  };
  aiToolRow=function(){};
  var generationArtifact=aiArtifact;
  aiArtifact=function(name,res){if(Array.isArray(res?._office)){var box=el('div');res._office.forEach(meta=>box.append(WTOffice.card(meta)));return box;}return generationArtifact(name,res);};
  window.WTResumeRun=async function(id){
    if(aiRunning||WTAgent.active()||openingSavedRun)return;
    openingSavedRun=true;
    try{
      var run=await WTAgent.load(id);
      if(!run||run.state==='complete')throw Error('There is no saved work to resume.');
      if(run.conversationId&&run.conversationId!==WTConversation.active())await loadAiConversation(run.conversationId);
      if(run.workspaceId)setActiveWorkspace(run.workspaceId);
      aiOpen();
      await aiRunPanel('',id);
    }catch(e){aiOpen();aiBubbleErr(e.message);}
    finally{openingSavedRun=false;}
  };
  window.WTShareOffice=async function(record){if(!record)throw Error('File not found.');if(state!=='live'&&state!=='relay'){showView('beam');throw Error('Connect to Chat, then choose Send to chat again.');}return sendFile(new File([record.blob],record.name,{type:record.blob.type}));};
  AI_TOOLS.read_document.run=async function(args){var r=WTOffice.get(args.id);if(r?.kind==='image'){var data=await new Promise((resolve,reject)=>{var reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(r.blob);});return {id:r.id,name:r.name,_images:[{url:(await WTMedia.image(data)).data,label:r.name}]};}return WTOffice.read(args.id,args);};
  var readDefinition=AI_FN_TOOLS.find(t=>t.function.name==='read_document');if(readDefinition){readDefinition.function.parameters.properties.offset={type:'number'};readDefinition.function.parameters.properties.length={type:'number'};}
  var previousSendFile=AI_TOOLS.send_file?.run;
  if(previousSendFile)AI_TOOLS.send_file.run=async function(args){var file=WTOffice.list().find(f=>f.id===args.id||f.name.toLowerCase()===String(args.name||'').toLowerCase());if(file){var receipt=await WTShareOffice(WTOffice.get(file.id));return {sent:true,name:file.name,messageId:receipt.i};}return previousSendFile(args);};
  function installComposer(){if(!aiPanel)return;aiSendB.innerHTML=WTIcon('arrowUp');aiSendB.setAttribute('aria-label','Send message');var picker=el('input');picker.type='file';picker.multiple=true;picker.hidden=true;picker.accept='.docx,.pptx,.pdf,.txt,.md,.csv,.json,.html,.css,.js,.py,.png,.jpg,.jpeg,.webp';var upload=el('button','composer-upload');upload.type='button';upload.innerHTML=WTIcon('plus');upload.title='Attach files';upload.setAttribute('aria-label','Attach files');upload.onclick=()=>picker.click();var chips=el('div','wt-upload-list');aiIn.parentNode.prepend(upload,picker);var create=el('button','wt-fbtn','Create a file');create.type='button';create.onclick=()=>WTBuildUI.brief();aiPanel.querySelector('.wt-foot').prepend(create);aiIn.parentNode.before(chips);
    var composerRow=aiIn.parentNode,foot=aiPanel.querySelector('.wt-foot'),composer=el('section','ai-composer'),surface=el('div','ai-composer-surface');
    composer.setAttribute('aria-label','Message composer');
    composerRow.before(composer);
    surface.append(chips,composerRow,foot);
    composer.append(surface);
    aiIn.setAttribute('aria-label','Message');
    aiIn.setAttribute('rows','2');
    aiLogEl.setAttribute('role','log');
    aiLogEl.setAttribute('aria-label','Conversation');
    aiLogEl.setAttribute('aria-live','off');
    aiWorkEl.setAttribute('role','status');
    aiWorkEl.setAttribute('aria-live','polite');
    var title=aiPanel.querySelector('.wt-hname');
    if(title){title.setAttribute('role','heading');title.setAttribute('aria-level','1');}
    var settings=aiPanel.querySelector('.wt-set');
    if(settings){settings.setAttribute('role','region');settings.setAttribute('aria-label','Assistant settings');}
    var resizeInput=function(){aiIn.style.height='auto';aiIn.style.height=Math.min(aiIn.scrollHeight,180)+'px';};
    aiIn.addEventListener('input',resizeInput);
    aiIn.addEventListener('cm:sync',resizeInput);
    resizeInput();
    picker.onchange=async function(){for(const file of picker.files){try{if(file.size>20*1024*1024)throw Error('Choose files smaller than 20 MB.');var r=await WTOffice.import(file,file.name),item={id:r.id,name:file.name};if(file.type.startsWith('image/'))item.image=(await WTMedia.image(await new Promise((resolve,reject)=>{var fr=new FileReader();fr.onload=()=>resolve(fr.result);fr.onerror=reject;fr.readAsDataURL(file);}))).data;else if(/\.(docx|pptx)$/i.test(file.name)){var read=await WTOffice.read(r.id);item.text=read.text||JSON.stringify(read.model);}else if(file.type==='application/pdf')item.text='PDF available for preview in Documents. Text extraction is not currently supported; do not claim to have read its contents.';else {var text=await file.text();item.text=text.slice(0,12000)+(text.length>12000?'\n[Excerpt; use read_document with offset to read the rest. Total characters: '+text.length+']':'');}attachmentQueue.push(item);var chip=el('div','wt-upload-item'),preview=el('button','ai-upload-preview',file.name),remove=el('button','ai-upload-remove','×');preview.type=remove.type='button';preview.title=file.name;preview.onclick=()=>WTOffice.open(r.id);remove.setAttribute('aria-label','Remove '+file.name);remove.onclick=()=>{attachmentQueue=attachmentQueue.filter(a=>a!==item);chip.remove();};chip.append(preview,remove);chips.append(chip);}catch(e){aiBubbleErr(file.name+': '+e.message);}}picker.value='';};var oldPanelSend=aiPanelSend;aiPanelSend=function(){if(aiRunning){WTAgent.cancel();return;}if(openingSavedRun)return;if(attachmentQueue.length&&!aiIn.value.trim())aiIn.value='Review the attached files.';var attached=attachmentQueue.map(a=>({id:a.id,name:a.name,summary:'Attached file'}));if(aiIn.value.trim())chips.replaceChildren();oldPanelSend();resizeInput();if(attached.length){var message=aiHist.findLast(m=>m.r==='u');if(message)message.files=attached;aiHistSave();}};aiSendB.replaceWith(aiSendB.cloneNode(true));aiSendB=aiIn.parentNode.querySelector('.wt-send');aiSendB.addEventListener('click',aiPanelSend);var chatSend=document.getElementById('beamSend');if(chatSend){chatSend.innerHTML=WTIcon('arrowUp');chatSend.setAttribute('aria-label','Send message');}var chatInput=document.getElementById('beamFileInput');if(chatInput){var b=el('button','composer-upload');b.type='button';b.setAttribute('aria-label','Upload file');b.innerHTML=WTIcon('plus');b.onclick=()=>chatInput.click();var form=document.getElementById('beamMsg')?.parentNode;if(form)form.prepend(b);}var observer=new MutationObserver(()=>{aiSendB.innerHTML=aiRunning?'<span aria-hidden="true">■</span>':WTIcon('arrowUp');aiSendB.setAttribute('aria-label',aiRunning?'Stop generation':'Send message');});observer.observe(aiWorkEl,{attributes:true,attributeFilter:['hidden']});WTBuildUI.refresh();}
  setTimeout(installComposer,0);
