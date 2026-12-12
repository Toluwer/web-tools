(function(){
  'use strict';
  const UI=window.UI;
  if(!UI)throw Error('Oranges is required');
  const by=id=>document.getElementById(id);
  const node=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
  const native=(props,cls)=>{const h=UI.createButton(props);h.element.className=cls||'';return h.element;};
  const icon=(props,cls)=>{const h=UI.createIconButton(props);h.element.className=cls||'';return h.element;};
  const surface=(cls)=>{const h=UI.createSurface({variant:'standard',density:'flush'}),n=h.element;n.className=cls;n.style.removeProperty('padding');n.style.removeProperty('border-radius');return n;};
  const routes=[
    ['start','choiceHome','Home','house',''],
    ['ai','choiceAI','AI assistant','sparkles','Start a conversation'],
    ['documents','choiceDocuments','Documents','files','Create or open a file'],
    ['beam','choiceBeam','Chat','message-circle','Open conversations'],
    ['brook','choiceBrook','Brookwood','school','School information'],
    ['movies','choiceMovies','Movies & series','film','Browse the library'],
    ['browser','choiceGust','Browser','globe','Open the browser'],
    ['checker','choiceChecker','Link checker','list-checks','Review results'],
    ['test','choiceTest','Link tester','link','Check an address']
  ];
  const actions=new Map();
  for(const [route,id] of routes){
    const old=by(id);
    if(old){old.removeAttribute('id');old.remove();actions.set(id,()=>old.click());}
    else if(route==='ai')actions.set(id,()=>window.__wtAi.open());
    else if(route==='documents')actions.set(id,()=>window.showView('documents'));
  }
  const previousDock=by('dock');
  const nav=node('nav','dock workspace-nav');nav.id='dock';nav.setAttribute('aria-label','Workspaces');
  previousDock.replaceWith(nav);
  const groups=[routes.slice(0,1),routes.slice(1,4),routes.slice(4,7),routes.slice(7)];
  for(const group of groups){
    const section=node('div','nav-group');
    for(const [route,id,label,glyph] of group){
      const b=native({label,icon:glyph,variant:'ghost',onClick:()=>actions.get(id)?.()},'dock-item nav-item');
      b.id=id;b.title=label;b.setAttribute('aria-label',label);
      b.firstElementChild.classList.add('nav-icon');b.lastElementChild.classList.add('dk-lab','nav-label');
      section.append(b);
    }
    nav.append(section);
  }
  const bar=surface('workspace-sidebar');bar.id='workspaceSidebar';bar.setAttribute('role','navigation');bar.setAttribute('aria-label','Main navigation');
  const brand=node('div','nav-brand');
  const mark=node('span','nav-brand-mark');mark.innerHTML=WTIcon('brand');mark.setAttribute('aria-hidden','true');brand.append(mark,node('span','nav-brand-text','Webtool'));
  const compact=icon({label:'Compact navigation',icon:'panel-top',variant:'ghost'},'nav-collapse');
  compact.setAttribute('aria-controls','dock');
  bar.append(brand,nav,compact);document.body.append(bar);
  const mobile=matchMedia('(max-width:640px)');
  let compactMode=false;
  try{compactMode=localStorage.getItem('wt-nav-compact')==='1';}catch{}
  function syncChrome(){
    if(mobile.matches){if(nav.parentNode!==document.body)document.body.append(nav);}
    else if(nav.parentNode!==bar)bar.insertBefore(nav,compact);
    document.body.classList.toggle('nav-collapsed',compactMode&&!mobile.matches);
    compact.setAttribute('aria-expanded',String(!compactMode));
    compact.setAttribute('aria-label',compactMode?'Show navigation labels':'Compact navigation');
    compact.title=compact.getAttribute('aria-label');
  }
  compact.addEventListener('click',()=>{compactMode=!compactMode;try{localStorage.setItem('wt-nav-compact',compactMode?'1':'0');}catch{}syncChrome();});
  mobile.addEventListener('change',syncChrome);syncChrome();
  const launch=by('toolGrid');
  for(const [route,id,label,glyph,description] of routes.slice(1)){
    const b=native({label,icon:glyph,variant:'ghost',onClick:()=>by(id).click()},'tool-card home-app');
    b.dataset.tool=id;b.setAttribute('aria-label',label);
    b.firstElementChild.classList.add('home-app-icon');b.lastElementChild.classList.add('home-app-name');
    b.lastElementChild.append(node('span','home-app-description',description));
    launch.append(b);
  }
  const form=by('assistantForm'),prompt=by('assistantPrompt');
  form.querySelector('button[type=submit]').replaceWith(icon({label:'Continue to AI',icon:'arrow-up',variant:'primary',size:'large',type:'submit'},'primary-button home-prompt-submit'));
  function resizePrompt(){prompt.style.height='auto';prompt.style.height=Math.min(prompt.scrollHeight,176)+'px';}
  prompt.addEventListener('input',resizePrompt);
  prompt.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();form.requestSubmit();}});
  form.addEventListener('submit',e=>{
    e.preventDefault();if(!window.__wtAi)return;
    window.__wtAi.setCfg({on:1});window.__wtAi.open();
    const input=document.querySelector('.wt-in');if(input){input.value=prompt.value;input.dispatchEvent(new Event('input',{bubbles:true}));input.focus();}
  });
  const checker=by('container'),stage=node('div','checker-workspace'),controls=surface('checker-controls'),results=node('section','checker-results');
  const choice=(label,target)=>{const box=node('div','checker-control'),l=node('label','checker-label',label);l.htmlFor=target==='blockerBar'?'blockerTrigger':'postTrigger';box.append(l,by(target));return box;};
  controls.setAttribute('aria-label','Source settings');controls.append(choice('Network','blockerBar'),choice('Source post','postBar'));
  const resultHeader=node('div','checker-results-header'),heading=node('h2','','Results');heading.id='checkerResultsTitle';
  results.setAttribute('aria-labelledby',heading.id);
  resultHeader.append(heading,by('footer'));const resultBody=node('div','checker-results-body');
  by('liveHeader').setAttribute('role','status');by('listSearch').placeholder='Filter results';
  resultBody.append(by('listBar'),by('liveHeader'),by('list'),by('filteredWrap'),by('stateEmpty'),by('stateError'));
  results.append(resultHeader,resultBody);stage.append(controls,results);checker.replaceChildren(stage);
  const testFields=['testResult','testProg','testBatch'].map(by);
  const syncTest=()=>{by('testerEmpty').hidden=testFields.some(n=>n.style.display!=='none');by('testerClear').disabled=by('testBtn').disabled;};
  by('testerClear').addEventListener('click',()=>{by('testInput').value='';by('testInput').focus();});
  const testObserver=new MutationObserver(syncTest);
  testFields.forEach(n=>testObserver.observe(n,{attributes:true,attributeFilter:['style']}));
  testObserver.observe(by('testBtn'),{attributes:true,attributeFilter:['disabled']});syncTest();
  function sections(tabs,label){
    tabs.classList.add('workspace-section-nav');tabs.setAttribute('role','group');tabs.setAttribute('aria-label',label);
    const sync=()=>tabs.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.classList.contains('on'))));
    new MutationObserver(sync).observe(tabs,{attributes:true,attributeFilter:['class'],childList:true,subtree:true});sync();
  }
  const movie=by('moviesView'),movieTabs=movie.querySelector('.mv-tabs'),movieContent=node('div','library-content');
  const movieHead=movie.querySelector('.games-head'),movieToolbar=surface('library-toolbar');
  while(movie.firstChild)movieContent.append(movie.firstChild);
  movieContent.prepend(movieToolbar);movieToolbar.append(movieTabs,movieHead);movie.append(movieContent);
  sections(movieTabs,'Movie and series categories');if(by('mvSearch'))by('mvSearch').setAttribute('aria-label','Search movies and series');
  const school=by('brookView'),schoolContent=node('div','brook-content'),schoolRail=surface('school-navigation');
  schoolRail.append(by('brookTabs'));
  const schoolBar=school.querySelector('.brook-bar'),schoolBody=by('brookBody');
  const schoolToolbar=node('div','school-toolbar');
  schoolToolbar.append(schoolRail,schoolBar);
  schoolContent.append(schoolToolbar,schoolBody);
  school.replaceChildren(schoolContent);sections(by('brookTabs'),'School information sections');
  by('brookTabs').addEventListener('click',e=>{if(e.target.closest('[data-bktab]'))by('workspace').scrollTop=0;});
  window.WTChatView.mount();
  window.WTOffice.mount();
  function select(name){
    document.body.dataset.view=name;by('workspaceName').textContent=routes.find(r=>r[0]===name)?.[2]||'Home';
    for(const [route,id] of routes){const b=by(id),active=route===name;b.classList.toggle('on',active);if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}
  }
  window.wtShellSync=name=>{select(name);const workspace=by('workspace');workspace.scrollTop=0;workspace.focus({preventScroll:true});};
  document.querySelectorAll('input,textarea,select').forEach(input=>{if(!input.hasAttribute('aria-label')&&!input.labels?.length&&input.placeholder)input.setAttribute('aria-label',input.placeholder);});
  document.addEventListener('keydown',e=>{
    if(e.key!=='Tab')return;
    const modal=[...document.querySelectorAll('.beam-pwback:not([hidden]),.bm-fv:not([hidden])')].filter(n=>n.getBoundingClientRect().height>0).pop();
    if(!modal)return;
    const focusable=[...modal.querySelectorAll('button:not(:disabled),input:not(:disabled),textarea:not(:disabled),select:not(:disabled),a[href],[tabindex="0"]')].filter(n=>n.getBoundingClientRect().height>0);
    const first=focusable[0],last=focusable.at(-1);if(!first)return;
    if(e.shiftKey&&(document.activeElement===first||!modal.contains(document.activeElement))){e.preventDefault();last.focus();}
    else if(!e.shiftKey&&(document.activeElement===last||!modal.contains(document.activeElement))){e.preventDefault();first.focus();}
  });
  select('start');document.documentElement.removeAttribute('data-wt-boot');document.documentElement.setAttribute('data-wt-ready','');
  if(window.parent!==window)window.parent.postMessage({type:'wt-shell-ready'},'*');
})();
