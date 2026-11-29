import {answer,run} from './engine';
import {geminiEndpoint,isConfigured,readConnection,saveConnection} from './provider';
import {editProject,filePath,getChat,getProject,listChats,newChat,newProject,saveChat,type Chat,type Edit,type Project} from './store';

declare global {
  interface Window { showView(name:string):void; WebtoolAssistant:{open():void; compose(text:string):void; mount():void} }
}
declare const JSZip: new()=>{file(path:string,text:string):void;generateAsync(options:{type:'blob'}):Promise<Blob>};

const el=<K extends keyof HTMLElementTagNameMap>(tag:K,cls='',text='')=>{
  const node=document.createElement(tag);node.className=cls;node.textContent=text;return node;
};
function button(label:string,action:()=>unknown,cls='assistant-button'){
  const node=el('button',cls,label);node.type='button';
  node.onclick=()=>Promise.resolve().then(action).catch(showError);
  return node;
}
const errorMessage=(e:unknown)=>e instanceof Error?e.message:String(e);
let root:HTMLElement,transcript:HTMLElement,composer:HTMLTextAreaElement,notice:HTMLElement,taskButton:HTMLButtonElement,projectButton:HTMLButtonElement,send:HTMLButtonElement;
let chat:Chat=newChat(),coding=false,active:AbortController|undefined,opening=false,loading=true;
const selectedKey='webtool-assistant-selected';
let ready:Promise<void>;
function showError(e:unknown){notice.textContent=errorMessage(e);notice.hidden=false;}
function status(text=''){notice.textContent=text;notice.hidden=!text;}
function scroll(){transcript.scrollTop=transcript.scrollHeight;}
function resize(){composer.style.height='auto';composer.style.height=Math.min(160,composer.scrollHeight)+'px';}
function download(blob:Blob,name:string){
  const url=URL.createObjectURL(blob),anchor=el('a');
  anchor.href=url;anchor.download=name;anchor.click();setTimeout(()=>URL.revokeObjectURL(url),15000);
}
function mountDialog(title:string){
  const dialog=el('dialog','assistant-dialog'),header=el('header');
  dialog.setAttribute('aria-label',title);
  header.append(el('h2','',title),button('Close',()=>dialog.close()));
  dialog.append(header);document.body.append(dialog);
  dialog.onclose=()=>dialog.remove();dialog.showModal();return dialog;
}
function rich(text:string){
  const body=el('div','assistant-text');
  const blocks=text.split(/\x60{3}([a-z0-9_+.#-]*)[ \t]*\r?\n([\s\S]*?)\x60{3}/gi);
  for(let i=0;i<blocks.length;i+=3){
    if(blocks[i].trim())body.append(el('p','',blocks[i].trim()));
    if(i+1>=blocks.length)break;
    const language=blocks[i+1]||'Code',src=blocks[i+2].replace(/\r?\n$/,'');
    const box=el('div','assistant-code'),bar=el('header'),pre=el('pre');
    bar.append(el('span','',language),button('Copy',()=>navigator.clipboard.writeText(src)));
    pre.append(el('code','',src));box.append(bar,pre);body.append(box);
  }
  return body;
}
function render(){
  transcript.replaceChildren();
  if(!chat.rows.length){
    const splash=el('div','assistant-empty');
    splash.append(el('h2','','Start a conversation'),el('p','','Ask a question, or switch to Project mode to work on files.'));
    transcript.append(splash);
  }
  const task=chat.task;
  const taskRow=task?chat.rows.length-(task.phase==='done'?2:1):-1;
  chat.rows.forEach((row,index)=>{
    const article=el('article','assistant-message '+row.role);
    article.setAttribute('aria-label',row.role==='user'?'You':'Assistant');
    article.append(row.role==='user'?el('p','',row.text):rich(row.text));transcript.append(article);
    if(task&&index===taskRow&&task.steps.length){
      const activity=el('details','assistant-activity');
      const done=task.steps.filter(step=>step.ok).length;
      activity.append(el('summary','',done+' of '+task.steps.length+' actions succeeded'));
      for(const step of task.steps){
        const item=el('details','assistant-step');
        item.append(el('summary','',step.label+' · '+(step.ok?'Done':'Failed')),el('pre','',step.result));activity.append(item);
      }
      transcript.append(activity);
    }
  });
  if(task?.phase==='paused'||(task?.phase==='running'&&!active)){
    const paused=el('div','assistant-paused');
    paused.append(el('p','',task.error||'This task was interrupted.'),button('Continue task',resume));transcript.append(paused);
  }
  if(chat.awaitingReply&&!active)transcript.append(button('Retry response',()=>start(false)));
  taskButton.setAttribute('aria-pressed',String(coding));
  send.textContent=active?'Stop':'Send';
  send.setAttribute('aria-label',active?'Stop task':'Send message');
  projectButton.hidden=!coding&&!chat.projectId;
  scroll();
}
async function select(value:Chat){
  if(active||opening||loading)return;
  chat=value;coding=!!chat.projectId;
  composer.value='';resize();status();
  localStorage.setItem(selectedKey,chat.id);
  render();composer.focus();
}
async function history(){
  if(active||opening||loading)throw Error('Wait for the assistant to finish before switching conversations.');
  const dialog=mountDialog('Conversations');
  for(const row of await listChats())dialog.append(button(row.title,async()=>{await select(row);dialog.close();},'assistant-thread'));
  if(!dialog.querySelector('.assistant-thread'))dialog.append(el('p','','Saved conversations appear here.'));
}
function settings(){
  const dialog=mountDialog('API settings'),form=el('form','assistant-settings');
  const config=readConnection(),provider=el('select'),endpoint=el('input'),model=el('input'),key=el('input'),json=el('input'),message=el('p','assistant-form-error');
  for(const [value,text] of [['gemini','Gemini'],['custom','Custom API']]){
    const option=el('option','',text);option.value=value;provider.append(option);
  }
  provider.value=config.kind;endpoint.value=config.endpoint;model.value=config.model;key.value=config.key;
  key.type='password';key.autocomplete='off';model.required=endpoint.required=true;
  json.type='checkbox';json.checked=config.json;
  endpoint.readOnly=provider.value==='gemini';
  provider.onchange=()=>{endpoint.readOnly=provider.value==='gemini';endpoint.value=endpoint.readOnly?geminiEndpoint():config.kind==='custom'?config.endpoint:'';json.checked=endpoint.readOnly;};
  for(const [name,input] of [['Provider',provider],['Chat completions URL',endpoint],['Model ID',model],['API key',key],['Request JSON for project actions',json]] as const){
    const label=el('label');label.append(el('span','',name),input);form.append(label);
  }
  const submit=el('button','assistant-primary','Save connection');submit.type='submit';
  message.setAttribute('role','alert');
  form.append(el('p','','Requests go directly to this endpoint using your account and provider quota.'),message,submit);
  form.onsubmit=event=>{
    event.preventDefault();
    try{
      saveConnection({kind:provider.value==='gemini'?'gemini':'custom',endpoint:endpoint.value.trim(),model:model.value.trim(),key:key.value.trim(),json:json.checked});
      status();dialog.close();
    }catch(e){message.textContent=errorMessage(e);}
  };
  dialog.append(form);
}
async function project():Promise<Project>{
  if(chat.projectId)return getProject(chat.projectId);
  const p=await newProject(chat.title==='New conversation'?'Project':chat.title);
  chat.projectId=p.id;await saveChat(chat);return p;
}
async function files(){
  if(active||opening||loading)throw Error('Wait for the assistant to finish before editing project files.');
  const dialog=mountDialog('Project files');
  const errors=el('p','assistant-form-error'),list=el('div','assistant-file-list'),path=el('input'),source=el('textarea');
  const output=el('pre','assistant-file-output'),actions=el('div','assistant-file-actions');
  path.placeholder='src/main.js';path.setAttribute('aria-label','File path');
  source.setAttribute('aria-label','File source');source.spellcheck=false;
  let p=await project(),loaded='',version=0,changed=false;
  const ensureClean=()=>{if(changed)throw Error('Save or discard your edits first.');};
  const act=(label:string,fn:()=>unknown)=>button(label,async()=>{errors.textContent='';try{await fn();}catch(e){errors.textContent=errorMessage(e);}});
  const openFile=(name:string)=>{
    const f=p.files[name];
    loaded=name;path.value=name;source.value=f?.text||'';version=f?.version||0;changed=false;
  };
  const draw=()=>{
    list.replaceChildren();
    for(const name of Object.keys(p.files).sort())list.append(act(name,()=>{ensureClean();openFile(name);}));
    if(!list.childElementCount)list.append(el('p','','This project has no files.'));
  };
  path.oninput=source.oninput=()=>{changed=true;};
  const importInput=el('input');importInput.type='file';importInput.multiple=true;importInput.hidden=true;importInput.setAttribute('webkitdirectory','');
  importInput.onchange=async()=>{
    try{
      ensureClean();
      const edits:Edit[]=[];
      for(const file of Array.from(importInput.files||[])){
        const name=(file.webkitRelativePath?.split('/').slice(1).join('/')||file.name);
        if(name.split('/').some(part=>['.git','node_modules','dist','build'].includes(part)||/^\.env(?:\.|$)/.test(part)))continue;
        if(file.size>250_000)throw Error(file.name+' exceeds the text file limit.');
        const text=await new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
        if(text.includes('\0'))throw Error(file.name+' is not a text file.');
        edits.push({path:filePath(name),text,version:p.files[name]?.version||0});
        if(edits.length>40)throw Error('Select a folder containing no more than 40 source files.');
      }
      p=await editProject(p.id,edits);draw();openFile(loaded);output.textContent='Imported '+edits.length+' files.';
    }catch(e){errors.textContent=errorMessage(e);}
    finally{importInput.value='';}
  };
  actions.append(act('New file',()=>{ensureClean();openFile('');path.focus();}),act('Save file',async()=>{
    const name=filePath(path.value.trim());
    if(name!==loaded&&Object.hasOwn(p.files,name))throw Error('Open the existing file before replacing it.');
    p=await editProject(p.id,[{path:name,version:name===loaded?version:0,text:source.value}]);
    draw();openFile(name);output.textContent='Saved revision '+p.revision+'.';
  }),act('Discard edits',()=>openFile(loaded)),act('Import folder',()=>{ensureClean();importInput.click();}),act('Download ZIP',async()=>{
    ensureClean();const zip=new JSZip();for(const [name,file] of Object.entries(p.files))zip.file(name,file.text);
    download(await zip.generateAsync({type:'blob'}),'webtool-project.zip');
  }));
  dialog.addEventListener('cancel',event=>{if(changed){event.preventDefault();errors.textContent='Save or discard your edits first.';}});
  (dialog.querySelector('header button') as HTMLButtonElement).onclick=()=>{if(changed)errors.textContent='Save or discard your edits first.';else dialog.close();};
  const editor=el('section','assistant-file-editor');editor.append(path,source,actions,errors,output);
  const layout=el('div','assistant-project');layout.append(list,editor);dialog.append(layout,importInput);draw();
}
async function request(operation:(signal:AbortSignal)=>Promise<void>){
  if(active||opening||loading)return;
  const action=async()=>{
    active=new AbortController();render();
    try{await operation(active.signal);}
    catch(e){
      showError(active.signal.aborted?'Stopped.':e);
    }finally{active=undefined;render();}
  };
  if(navigator.locks){
    opening=true;
    try{
      await navigator.locks.request('webtool-assistant-request',{ifAvailable:true},async lock=>{
        opening=false;
        if(!lock)throw Error('The assistant is already running in another tab.');
        await action();
      });
    }finally{opening=false;}
  }else await action();
}
async function start(takeInput=true){
  if(active){active.abort();return;}
  if(opening||loading)return;
  const draft=composer.value.trim();
  if(takeInput&&!draft)return;
  if(draft.length>12_000){showError('Use a message under 12,000 characters.');return;}
  const config=readConnection();
  if(!isConfigured(config)){settings();return;}
  await request(async signal=>{
    if(takeInput){
      const p=coding?await project():undefined;
      chat.rows.push({role:'user',text:draft});
      if(chat.title==='New conversation')chat.title=draft.slice(0,62);
      composer.value='';resize();
      chat.awaitingReply=!p;
      chat.task=p?{id:crypto.randomUUID(),projectId:p.id,phase:'running',goal:draft,turns:[],steps:[],startRevision:p.revision}:undefined;
    }
    localStorage.setItem(selectedKey,chat.id);
    status('Waiting for the API');await saveChat(chat);render();
    if(chat.task&&takeInput){
      await run(chat,config,signal,text=>{status(text);render();});
    }else{
      const reply=await answer(chat,config,signal);
      signal.throwIfAborted();
      chat.rows.push({role:'assistant',text:reply});chat.awaitingReply=false;await saveChat(chat);status();
    }
  });
}
async function resume(){
  const config=readConnection();
  if(!isConfigured(config)){settings();return;}
  await request(async signal=>{
    const latest=await getChat(chat.id);
    if(!latest?.task)throw Error('The saved task is unavailable.');
    chat=latest;
    if(chat.task?.phase==='done'){status();return;}
    await run(chat,config,signal,text=>{status(text);render();});
  });
}
function mount(){
  if(root)return;
  root=el('section','assistant-workspace');
  root.id='aiWorkspace';root.hidden=true;root.setAttribute('aria-label','AI assistant');
  const header=el('header','assistant-top'),left=el('div','assistant-nav');
  left.append(button('New',()=>select(newChat())),button('Conversations',history));
  header.append(left,button('API settings',settings));root.append(header);
  transcript=el('section','assistant-transcript');transcript.setAttribute('role','log');transcript.setAttribute('aria-label','Conversation');root.append(transcript);
  const form=el('form','assistant-compose-pane');
  notice=el('p','assistant-status');notice.setAttribute('role','status');notice.hidden=true;
  composer=el('textarea');composer.setAttribute('aria-label','Message');composer.placeholder='Message Webtool';composer.rows=1;
  composer.oninput=resize;
  composer.onkeydown=event=>{if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing){event.preventDefault();form.requestSubmit();}};
  taskButton=button('Project mode',()=>{if(active)return;coding=!coding;render();});
  projectButton=button('Files',files);
  send=el('button','assistant-primary','Send');send.type='submit';send.setAttribute('aria-label','Send message');
  const menu=el('div','assistant-menubar'),modes=el('div');
  modes.append(taskButton,projectButton);menu.append(modes,send);form.append(notice,composer,menu);
  form.onsubmit=event=>{event.preventDefault();void start().catch(showError);};root.append(form);
  document.getElementById('workspace')!.append(root);
  render();
  const previous=localStorage.getItem(selectedKey);
  ready=(previous?getChat(previous).then(row=>{
    if(row){chat=row;coding=!!chat.projectId;render();}
  }).catch(showError):Promise.resolve()).finally(()=>{loading=false;});
}
window.WebtoolAssistant={
  mount,
  open(){window.showView('ai');void ready?.then(()=>composer.focus());},
  compose(text){window.WebtoolAssistant.open();void ready.then(()=>{composer.value=text;resize();composer.focus();});}
};
