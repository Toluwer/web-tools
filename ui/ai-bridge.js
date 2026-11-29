  AI_TOOLS.create_document.run = function(args){
    return WTOffice.createDocument(args);
  };
  AI_TOOLS.create_presentation.run = function(args){
    return WTOffice.createPresentation(args);
  };
  AI_TOOLS.list_documents = {run:function(){return {files:WTOffice.list()};}};
  AI_TOOLS.read_document = {run:function(args){return WTOffice.read(args.id);}};
  AI_TOOLS.edit_document = {run:function(args){return WTOffice.edit({...args,operations:(args.operations||[]).map(op=>({...op,path:Array.isArray(op.path)?op.path:String(op.path).split('.'),value:op.value_json!==undefined?JSON.parse(op.value_json):op.value}))});}};
  AI_TOOLS.restore_document_version = {run:function(args){return WTOffice.restoreVersion(args.id,args.revision);}};
  AI_TOOLS.document_versions = {run:function(args){var r=WTOffice.get(args.id);return r?{current:r.revision,versions:(r.history||[]).map(v=>({revision:v.revision,updated:v.updated,name:v.name}))}:{error:'File not found'};}};
  AI_TOOLS.weather.run = WTWeather.fetch;
  AI_TOOLS.search_images = {run:WTMedia.search};
  Object.keys(AI_TOOLS).filter(name=>name.startsWith('research_')).forEach(name=>delete AI_TOOLS[name]);
  for(var i=AI_FN_TOOLS.length-1;i>=0;i--){if(AI_FN_TOOLS[i].function.name.startsWith('research_'))AI_FN_TOOLS.splice(i,1);}
  var originalAiSystem = aiSysFor;
  aiSysFor = function(){return originalAiSystem()+WTOffice.prompt+WTOffice.context();};
  Object.entries(WTAuthoring.definitions).forEach(function(entry){var name=entry[0],definition=entry[1],tool=AI_FN_TOOLS.find(t=>t.function.name===name);if(tool){tool.function.description=definition.description;tool.function.parameters=definition.parameters;}else AI_FN_TOOLS.push({type:'function',function:{name:name,...definition}});});
  ['list_documents','read_document','document_versions'].forEach(function(name){if(!AI_FN_TOOLS.some(t=>t.function.name===name))AI_FN_TOOLS.push({type:'function',function:{name:name,description:name==='list_documents'?'List local generated and imported files with ids and revisions.':name==='read_document'?'Read a generated source model or imported file text.':'List retained revisions of a file.',parameters:{type:'object',properties:name==='list_documents'?{}:{id:{type:'string'}},...(name==='list_documents'?{}:{required:['id']})}}});});
  window.WTContextRefresh = function(){
    var panel=document.getElementById('aiWorkspace');if(!panel)return;panel.querySelector('.ai-context')?.remove();var labels=[WTOffice.label()].filter(Boolean);if(!labels.length)return;var bar=el('div','ai-context');bar.appendChild(el('span',null,'Attached: '+labels.join(' · ')));bar.setAttribute('aria-label','Attached workspace context');var clear=el('button',null,'Detach');clear.type='button';clear.onclick=function(){WTOffice.detach();WTContextRefresh();};bar.appendChild(clear);panel.insertBefore(bar,panel.querySelector('.wt-log'));
  };
  aiBuild();
