/* Local document library, OOXML authoring, and isolated paginated previews. */
(function(){
 'use strict';
 const records=new Map();let root,list,viewer,canvas,outline,title,zoomLabel,fileRows,fileSearch,fileFilter,fileCount,libraryHeader,current=null,zoom=1,autoFit=true,currentSlide=0,dbPromise,openToken=0,activeId=null,openController=null;
 const xml=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
 const color=(c,def='222222')=>/^[a-f0-9]{6}$/i.test(String(c||'').replace('#',''))?String(c).replace('#',''):def;
 const finite=(v,d)=>Number.isFinite(Number(v))?Number(v):d;
 const enc=new TextEncoder();
 function node(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;}
 function button(label,icon,action,cls='office-button'){const b=node('button',cls);b.type='button';b.innerHTML=(icon?WTIcon(icon):'')+'<span></span>';b.lastChild.textContent=label;b.addEventListener('click',()=>Promise.resolve().then(action).catch(e=>notify(e.message)));return b;}
 function db(){if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{const r=indexedDB.open('webtool-documents',1);r.onupgradeneeded=()=>r.result.createObjectStore('files',{keyPath:'id'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});return dbPromise;}
 async function persist(record){records.set(record.id,record);try{const d=await db();await new Promise((resolve,reject)=>{const t=d.transaction('files','readwrite');t.objectStore('files').put(record);t.oncomplete=resolve;t.onerror=()=>reject(t.error);});}catch(e){record.storageError='This file is available for this session; browser storage could not save it.';}if(list)renderList();return record;}
 async function restore(){try{const d=await db();const rows=await new Promise((resolve,reject)=>{const q=d.transaction('files').objectStore('files').getAll();q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);});rows.forEach(r=>records.set(r.id,r));renderList();}catch{}}
 function save(blob,name){const a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
 async function add(blob,name,model,id,warnings=[]){const old=id?records.get(id):null;const history=old?[...(old.history||[]),{blob:old.blob,model:old.model,name:old.name,updated:old.updated,revision:old.revision||1}].slice(-10):[];while(history.reduce((n,r)=>n+r.blob.size,blob.size)>40*1024*1024&&history.length)history.shift();return persist({id:id||crypto.randomUUID(),blob,name,model:model||null,warnings,history,revision:(old?.revision||0)+1,updated:Date.now(),kind:/\.pptx$/i.test(name)?'pptx':/\.docx$/i.test(name)?'docx':/\.pdf$/i.test(name)?'pdf':/\.(png|jpe?g|gif|webp|avif)$/i.test(name)?'image':'text'});}
 function filename(s,ext){return String(s||'Untitled').replace(/[<>:"/\\|?*\x00-\x1f]/g,'').trim().slice(0,120)+'.'+ext;}
 function notify(text){const status=root?.querySelector('.office-status');if(status){status.textContent=text;status.hidden=!text;}}
 function printCurrent(){const frames=[...canvas.querySelectorAll('iframe')];if(!frames.length)return;if(current.kind!=='pptx'){frames[0].contentWindow.print();return;}const frame=node('iframe');frame.title='Print presentation';frame.style.cssText='position:fixed;width:1px;height:1px;left:-10000px;border:0';frame.setAttribute('sandbox','allow-same-origin allow-modals');const slides=frames.map(f=>new DOMParser().parseFromString(f.srcdoc,'text/html').body.innerHTML);frame.srcdoc='<!doctype html><html><head><style>@page{size:landscape;margin:0}html,body{margin:0}section{width:100vw;height:100vh;break-after:page;overflow:hidden}section:last-child{break-after:auto}svg{width:100%;height:100%}</style></head><body>'+slides.map(svg=>'<section>'+svg+'</section>').join('')+'</body></html>';frame.addEventListener('load',()=>{frame.contentWindow.addEventListener('afterprint',()=>frame.remove(),{once:true});frame.contentWindow.print();},{once:true});document.body.appendChild(frame);}
 function selectSlide(index){const slides=[...canvas.querySelectorAll('.office-slide')];if(!slides.length)return;currentSlide=Math.max(0,Math.min(slides.length-1,index));slides.forEach((s,i)=>s.classList.toggle('present-active',i===currentSlide));const ratio=(slides[currentSlide].style.aspectRatio||'16/9').split('/').map(Number);canvas.style.setProperty('--slide-aspect',String(ratio[0]/ratio[1]));canvas.setAttribute('aria-label','Slide '+(currentSlide+1)+' of '+slides.length);}
 async function present(){if(current?.kind!=='pptx'){await canvas.requestFullscreen();return;}selectSlide(0);canvas.classList.add('presenting');await canvas.requestFullscreen();canvas.focus();}
 function renderList(refreshProjects=true){
  if(!fileRows)return;
  const all=[...records.values()].sort((a,b)=>b.updated-a.updated);
  const query=fileSearch.value.trim().toLowerCase(),filter=fileFilter.value;
  const visible=all.filter(r=>(!query||r.name.toLowerCase().includes(query))&&(filter==='all'||(filter==='other'?!['docx','pptx'].includes(r.kind):r.kind===filter)));
  fileRows.replaceChildren();
  fileCount.textContent=visible.length===all.length?all.length+' '+(all.length===1?'file':'files'):visible.length+' of '+all.length+' files';
  if(!visible.length){
   const empty=node('div','office-empty');
   empty.append(node('h2','',all.length?'No matching files':'No files yet'),node('p','',all.length?'Change the search or file type.':'Import a file or create a document or presentation.'));
   fileRows.append(empty);
  }
  for(const r of visible){
   const row=node('article','office-file-row'),openFile=button(r.name,r.kind==='pptx'?'slides':'documents',()=>open(r.id),'office-file-open');
   const text=node('span','office-file-name');
   text.append(node('strong','',r.name),node('small','',r.kind.toUpperCase()+' · '+new Date(r.updated).toLocaleDateString()));
   openFile.lastChild.replaceWith(text);
   const actions=node('div','office-file-actions');
   actions.append(button('Open',null,()=>open(r.id)),button('Download','download',()=>save(r.blob,r.name)),button('Send to chat','upload',()=>window.WTShareOffice(r)),button('Remove',null,async()=>{
    try{const d=await db();await new Promise((resolve,reject)=>{const t=d.transaction('files','readwrite');t.objectStore('files').delete(r.id);t.oncomplete=resolve;t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error);});}catch(e){notify('Could not remove '+r.name+': '+e.message);return;}
    records.delete(r.id);renderList();
   }));
   row.append(openFile,actions);fileRows.append(row);
  }
  if(refreshProjects)window.dispatchEvent(new Event('wt:builds'));
 }
 let lastMatch;
 function findInFile(term, backwards){
  const frames=[...canvas.querySelectorAll('iframe')];
  const roots=frames.length?frames.map(frame=>frame.contentDocument?.body).filter(Boolean):[canvas];
  const query=new RegExp(Array.from(term,c=>'|\\{}()[]^$+*?.'.includes(c)?'\\'+c:c).join(''),'giu');
  const matches=[];
  for(const root of roots)for(const block of root.querySelectorAll('p, h1, h2, h3, h4, h5, h6, svg text, pre.office-text')){
   const walker=block.ownerDocument.createTreeWalker(block,NodeFilter.SHOW_TEXT),parts=[];
   let text='';
   while(walker.nextNode()){
    const part=walker.currentNode;
    if(part.length){parts.push({node:part,start:text.length,end:text.length+part.length});text+=part.data;}
   }
   for(const hit of text.matchAll(query)){
    const end=hit.index+hit[0].length;
    const first=parts.find(part=>hit.index<part.end),last=parts.find(part=>end<=part.end);
    matches.push({block,first,last,start:hit.index,end});
   }
  }
  if(!matches.length){
   lastMatch?.block.ownerDocument.getSelection()?.removeAllRanges();
   lastMatch=null;
   if(current?.kind==='pdf'){
    try{return !!frames[0]?.contentWindow.find(term,false,backwards,true,false,false,false);}catch{}
   }
   return false;
  }
  const previous=lastMatch?.term===term?matches.findIndex(match=>match.block===lastMatch.block&&match.start===lastMatch.start):-1;
  const index=previous<0?(backwards?matches.length-1:0):(previous+(backwards?-1:1)+matches.length)%matches.length;
  const {block,first,last,start,end}=matches[index];
  const doc=block.ownerDocument,range=doc.createRange(),selection=doc.getSelection();
  range.setStart(first.node,start-first.start);range.setEnd(last.node,end-last.start);
  if(lastMatch&&lastMatch.block.ownerDocument!==doc)lastMatch.block.ownerDocument.getSelection()?.removeAllRanges();
  selection?.removeAllRanges();selection?.addRange(range);
  block.scrollIntoView({block:'center'});
  lastMatch={term,block,start};
  return true;
 }
 function showLibrary(){openController?.abort();openToken++;viewer.hidden=true;list.hidden=false;libraryHeader.hidden=false;notify('');renderList();fileSearch.focus({preventScroll:true});}
 function setZoom(value,manual=true){if(manual)autoFit=false;zoom=Math.max(.15,Math.min(3,value));zoomLabel.textContent=Math.round(zoom*100)+'%';if(current?.kind==='docx'){const body=canvas.querySelector('iframe')?.contentDocument?.body;if(body)body.style.zoom=String(zoom);}else canvas.querySelectorAll('.office-slide').forEach(s=>s.style.width=(960*zoom)+'px');}
 function fit(){autoFit=true;setZoom(Math.min(1,Math.max(.15,(canvas.clientWidth-48)/(current?.kind==='docx'?(Math.max(1,...[...canvas.querySelector('iframe')?.contentDocument?.querySelectorAll('section.office-docx')||[]].map(s=>parseFloat(getComputedStyle(s).width)))+64):960))),false);}
 async function open(id){
  const record=records.get(id);if(!record)return;lastMatch=null;openController?.abort();openController=new AbortController();const signal=openController.signal,token=++openToken;current=record;autoFit=true;window.showView('documents');list.hidden=true;libraryHeader.hidden=true;viewer.hidden=false;title.textContent=record.name;
  for(const frame of canvas.querySelectorAll('iframe[data-object-url]'))URL.revokeObjectURL(frame.dataset.objectUrl);
  const surface=node('div','office-render-surface'),nav=node('div','office-render-surface');canvas.replaceChildren(surface);outline.replaceChildren(nav);canvas.setAttribute('aria-busy','true');notify('Opening '+record.name+'…');
  try{await renderRecord(record,surface,nav,signal);if(token!==openToken)return;fit();notify([record.storageError,...(record.warnings||[])].filter(Boolean).join(' '));}
  catch(e){if(token===openToken){notify('Could not preview this file: '+e.message);surface.appendChild(button('Download original','download',()=>save(record.blob,record.name)));}}
  finally{if(token===openToken)canvas.setAttribute('aria-busy','false');}
 }
 async function renderRecord(record,target,nav,signal){
  if(signal?.aborted)throw new DOMException('Preview cancelled','AbortError');
  if(record.kind==='docx'){
   const frame=node('iframe','office-paper-frame');frame.title='Document pages';frame.setAttribute('sandbox','allow-same-origin allow-modals');frame.srcdoc='<!doctype html><html><head><meta charset="UTF-8"></head><body style="margin:0;background:#282828"></body></html>';
   await new Promise((resolve,reject)=>{const abort=()=>reject(new DOMException('Preview cancelled','AbortError'));signal?.addEventListener('abort',abort,{once:true});frame.addEventListener('load',()=>{signal?.removeEventListener('abort',abort);resolve();},{once:true});if(signal?.aborted){abort();return;}target.appendChild(frame);});const d=frame.contentDocument;
   await docx.renderAsync(await record.blob.arrayBuffer(),d.body,d.head,{className:'office-docx',inWrapper:true,breakPages:true,ignoreWidth:false,ignoreHeight:false,ignoreFonts:false,ignoreLastRenderedPageBreak:false,renderHeaders:true,renderFooters:true,renderFootnotes:true,renderEndnotes:true,renderComments:true,renderChanges:true,renderAltChunks:false,useBase64URL:true});
   const style=d.createElement('style');style.textContent='.office-docx-wrapper{padding:32px!important;background:#282828!important;min-height:100vh}section.office-docx{box-shadow:0 2px 12px #0004;margin:0 auto 28px!important}a{color:#245b9b} @media print{.office-docx-wrapper{padding:0!important;background:white!important}section.office-docx{box-shadow:none;margin:0!important}}';d.head.appendChild(style);
   d.querySelectorAll('a').forEach(a=>{if(!/^https?:|^mailto:|^#/.test(a.getAttribute('href')||''))a.removeAttribute('href');a.target=(a.getAttribute('href')||'').startsWith('#')?'_self':'_blank';a.rel='noopener noreferrer';});
   if(signal?.aborted)throw new DOMException('Preview cancelled','AbortError');await WTPagination.paginate(d);if((record.model?.pageNumbers||record.model?.pageNum)&&!record.model.sections?.some(s=>s.pageNumbers===false)){const pages=[...d.querySelectorAll('section.office-docx')];pages.forEach((page,i)=>{const footer=page.querySelector('footer p');if(!footer)return;while(footer.lastElementChild&&['','/'].includes(footer.lastElementChild.textContent.trim()))footer.lastElementChild.remove();const number=d.createElement('span');number.className='office-preview-page-number';number.textContent='  '+(i+1)+' / '+pages.length;footer.appendChild(number);});}
   const headings=[...d.querySelectorAll('h1,h2,h3,h4,h5,h6,p[class*="heading" i]')].filter(n=>n.textContent.trim());const pages=[...d.querySelectorAll('section.office-docx')];
   (headings.length?headings:pages).forEach((n,i)=>{const b=button(headings.length?n.textContent:'Page '+(i+1),null,()=>n.scrollIntoView({behavior:'smooth',block:'start'}),'office-outline-item');nav.appendChild(b);});
   nav.prepend(node('div','office-outline-title',pages.length+' page'+(pages.length===1?'':'s')));
  }else if(record.kind==='pptx'){
   const bytes=await record.blob.arrayBuffer(),slides=await WTSlideEngine.render(bytes),archive=await JSZip.loadAsync(bytes);if(signal?.aborted)throw new DOMException('Preview cancelled','AbortError');
   for(let i=0;i<slides.length;i++){
    const slide=node('article','office-slide');slide.tabIndex=0;slide.setAttribute('aria-label','Slide '+(i+1));const frame=node('iframe','office-slide-frame');frame.title='Slide '+(i+1);frame.setAttribute('sandbox','allow-same-origin allow-modals');const svg=slides[i].replace(/<script[\s\S]*?<\/script>/gi,'').replace(/\son\w+="[^"]*"/gi,'');const parsed=new DOMParser().parseFromString(svg,'image/svg+xml');const vb=(parsed.documentElement.getAttribute('viewBox')||'0 0 960 540').split(/[ ,]+/).map(Number);if(vb[2]>0&&vb[3]>0)slide.style.aspectRatio=vb[2]+'/'+vb[3];frame.srcdoc='<!doctype html><html><head><style>html,body{margin:0;width:100%;height:100%;overflow:hidden}svg{display:block;width:100%;height:100%}</style></head><body>'+svg+'</body></html>';slide.appendChild(frame);target.appendChild(slide);
    nav.appendChild(button('Slide '+(i+1),null,()=>slide.scrollIntoView({behavior:'smooth',block:'start'}),'office-outline-item'));
    const notesFile=archive.file('ppt/notesSlides/notesSlide'+(i+1)+'.xml');if(notesFile){const notesXml=new DOMParser().parseFromString(await notesFile.async('string'),'application/xml');const notes=[...notesXml.getElementsByTagNameNS('http://schemas.openxmlformats.org/drawingml/2006/main','t')].map(n=>n.textContent).filter(t=>t!==String(i+1)).join('\n').trim();if(notes){const details=node('details','office-notes');details.append(node('summary','','Slide '+(i+1)+' notes'),node('p','',notes));nav.appendChild(details);}}
   }
   nav.prepend(node('div','office-outline-title',slides.length+' slides'));
  }else if(record.kind==='image'){const image=node('img','office-preview-image');image.alt=record.name;image.src=URL.createObjectURL(record.blob);image.onload=()=>URL.revokeObjectURL(image.src);target.append(image);
  }else if(record.kind==='pdf'){const frame=node('iframe','office-paper-frame');frame.title=record.name;frame.src=URL.createObjectURL(record.blob);frame.dataset.objectUrl=frame.src;target.appendChild(frame);}
  else{target.appendChild(node('pre','office-text',await record.blob.text()));}
 }
 function mount(){root=node('section','office-workspace');root.id='documentsWorkspace';root.hidden=true;const head=node('header','office-header');libraryHeader=head;const heading=node('div','office-heading');heading.append(node('h1','','Documents'),node('p','office-intro','Files stored in this browser.'));head.append(heading);
  const input=node('input');input.type='file';input.multiple=true;input.accept='.docx,.pptx,.pdf,.txt,.md';input.hidden=true;input.addEventListener('change',async()=>{for(const file of input.files){if(file.size>80*1024*1024){notify(file.name+' is larger than the 80 MB preview limit.');continue;}const r=await add(file,file.name);await open(r.id);}input.value='';});
  const createActions=node('div','office-create-actions');createActions.append(button('New document',null,async()=>{const r=await createDocument({title:'Untitled document',blocks:[{type:'heading',text:'Untitled document',level:1},{type:'paragraph',text:'Start writing here.'}]});WTOfficeEditor.open(r._office.id);}),button('New slides',null,async()=>{const r=await createPresentation({title:'Untitled presentation',slides:[{elements:[{type:'text',text:'Untitled presentation',x:.7,y:1,w:12,h:1.2,fontSize:38,bold:true}]}]});WTOfficeEditor.open(r._office.id);}),button('Open file','upload',()=>input.click(),'primary-button'),button('Create with AI','ai',()=>window.__wtAi.open()),input);head.append(createActions);root.appendChild(head);
  const status=node('div','office-status');status.setAttribute('role','status');status.hidden=true;root.appendChild(status);list=node('div','office-library');const tools=node('div','office-library-tools');fileSearch=node('input','office-file-search');fileSearch.type='search';fileSearch.placeholder='Search files';fileSearch.setAttribute('aria-label','Search files');fileFilter=node('select','office-file-filter');fileFilter.setAttribute('aria-label','File type');for(const [value,label] of [['all','All files'],['docx','Documents'],['pptx','Presentations'],['other','Other files']]){const opt=node('option','',label);opt.value=value;fileFilter.append(opt);}fileCount=node('span','office-file-count');fileCount.setAttribute('role','status');fileSearch.addEventListener('input',()=>renderList(false));fileFilter.addEventListener('change',()=>renderList(false));tools.append(fileSearch,fileFilter,fileCount);fileRows=node('section','office-file-list');fileRows.setAttribute('aria-label','Files');list.append(tools,fileRows);root.appendChild(list);viewer=node('div','office-viewer');viewer.hidden=true;
  const toolbar=node('div','office-toolbar');title=node('strong','office-title');zoomLabel=node('span','office-zoom','100%');const find=node('input','office-find');find.type='search';find.placeholder='Find in file';find.setAttribute('aria-label','Find in file');find.addEventListener('keydown',e=>{if(e.key!=='Enter')return;e.preventDefault();const term=find.value.trim();if(!term)return;const found=findInFile(term,e.shiftKey);notify(found?'':'No matches for “'+term+'”.');});const identity=node('div','office-viewer-identity'),editing=node('div','office-toolbar-group'),navigation=node('div','office-toolbar-group'),output=node('div','office-toolbar-group'),controls=node('div','office-viewer-controls');identity.append(button('Files','documents',showLibrary),title);editing.setAttribute('role','group');editing.setAttribute('aria-label','Editing');navigation.setAttribute('role','group');navigation.setAttribute('aria-label','View controls');output.setAttribute('role','group');output.setAttribute('aria-label','Output actions');editing.append(button('Edit',null,()=>{if(!current?.model)throw Error('This imported file has no editable source model. Ask AI to build an editable version from its contents.');current.model.native?WTBuildUI.edit(current.model.buildId):WTOfficeEditor.open(current.id);}),button('Revise with AI','ai',()=>askRevise(current.id)),button('Versions',null,()=>showVersions(current.id)));navigation.append(find,button('−',null,()=>setZoom(zoom-.1)),zoomLabel,button('+',null,()=>setZoom(zoom+.1)),button('Fit',null,fit));output.append(button('Download','download',()=>current&&save(current.blob,current.name)),button('Present',null,present),button('Print',null,printCurrent));controls.append(editing,navigation,output);toolbar.append(identity,controls);
  const body=node('div','office-viewer-body');outline=node('nav','office-outline');outline.setAttribute('aria-label','Document outline');canvas=node('div','office-canvas');canvas.tabIndex=0;body.append(outline,canvas);viewer.append(toolbar,body);root.appendChild(viewer);document.getElementById('workspace').appendChild(root);new ResizeObserver(()=>{if(current&&autoFit)requestAnimationFrame(fit);}).observe(canvas);document.addEventListener('fullscreenchange',()=>{if(document.fullscreenElement!==canvas){canvas.classList.remove('presenting');fit();}});document.addEventListener('keydown',e=>{if(document.fullscreenElement===canvas&&current?.kind==='pptx'){if(['ArrowRight','ArrowDown','PageDown',' '].includes(e.key)){e.preventDefault();selectSlide(currentSlide+1);}if(['ArrowLeft','ArrowUp','PageUp'].includes(e.key)){e.preventDefault();selectSlide(currentSlide-1);}}if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='f'&&document.body.dataset.view==='documents'&&!viewer.hidden){e.preventDefault();find.focus();}});renderList();restore();
 }
 async function renderInto(body,m,blob){const r=await add(blob,m.n||'Document.docx');body.textContent='';const box=node('div','office-inline-preview');const controls=node('div','office-inline-controls');controls.append(button('Open in Documents','documents',()=>open(r.id)));const nav=node('nav','office-outline');const target=node('div','office-canvas');box.append(controls,target);body.appendChild(box);try{await renderRecord(r,target,nav);}catch(e){target.textContent='Could not preview: '+e.message;}}
 function card(meta){const r=records.get(meta.id);const card=node('article','office-artifact');card.innerHTML=WTIcon(r?.kind==='pptx'?'slides':'documents');const details=node('div','office-artifact-name');details.append(node('strong','',meta.name),node('small','',meta.summary||'Ready to open'));const actions=node('div','office-artifact-actions');actions.append(button('Open preview',null,()=>open(meta.id),'primary-button'),button('Download','download',()=>{const f=records.get(meta.id);if(f)save(f.blob,f.name);}),button('Send to chat','upload',async()=>{const f=records.get(meta.id);if(!window.WTShareOffice)throw Error('Open Chat and connect before sharing.');await WTShareOffice(f);details.querySelector('small').textContent='Sent to chat';}));card.append(details,actions);if(meta.warnings?.length)card.appendChild(node('p','office-artifact-warning',meta.warnings.join(' ')));return card;}
 async function createPresentation(spec){
  const model=structuredClone(spec),result=await WTDeckEngine.create(model),name=filename(model.title,'pptx'),record=await add(result.blob,name,model,model.id,result.warnings);
  return {created:name,warnings:result.warnings,_office:{id:record.id,name,summary:result.slides+' slides · editable PowerPoint · revision '+record.revision,warnings:result.warnings}};
 }
 async function createDocument(spec){
  const model=structuredClone(spec),blob=await WTWordEngine.create(model),name=filename(model.title,'docx'),record=await add(blob,name,model,model.id);
  return {created:name,_office:{id:record.id,name,summary:'Word document · revision '+record.revision}};
 }
 async function review(id,requested){return WTReview.capture(records.get(id),requested,renderRecord);}
 const prompt=WTAuthoring.prompt;
 function askRevise(id){const r=records.get(id);if(!r)return;activeId=id;window.__wtAi.compose('Revise “'+r.name+'”. ',false);}
 function context(){const r=records.get(activeId);return r?'\nACTIVE FILE: '+JSON.stringify({id:r.id,name:r.name,kind:r.kind,revision:r.revision,buildId:r.model?.buildId})+'. Read it with read_document before revising. For native source projects use read_build_file, write_build_file, run_build, inspect_build and finalize_build. Otherwise use edit_document for targeted changes; preserve content and design that the user did not ask to change.':'';}
 function showVersions(id){const r=records.get(id);if(!r)return;const box=node('div','office-versions');box.append(node('h2','','Versions of '+r.name),node('p','','Current revision '+(r.revision||1)));if(!r.history?.length)box.appendChild(node('p','','No earlier revisions yet. Changes made with Edit or the AI will appear here.'));for(const v of [...(r.history||[])].reverse())box.appendChild(button('Restore revision '+v.revision+' · '+new Date(v.updated).toLocaleString(),null,()=>restoreVersion(id,v.revision)));box.appendChild(button('Close',null,()=>box.remove()));root.appendChild(box);}
 async function restoreVersion(id,revision){const r=records.get(id),v=r?.history?.find(v=>v.revision===revision);if(!v)throw Error('That revision is no longer retained.');await add(v.blob,v.name,v.model,id);root.querySelector('.office-versions')?.remove();await open(id);return {restored:true,id,revision:records.get(id).revision};}
 async function edit({id,operations}){const record=records.get(id);if(record?.model?.native)throw Error('This file uses a native source project. Use read_build_file and write_build_file, then run_build to revise.');if(!record?.model)throw Error('This file has no editable source model.');const model=structuredClone(record.model);for(const op of operations||[]){if(!Array.isArray(op.path)||!op.path.length||op.path.length>12||op.path.some(k=>['__proto__','prototype','constructor'].includes(String(k))))throw Error('Use a valid model path.');let parent=model;for(const key of op.path.slice(0,-1)){if(parent?.[key]==null)throw Error('Edit path does not exist: '+op.path.join('.'));parent=parent[key];}const key=op.path.at(-1);if(Array.isArray(parent)){const index=Number(key),last=parent.length-(op.op==='insert'?0:1);if(!Number.isInteger(index)||index<0||index>last)throw Error('Array edit path is outside the model: '+op.path.join('.'));if(op.op==='move'&&(!Number.isInteger(Number(op.toIndex))||Number(op.toIndex)<0||Number(op.toIndex)>=parent.length))throw Error('Move destination is outside the array.');}if(op.op==='set')parent[key]=op.value;else if(op.op==='insert'){if(!Array.isArray(parent))throw Error('Insert needs an array path.');parent.splice(Number(key),0,op.value);}else if(op.op==='remove'){if(Array.isArray(parent))parent.splice(Number(key),1);else delete parent[key];}else if(op.op==='duplicate'){if(!Array.isArray(parent))throw Error('Duplicate needs an array item.');parent.splice(Number(key)+1,0,structuredClone(parent[key]));}else if(op.op==='move'){if(!Array.isArray(parent))throw Error('Move needs an array item.');parent.splice(Number(op.toIndex),0,...parent.splice(Number(key),1));}else throw Error('Unknown edit operation: '+op.op);}model.id=id;return record.kind==='pptx'?createPresentation(model):createDocument(model);}
 function textRange(text,args={}){const offset=Math.max(0,args.offset||0),length=Math.max(1,Math.min(30000,args.length||16000));return {text:text.slice(offset,offset+length),offset,totalCharacters:text.length,nextOffset:offset+length<text.length?offset+length:null};}
 async function read(id,args){const r=records.get(id);if(!r)return {error:'File not found'};if(r.model)return {id,name:r.name,kind:r.kind,revision:r.revision||1,model:structuredClone(r.model)};if(r.kind==='text')return {id,name:r.name,...textRange(await r.blob.text(),args)};if(r.kind==='docx'||r.kind==='pptx'){const zip=await JSZip.loadAsync(await r.blob.arrayBuffer());const names=r.kind==='docx'?['word/document.xml']:Object.keys(zip.files).filter(n=>/^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));const parts=[];for(const name of names){const part=zip.file(name);if(!part)continue;const d=new DOMParser().parseFromString(await part.async('string'),'application/xml');parts.push([...d.getElementsByTagNameNS('*','t')].map(n=>n.textContent).join(' '));}return {id,name:r.name,kind:r.kind,...textRange(parts.join('\n\n'),args),note:'Imported file text only; no editable source model. Recreate deliberately if editing is requested.'};}return {name:r.name,kind:r.kind};}
 window.WTOffice={mount,open,review,renderInto,card,createDocument,createPresentation,prompt,edit,read,restoreVersion,context,detach:()=>{activeId=null;},label:()=>records.get(activeId)?.name||null,get:id=>{const r=records.get(id);return r?{...r,model:r.model?structuredClone(r.model):null}:null;},preview:async(model,kind,target)=>{target.replaceChildren();const result=kind==='pptx'?await WTDeckEngine.create(model):{blob:await WTWordEngine.create(model)};await renderRecord({blob:result.blob,kind,model},target,node('nav'));if(kind==='docx'){const frame=target.querySelector('iframe'),d=frame.contentDocument,width=Math.max(...[...d.querySelectorAll('section.office-docx')].map(s=>parseFloat(d.defaultView.getComputedStyle(s).width)))+64;d.body.style.zoom=String(Math.min(1,(target.clientWidth-30)/width));}},list:()=>[...records.values()].map(r=>({id:r.id,name:r.name,kind:r.kind,updated:r.updated,revision:r.revision||1,versions:r.history?.length||0})),import:add};
})();
