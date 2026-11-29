  var harnessSettings = {maxSteps:80,maxTokens:160000,maxMinutes:20,stream:true};
  try {Object.assign(harnessSettings,JSON.parse(localStorage.getItem('webtool-harness-settings')||'{}'));} catch {}
  function activeWorkspaceId(){try{return localStorage.getItem('webtool-active-workspace')||null;}catch{return null;}}
  function setActiveWorkspace(id){try{localStorage.setItem('webtool-active-workspace',id);}catch{}}
  var workspaceReady=null;
  async function ensureWorkspace(){var id=activeWorkspaceId();if(id){try{await WTWorkspace.get(id);return id;}catch{}}if(!workspaceReady)workspaceReady=(async()=>{var p=await WTWorkspace.create({title:'My project'});setActiveWorkspace(p.id);return p.id;})().finally(()=>{workspaceReady=null;});return workspaceReady;}
  Object.entries(WTHarnessTools.definitions).forEach(function([name,definition]){if(definition.run)AI_TOOLS[name]={run:definition.run};if(!AI_FN_TOOLS.some(t=>t.function.name===name))AI_FN_TOOLS.push({type:'function',function:{name,description:definition.description,parameters:definition.parameters}});});
  var beforeHarnessSystem=aiSysFor;
  aiSysFor=function(){return beforeHarnessSystem().replace(/CODE RULE:[\s\S]*?For presentations and documents,/, 'For coding projects use workspace files and verification tools. For presentations and documents,')+WTHarnessTools.prompt+'\nLOCAL RUNTIME: '+JSON.stringify(WTLocalRuntime.status())+'. When connected, run_command provides actual shell execution and may verify other languages. Otherwise use browser JavaScript execution only.\n';};
  var beforeHarnessProvider=aiOne;
  function harnessPlainMessages(messages){var rows=aiNativeToPlain(messages);if(rows[0]?.role==='system')rows[0]={...rows[0],content:String(rows[0].content)+'\n'+AI_SYS_JSON};return rows;}
  aiOne=async function(messages,note,signal){
    if(AI_FN)return beforeHarnessProvider(messages,note,signal);
    var p=aiProv();
    return WTProvider.request({url:p==='own'?aiCfg.url:p==='free'?AI_FREE_URL:AI_URL,key:p==='own'?aiCfg.key:p==='gemini'?(aiCfg.gkey||AI_KEY):'',model:p==='own'?(aiCfg.m||AI_MODEL):p==='free'?(aiCfg.model||AI_FREE_MODEL):(aiCfg.gm||AI_MODEL),messages,tools:WTAgent.tools(AI_FN_TOOLS),jsonProtocol:p==='free',plain:harnessPlainMessages,note,signal,stream:harnessSettings.stream,effort:WTAgent.effort()});
  };
  // Keep the timeout and cancellation alive until the actual tool settles.
  aiToolRun=async function(name,args,context){
    context=context||{};var t=AI_TOOLS[name];if(!t)throw Error('Unknown tool: '+name);
    var definition=WTHarnessTools.definitions[name];
    if(definition?.run){var id=context.workspaceId||activeWorkspaceId();if(!/^(workspace_list|workspace_create|workspace_select|finish_task)$/.test(name)&&!id)id=await ensureWorkspace();return definition.run(Object.hasOwn(WTLocalRuntime.definitions,name)?args:{...args,id},{...context,workspaceId:id});}
    return t.run(args||{});
  };
  aiAgent=async function(prompt,prior,note,{resumeId,panel}={}){
    var attachments=panel&&!resumeId?attachmentQueue.splice(0):[],rows=[],streamBubble=null;
    var id=resumeId?null:await ensureWorkspace();
    if(attachments.length)prior=[...(prior||[]),{role:'user',content:[{type:'text',text:attachments.map(a=>'ATTACHED FILE '+a.name+' (local id '+a.id+'):\n'+(a.text||'Image attached below.')).join('\n\n')},...attachments.filter(a=>a.image).map(a=>({type:'image_url',image_url:{url:a.image}}))]}];
    return WTAgent.run(prompt,prior,function(kind,data){
      if(!panel){note?.(kind,data);return;}
      if(kind==='tool'){
        streamBubble?.remove();streamBubble=null;
        var row=el('details','wt-activity'),summary=el('summary'),body=el('div','wt-activity-body'),time=el('span','wt-activity-time','Working…');
        summary.innerHTML=WTIcon(/workspace/.test(data.name)?'documents':'ai');summary.append(el('span',null,aiToolLabel(data.name).replace(/_/g,' ')),time);
        var details=el('details');details.append(el('summary',null,'Inspect request'),el('pre',null,JSON.stringify(data.args,null,2)));body.append(details);row.append(summary,body);aiLogEl.append(row);rows.push({id:data.id,row,body,time,start:Date.now()});aiScroll();
      }else if(kind==='result'){
        var step=rows.find(r=>r.id===data.id&&!r.done);if(step){step.done=true;var failed=data.res?.error||data.res?.ok===false;step.time.textContent=(failed?'Failed · ':'Done · ')+((Date.now()-step.start)/1000).toFixed(1)+'s';var details=el('details');details.append(el('summary',null,'Inspect result'),el('pre',null,JSON.stringify(Object.fromEntries(Object.entries(data.res||{}).filter(([k])=>!k.startsWith('_'))),null,2)));step.body.append(details);if(failed){step.row.open=true;step.body.prepend(el('p','wt-activity-error',data.res.error||'Verification failed. Open the result for test failures.'));}}
      }else if(kind==='reset_delta'){streamBubble?.remove();streamBubble=null;}
      else if(kind==='plan'){window.WTHarnessUI?.plan(data);}
      else if(kind==='delta'){aiWork('Responding…');if(!streamBubble){streamBubble=el('div','wt-msg a harness-stream');streamBubble.setAttribute('aria-label','Response in progress');aiLogEl.append(streamBubble);}streamBubble.textContent+=data;aiScroll();}
      note?.(kind,data);
    },{ask:aiAsk,tool:aiToolRun,system:aiSysFor,definitions:()=>AI_FN_TOOLS,workspaceId:id,conversationId:panel?WTConversation.active():null,onWorkspace:panel?setActiveWorkspace:null,budget:harnessSettings,approve:(call,signal)=>WTHarnessUI.approve(call,signal)},resumeId);
  };
  var harnessArtifact=aiArtifact;
  aiArtifact=function(name,res){if(res?._workspace)return WTHarnessUI.card(res._workspace);return harnessArtifact(name,res);};
  var beforeHarnessLabel=aiToolLabel;
  aiToolLabel=function(name){return ({workspace_files:'Listing project files',workspace_read:'Reading source',workspace_write:'Saving source',workspace_patch:'Applying changes',workspace_delete:'Removing a file',workspace_search:'Searching source',workspace_diff:'Reviewing changes',workspace_restore:'Restoring a revision',execute_javascript:'Running JavaScript',run_tests:'Running tests',update_plan:'Updating the plan',export_workspace:'Preparing project download',workspace_create:'Creating a project',workspace_list:'Finding projects',workspace_select:'Switching projects',finish_task:'Recording the result'})[name]||beforeHarnessLabel(name);};
  async function loadAiConversation(id){
    conversationClearEpoch++;
    var rows=await WTConversation.load(id);
    WTConversation.activate(id);
    aiHist=rows;
    aiRenderHist();
    aiIn.focus();
  }
  var beforeHarnessOpen=aiOpen;
  aiOpen=function(){beforeHarnessOpen();if(!aiHist.length&&!aiRunning)aiLogEl.replaceChildren();};
  addEventListener('wt:run-idle',()=>aiLogEl?.querySelectorAll('.harness-stream').forEach(n=>n.remove()));
  // Preserve each conversation; starting a new one no longer clears the old one.
  setTimeout(function(){
    if(!aiPanel)return;
    var oldNew=Array.from(aiPanel.querySelectorAll('.wt-fbtn')).find(b=>b.textContent==='New chat');
    if(oldNew){var fresh=oldNew.cloneNode(true);oldNew.replaceWith(fresh);fresh.onclick=()=>WTHarnessUI.newChat();}
    aiPanel.querySelector('.wt-hname').textContent='Webtool';
    aiStatEl.textContent='';
    WTHarnessUI.mount({panel:aiPanel,workspace:ensureWorkspace,settings:harnessSettings,onSettings:()=>{try{localStorage.setItem('webtool-harness-settings',JSON.stringify(harnessSettings));}catch{}},switchChat:async function(id){if(aiRunning||WTAgent.active()||openingSavedRun)throw Error('Stop the current run before switching conversations.');await loadAiConversation(id);},newChat:async function(){if(aiRunning||WTAgent.active()||openingSavedRun)throw Error('Stop the current run before starting a new conversation.');conversationClearEpoch++;await WTConversation.create();aiHist=[];aiLogEl.replaceChildren();aiIn.focus();},getHistory:()=>aiHist,render:aiRenderHist});
    var empty=el('div','ai-empty');empty.append(el('h2',null,'What are we working on?'));aiLogEl.before(empty);var updateEmpty=()=>{empty.hidden=aiRunning||aiHist.length>0;};new MutationObserver(updateEmpty).observe(aiLogEl,{childList:true});updateEmpty();
  },0);
