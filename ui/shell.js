/* Workspace navigation and launcher. */
(function () {
  'use strict';
  const oranges = window.UI;
  if (!oranges) throw Error('Oranges did not initialize');
  const routeIcons={choiceHome:'house',choiceAI:'sparkles',choiceDocuments:'files',choiceBeam:'message-circle',choiceBrook:'school',choiceMovies:'film',choiceGust:'globe',choiceChecker:'list-checks',choiceTest:'link'};
  const componentHandles=[];
  function orangeButton(options, className){
    const handle=oranges.createButton(options);
    componentHandles.push(handle);
    if(className)handle.element.className=className;
    return handle.element;
  }
  function orangeIconButton(options,className){
    const handle=oranges.createIconButton(options);
    componentHandles.push(handle);
    handle.element.className=className;
    return handle.element;
  }
  const iconMap={choiceHome:'home',choiceChecker:'checker',choiceTest:'test',choiceMovies:'movies',choiceBrook:'school',choiceBeam:'chat',choiceGust:'browser'};
  Object.keys(iconMap).forEach(function(id){var b=document.getElementById(id);b.querySelector('svg').outerHTML=WTIcon(iconMap[id]);});
  [['choiceAI','AI assistant','ai'],['choiceDocuments','Documents','documents']].forEach(function(item){var b=document.createElement('button');b.id=item[0];b.type='button';b.className='dock-item';b.innerHTML=WTIcon(item[2])+'<span class="dk-lab">'+item[1]+'</span>';document.getElementById('dock').appendChild(b);b.addEventListener('click',function(){if(item[0]==='choiceAI')window.__wtAi.open();else window.showView('documents');});});
  [['beamSearchBtn','search'],['beamDrawerBtn','menu'],['beamCloudIc','cloud']].forEach(function(item){var b=document.getElementById(item[0]);if(b&&!b.hasAttribute('data-ui-button'))b.innerHTML=WTIcon(item[1]);});
  var tools = [
    {id:'choiceChecker',name:'Link checker',desc:'Find available links from the latest posts.',group:'Links'},
    {id:'choiceTest',name:'Link tester',desc:'Check one address or a whole list of links.',group:'Links'},
    {id:'choiceMovies',name:'Movies & series',desc:'Find something to watch. Pick up where you left off.',group:'Explore'},
    {id:'choiceBrook',name:'Brookwood',desc:'Your day, events, news, and school schedule.',group:'Explore'},
    {id:'choiceBeam',name:'Chat',desc:'Stay in touch, share files, and start a conversation.',group:'Connect'},
    {id:'choiceAI',name:'AI assistant',desc:'Create, research, write, and work with your files.',group:'Create'},
    {id:'choiceDocuments',name:'Documents',desc:'Open documents and presentations in a dedicated workspace.',group:'Create'},
    {id:'choiceGust',name:'Browser',desc:'Open your browser in a separate workspace.',group:'Explore'}
  ];
  var names = {start:'Home',checker:'Link checker',test:'Link tester',movies:'Movies & series',brook:'Brookwood',beam:'Chat',ai:'AI assistant',documents:'Documents'};
  var $ = function (id) { return document.getElementById(id); };
  function node(tag,cls,text) { var n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n; }
  function sidebar(title,cls) { var side=node('aside','context-sidebar '+(cls||''));side.setAttribute('aria-label',title);side.appendChild(node('h2','context-title',title));return side; }
  function linksSidebar(active) {
    var side=sidebar('Links');
    ['choiceChecker','choiceTest'].forEach(function(id){var t=tools.find(function(x){return x.id===id;}),b=node('button','context-button'+(id===active?' active':''));b.type='button';b.innerHTML=$(id).querySelector('svg').outerHTML+'<span>'+t.name+'</span>';if(id===active)b.setAttribute('aria-current','page');b.addEventListener('click',function(){openTool(id);});side.appendChild(b);});return side;
  }
  // Construct new workspace layouts around the tool logic's stable element IDs.
  var checker=$('container'),checkerStage=node('div','checker-workspace');
  var checkerHeader=node('header','checker-header');
  checkerHeader.append(checker.querySelector('.tool-page-title'),checker.querySelector('.tool-page-sub'));
  checkerHeader.querySelector('p').textContent='Browse and review links from a source post.';
  var checkerControls=node('section','checker-controls');
  checkerControls.setAttribute('aria-label','Source settings');
  var network=node('div','checker-control'),source=node('div','checker-control');
  network.append(node('label','checker-label','Network'),$('blockerBar'));
  network.firstChild.htmlFor='blockerTrigger';
  source.append(node('label','checker-label','Source post'),$('postBar'));
  source.firstChild.htmlFor='postTrigger';
  checkerControls.append(network,source);
  var results=node('section','checker-results');
  results.setAttribute('aria-labelledby','checkerResultsTitle');
  var resultsHeader=node('header','checker-results-header');
  var resultsTitle=node('h2','','Results');resultsTitle.id='checkerResultsTitle';
  resultsHeader.append(resultsTitle,$('footer'));
  var resultsBody=node('div','checker-results-body');
  $('liveHeader').setAttribute('role','status');
  $('listSearch').placeholder='Filter results';
  resultsBody.append($('liveHeader'),$('listBar'),$('list'),$('filteredWrap'),$('stateEmpty'),$('stateError'));
  results.append(resultsHeader,resultsBody);
  checkerStage.append(checkerHeader,checkerControls,results);
  checker.replaceChildren(checkerStage);
  var tester=$('testView'),testerFields=[$('testResult'),$('testProg'),$('testBatch')];
  function syncTesterResults(){
    $('testerEmpty').hidden=testerFields.some(function(el){return el.style.display!=='none';});
    $('testerClear').disabled=$('testBtn').disabled;
  }
  $('testerClear').addEventListener('click',function(){
    $('testInput').value='';
    $('testInput').focus();
  });
  var testerObserver=new MutationObserver(syncTesterResults);
  testerFields.forEach(function(el){testerObserver.observe(el,{attributes:true,attributeFilter:['style']});});
  testerObserver.observe($('testBtn'),{attributes:true,attributeFilter:['disabled']});
  syncTesterResults();
  function localSections(tabs,label,content,headerSelector){
    tabs.classList.add('workspace-section-nav');
    tabs.setAttribute('role','group');
    tabs.setAttribute('aria-label',label);
    var header=content.querySelector(headerSelector);
    if(header&&header.parentNode===content)header.after(tabs);else content.prepend(tabs);
    function sync(){
      tabs.querySelectorAll('button').forEach(function(button){
        button.setAttribute('aria-pressed',String(button.classList.contains('on')));
      });
    }
    new MutationObserver(sync).observe(tabs,{subtree:true,childList:true,attributes:true,attributeFilter:['class']});
    sync();
  }
  var movies=$('moviesView'),movieTabs=movies.querySelector('.mv-tabs'),movieContent=node('div','library-content');
  while(movies.firstChild)movieContent.appendChild(movies.firstChild);
  movies.appendChild(movieContent);
  localSections(movieTabs,'Movie and series categories',movieContent,'.games-head');
  var movieSearch=$('mvSearch');
  if(movieSearch)movieSearch.setAttribute('aria-label','Search movies and series');
  var school=$('brookView'),schoolTabs=$('brookTabs'),schoolContent=node('div','brook-content');
  while(school.firstChild)schoolContent.appendChild(school.firstChild);
  school.appendChild(schoolContent);
  localSections(schoolTabs,'School information sections',schoolContent,'.brook-bar');
  window.WTChatView.mount();
  // Keep the original action nodes, but replace their presentation and placement.
  var rail=oranges.createSurface({variant:'standard',density:'flush'});componentHandles.push(rail);var globalSide=rail.element;globalSide.className='workspace-sidebar';globalSide.id='workspaceSidebar';globalSide.setAttribute('role','complementary');globalSide.setAttribute('aria-label','Workspace navigation');globalSide.style.removeProperty('padding');globalSide.style.removeProperty('border-radius');
  var brandRow=node('header','nav-brand-row'),brand=node('div','nav-brand'),mark=node('span','nav-brand-mark');
  mark.innerHTML=WTIcon('brand');mark.setAttribute('aria-hidden','true');
  brand.append(mark,node('strong','nav-brand-text','Webtool'));
  var collapse=orangeIconButton({label:'Collapse sidebar',icon:'panel-left',variant:'ghost'},'nav-collapse');collapse.setAttribute('aria-controls','dock');
  brandRow.append(brand,collapse);globalSide.append(brandRow);
  var sideNav=$('dock');sideNav.className='dock workspace-nav';sideNav.setAttribute('aria-label','Workspaces');
  sideNav.querySelectorAll('.rail-brand,.dock-divider').forEach(function(n){n.remove();});
  var navigationGroups=[
    {name:'',ids:['choiceHome']},
    {name:'Workspace',ids:['choiceAI','choiceDocuments','choiceBeam']},
    {name:'Explore',ids:['choiceBrook','choiceMovies','choiceGust']},
    {name:'Utilities',ids:['choiceChecker','choiceTest']}
  ];
  navigationGroups.forEach(function(group){
    var section=node('div','nav-group');
    if(group.name){var caption=node('span','nav-group-label',group.name);caption.setAttribute('aria-hidden','true');section.append(caption);}
    group.ids.forEach(function(id){
      var item=$(id),label=id==='choiceHome'?'Home':tools.find(function(t){return t.id===id;}).name;
      var original=item;
      item=orangeButton({label:label,icon:routeIcons[id],variant:'ghost',onClick:function(){original.click();}},'dock-item nav-item');
      item.id=id;item.firstElementChild.classList.add('nav-icon');item.lastElementChild.classList.add('dk-lab','nav-label');
      item.setAttribute('aria-label',label);item.title=label;
      original.removeAttribute('id');original.remove();section.append(item);
    });
    sideNav.append(section);
  });
  globalSide.append(sideNav);
  var detailSlot=node('div','sidebar-detail nav-context');globalSide.append(detailSlot);
  document.body.append(globalSide);
  var mobileContext=node('div','mobile-context');$('workspace').prepend(mobileContext);
  var contextMedia=window.matchMedia('(max-width:640px)'),currentView='start';
  var contextViews={};
  var collapsed=false;
  try{collapsed=localStorage.getItem('wt-sidebar-collapsed')==='1';}catch(e){}
  function applySidebar(){
    var compact=collapsed&&!contextMedia.matches;
    document.body.classList.toggle('nav-collapsed',compact);
    collapse.setAttribute('aria-expanded',String(!compact));
    collapse.setAttribute('aria-label',compact?'Expand sidebar':'Collapse sidebar');
    collapse.title=compact?'Expand sidebar':'Collapse sidebar';
    Object.values(contextViews).forEach(function(side){side.hidden=true;});
    var context=contextViews[currentView],inside=!!context&&(contextMedia.matches||compact);
    mobileContext.hidden=!inside;
    detailSlot.hidden=!context||inside;
    if(context){context.hidden=false;(inside?mobileContext:detailSlot).append(context);}
  }
  collapse.addEventListener('click',function(){collapsed=!collapsed;try{localStorage.setItem('wt-sidebar-collapsed',collapsed?'1':'0');}catch(e){}applySidebar();});
  function syncSidebar(name){
    currentView=name;
    if(contextMedia.matches){if(sideNav.parentNode!==document.body)document.body.append(sideNav);}
    else if(sideNav.parentNode!==globalSide)globalSide.insertBefore(sideNav,detailSlot);
    sideNav.querySelectorAll('.dock-item').forEach(function(b){
      var active=b.id===({start:'choiceHome',checker:'choiceChecker',test:'choiceTest',movies:'choiceMovies',brook:'choiceBrook',beam:'choiceBeam',ai:'choiceAI',documents:'choiceDocuments'}[name]);
      b.classList.toggle('on',active);if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
    });
    applySidebar();
  }
  contextMedia.addEventListener('change',function(){syncSidebar(currentView);});
  function openTool(id){var button=$(id);if(button)button.click();}
  var launcher=$('toolGrid');
  var launchOrder=['choiceAI','choiceDocuments','choiceBeam','choiceBrook','choiceMovies','choiceGust','choiceChecker','choiceTest'];
  launchOrder.forEach(function(id){
    var t=tools.find(function(entry){return entry.id===id;});
    if(!t)return;
    var button=orangeButton({label:t.name,icon:routeIcons[id],variant:'ghost',onClick:function(){openTool(id);}},'tool-card home-app');
    button.dataset.tool=id;button.setAttribute('aria-label',t.name);
    button.firstElementChild.classList.add('home-app-icon');button.lastElementChild.classList.add('home-app-name');var description=node('span','home-app-description',t.desc);button.lastElementChild.append(description);
    launcher.append(button);
  });
  var oldSubmit=$('assistantForm').querySelector('button[type=submit]');
  var submit=orangeIconButton({label:'Continue to AI',icon:'arrow-up',variant:'primary',size:'large',type:'submit'},'primary-button home-prompt-submit');
  oldSubmit.replaceWith(submit);
  var homePrompt=$('assistantPrompt');
  function resizeHomePrompt(){homePrompt.style.height='auto';homePrompt.style.height=Math.min(homePrompt.scrollHeight,176)+'px';}
  homePrompt.addEventListener('input',resizeHomePrompt);
  homePrompt.addEventListener('keydown',function(e){if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();$('assistantForm').requestSubmit();}});
  $('assistantForm').addEventListener('submit',function(e){
    e.preventDefault();
    if(window.__wtAi){window.__wtAi.setCfg({on:1});window.__wtAi.open();var input=document.querySelector('.wt-in');if(input){input.value=$('assistantPrompt').value;input.dispatchEvent(new Event('input',{bubbles:true}));input.focus();}}
  });
  window.wtShellSync=function(name){
    $('workspaceName').textContent=names[name]||'Home'; document.body.dataset.view=name;
    syncSidebar(name);
    var workspace=$('workspace');workspace.scrollTop=0;
    // Focus the workspace after explicit navigation, without scrolling the rail.
    workspace.focus({preventScroll:true});
  };
  document.querySelectorAll('.dock-item').forEach(function(button){button.setAttribute('aria-label',button.querySelector('.dk-lab').textContent);});
  document.querySelectorAll('input,textarea,select').forEach(function(input){if(!input.hasAttribute('aria-label')&&!input.labels?.length&&input.placeholder)input.setAttribute('aria-label',input.placeholder);});
  document.addEventListener('keydown',function(e){
    if(e.key!=='Tab')return;
    var modal=Array.from(document.querySelectorAll('.beam-pwback:not([hidden]),.bm-fv:not([hidden])')).filter(function(n){return n.getBoundingClientRect().height>0;}).pop();
    if(!modal)return;
    var focusable=Array.from(modal.querySelectorAll('button:not(:disabled),input:not(:disabled),textarea:not(:disabled),select:not(:disabled),a[href],[tabindex="0"]')).filter(function(n){return n.getBoundingClientRect().height>0;});
    if(!focusable.length)return;
    var first=focusable[0],last=focusable[focusable.length-1];
    if(e.shiftKey&&(document.activeElement===first||!modal.contains(document.activeElement))){e.preventDefault();last.focus();}
    else if(!e.shiftKey&&(document.activeElement===last||!modal.contains(document.activeElement))){e.preventDefault();first.focus();}
  });
  window.WTOffice.mount();

  $('workspaceName').textContent='Home';document.body.dataset.view='start';syncSidebar('start');
  document.documentElement.removeAttribute('data-wt-boot');
  document.documentElement.setAttribute('data-wt-ready','');
  if(window.parent!==window)window.parent.postMessage({type:'wt-shell-ready'},'*');
})();
