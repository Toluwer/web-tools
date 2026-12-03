/* Navigation, tool finder, and keyboard behavior for the new presentation shell. */
(function () {
  'use strict';
  const iconMap={choiceHome:'home',choiceChecker:'checker',choiceTest:'test',choiceMovies:'movies',choiceBrook:'school',choiceBeam:'chat',choiceGust:'browser'};
  Object.keys(iconMap).forEach(function(id){var b=document.getElementById(id);b.querySelector('svg').outerHTML=WTIcon(iconMap[id]);});
  [['choiceAI','AI assistant','ai'],['choiceDocuments','Documents','documents']].forEach(function(item){var b=document.createElement('button');b.id=item[0];b.type='button';b.className='dock-item';b.innerHTML=WTIcon(item[2])+'<span class="dk-lab">'+item[1]+'</span>';document.getElementById('dock').appendChild(b);b.addEventListener('click',function(){if(item[0]==='choiceAI')window.__wtAi.open();else window.showView('documents');});});
  [['beamSearchBtn','search'],['beamDrawerBtn','menu'],['beamCloudIc','cloud']].forEach(function(item){var b=document.getElementById(item[0]);if(b)b.innerHTML=WTIcon(item[1]);});
  var tools = [
    {id:'choiceChecker',name:'Link checker',desc:'Find available links from the latest posts.',group:'Links'},
    {id:'choiceTest',name:'Link tester',desc:'Check one address or a whole list of links.',group:'Links'},
    {id:'choiceMovies',name:'Movies & series',desc:'Find something to watch. Pick up where you left off.',group:'Explore'},
    {id:'choiceBrook',name:'Brookwood Hub',desc:'Your day, events, news, and school schedule.',group:'Explore'},
    {id:'choiceBeam',name:'Chat',desc:'Stay in touch, share files, and start a conversation.',group:'Connect'},
    {id:'choiceAI',name:'AI assistant',desc:'Create, research, write, and work with your files.',group:'Create'},
    {id:'choiceDocuments',name:'Documents',desc:'Open documents and presentations in a dedicated workspace.',group:'Create'},
    {id:'choiceGust',name:'Browser',desc:'Open your browser in a separate workspace.',group:'Explore'}
  ];
  var names = {start:'All tools',checker:'Link checker',test:'Link tester',movies:'Movies & series',brook:'Brookwood Hub',beam:'Chat',ai:'AI assistant',documents:'Documents'};
  var $ = function (id) { return document.getElementById(id); };
  function node(tag,cls,text) { var n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n; }
  function sidebar(title,cls) { var side=node('aside','context-sidebar '+(cls||''));side.setAttribute('aria-label',title);side.appendChild(node('h2','context-title',title));return side; }
  function linksSidebar(active) {
    var side=sidebar('Links');
    ['choiceChecker','choiceTest'].forEach(function(id){var t=tools.find(function(x){return x.id===id;}),b=node('button','context-button'+(id===active?' active':''));b.type='button';b.innerHTML=$(id).querySelector('svg').outerHTML+'<span>'+t.name+'</span>';if(id===active)b.setAttribute('aria-current','page');b.addEventListener('click',function(){openTool(id);});side.appendChild(b);});return side;
  }
  // Construct new workspace layouts around the tool logic's stable element IDs.
  var checker=$('container'), checkerSide=linksSidebar('choiceChecker'),checkerStage=node('div','tool-stage'),checkerInner=node('div','tool-stage-inner');
  checkerSide.appendChild(node('div','context-label','Network'));
  checkerSide.appendChild($('blockerBar'));
  checkerSide.appendChild(node('div','context-label','Source'));
  checkerSide.appendChild($('postBar'));
  var checkerNote=node('p','context-note');checkerNote.innerHTML='<strong>Ready when you are.</strong>Choose a post to scan its links. Filter the results or copy the available addresses together.';checkerSide.appendChild(checkerNote);
  while(checker.firstChild)checkerInner.appendChild(checker.firstChild);
  checkerStage.appendChild(checkerInner);checker.append(checkerSide,checkerStage);
  var tester=$('testView'),testSide=linksSidebar('choiceTest'),testStage=node('div','tool-stage'),testInner=node('div','tool-stage-inner');
  var testNote=node('p','context-note');testNote.innerHTML='<strong>One link or a whole list.</strong>Paste addresses separated by spaces or new lines. Press Ctrl + Enter to start checking.';testSide.appendChild(testNote);
  while(tester.firstChild)testInner.appendChild(tester.firstChild);
  testStage.appendChild(testInner);tester.append(testSide,testStage);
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
  var intro=$('beamIntro'),introLayout=node('div','chat-intro'),chatWelcome=node('header','chat-welcome');
  chatWelcome.append(node('h2','','Chat'),node('p','','Sign in or choose the available account option.'));
  introLayout.append(chatWelcome,intro.querySelector('.beam-card'));intro.appendChild(introLayout);
  var chatInput=$('beamMsg'),chatRow=chatInput?.closest('.beam-chatrow'),chatLog=document.querySelector('.beam-log'),chatReply=document.querySelector('.beam-reply');
  if(chatInput)chatInput.setAttribute('aria-label','Message');
  if(chatLog){chatLog.setAttribute('role','log');chatLog.setAttribute('aria-label','Messages');chatLog.setAttribute('aria-live','off');}
  if(chatRow){
    chatRow.setAttribute('role','group');chatRow.setAttribute('aria-label','Message composer');
    if(chatReply&&chatReply.parentNode===chatRow.parentNode){
      var composer=node('div','chat-composer');
      chatRow.before(composer);
      composer.append(chatReply,chatRow);
    }else chatRow.classList.add('chat-composer-standalone');
  }
  if(chatReply){chatReply.setAttribute('role','group');chatReply.setAttribute('aria-label','Reply context');}
  var chatSearch=$('beamSearchBtn'),chatDrawer=$('beamDrawerBtn');
  if(chatSearch)chatSearch.setAttribute('aria-label','Search messages');
  if(chatDrawer)chatDrawer.setAttribute('aria-label','Chat details');
  // Reuse the original navigation buttons in both responsive layouts.
  var globalSide=node('aside','workspace-sidebar');globalSide.id='workspaceSidebar';globalSide.setAttribute('aria-label','Workspace navigation');
  globalSide.innerHTML='<div class="sidebar-heading"><strong>Webtool</strong><button type="button" id="sidebarFinder" aria-label="Find a tool"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="10" cy="10" r="6.5"/><path d="m15 15 6 6"/></svg></button></div><div class="sidebar-section-title">Workspace</div>';
  var sideNav=$('dock');
  sideNav.setAttribute('aria-label','Workspaces');
  sideNav.querySelectorAll('.rail-brand,.dock-divider').forEach(function(n){n.remove();});
  globalSide.appendChild(sideNav);
  var detailSlot=node('div','sidebar-detail');globalSide.appendChild(detailSlot);
  document.body.appendChild(globalSide);
  var mobileContext=node('div','mobile-context');$('workspace').prepend(mobileContext);
  var contextMedia=window.matchMedia('(max-width:640px)'),currentView='start';
  var contextViews={checker:checkerSide,test:testSide};
  Object.keys(contextViews).forEach(function(key){var side=contextViews[key];side.querySelectorAll('.context-title,.context-button,.context-note').forEach(function(n){n.remove();});side.remove();});
  function syncSidebar(name){
    currentView=name;
    (contextMedia.matches?document.body:globalSide).insertBefore(sideNav,contextMedia.matches?null:detailSlot);
    sideNav.querySelectorAll('.dock-item').forEach(function(b){var active=b.id===({start:'choiceHome',checker:'choiceChecker',test:'choiceTest',movies:'choiceMovies',brook:'choiceBrook',beam:'choiceBeam',ai:'choiceAI',documents:'choiceDocuments'}[name]);b.classList.toggle('on',active);if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
    Object.values(contextViews).forEach(function(side){side.hidden=true;});
    mobileContext.hidden=!contextViews[name]||!contextViews[name].children.length;
    if(contextViews[name]){contextViews[name].hidden=false;(contextMedia.matches?mobileContext:detailSlot).appendChild(contextViews[name]);}
  }
  contextMedia.addEventListener('change',function(){syncSidebar(currentView);});
  var dialog = $('toolFinder'), finderInput = $('finderInput'), finderList = $('finderList');
  var lastFocus = null, finderNavigated = false;
  ['openFinder','sidebarFinder'].forEach(function(id){$(id).setAttribute('aria-haspopup','dialog');$(id).setAttribute('aria-controls','toolFinder');$(id).setAttribute('aria-expanded','false');});
  function openTool(id) { var button=$(id); if (button) button.click(); }
  function searchTools(query) {
    var q=query.toLowerCase().trim();
    return tools.filter(function(t){return (t.name+' '+t.desc+' '+t.group).toLowerCase().indexOf(q)!==-1;});
  }
  function icon(id) { var svg=$(id).querySelector('svg'); return svg ? svg.outerHTML : ''; }
  var grid=$('toolGrid'),groups=new Map(),homeSearch=$('homeSearch'),clearSearch=$('homeClearSearch'),homeCount=$('homeResultCount');
  ['Create','Connect','Explore','Links'].forEach(function(name){
    var section=node('section','tool-group home-directory-group');
    var heading=node('h3','home-group-heading',name);
    heading.id='tool-group-'+name.toLowerCase();
    section.setAttribute('aria-labelledby',heading.id);
    var list=node('div','home-group-rows');
    section.append(heading,list);grid.appendChild(section);
    groups.set(name,{section:section,list:list});
  });
  tools.forEach(function(t){
    var button=node('button','tool-card home-tool-row');button.type='button';button.dataset.tool=t.id;
    var glyph=node('span','home-tool-symbol');glyph.setAttribute('aria-hidden','true');glyph.innerHTML=icon(t.id);
    var copy=node('span','home-tool-copy');copy.append(node('span','home-tool-title',t.name),node('span','home-tool-caption',t.desc));
    var arrow=node('span','home-tool-next');arrow.setAttribute('aria-hidden','true');arrow.innerHTML='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>';
    button.append(glyph,copy,arrow);
    button.addEventListener('click',function(){openTool(t.id);});groups.get(t.group).list.append(button);
  });
  function filterHome(){
    var ids=searchTools(homeSearch.value).map(function(t){return t.id;});
    grid.querySelectorAll('[data-tool]').forEach(function(b){b.hidden=!ids.includes(b.dataset.tool);});
    groups.forEach(function(group){group.section.hidden=!group.list.querySelector('.tool-card:not([hidden])');});
    $('homeNoResults').hidden=ids.length>0;
    clearSearch.hidden=!homeSearch.value;
    homeCount.textContent=ids.length===tools.length?tools.length+' tools':ids.length+' of '+tools.length+' tools';
  }
  homeSearch.addEventListener('input',filterHome);
  clearSearch.addEventListener('click',function(){homeSearch.value='';filterHome();homeSearch.focus();});
  filterHome();
  var homePrompt=$('assistantPrompt');
  function resizeHomePrompt(){homePrompt.style.height='auto';homePrompt.style.height=Math.min(homePrompt.scrollHeight,176)+'px';}
  homePrompt.addEventListener('input',resizeHomePrompt);
  homePrompt.addEventListener('keydown',function(e){if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();$('assistantForm').requestSubmit();}});
  function renderFinder() {
    finderList.textContent='';
    searchTools(finderInput.value).forEach(function(t) {
      var button=document.createElement('button'); button.type='button';
      button.innerHTML=icon(t.id)+'<span>'+t.name+'<small>'+t.desc+'</small></span>';
      button.addEventListener('click',function(){closeFinder(true);openTool(t.id);}); finderList.appendChild(button);
    });
    if (!finderList.children.length) { var empty=document.createElement('p'); empty.className='command-empty'; empty.setAttribute('role','status'); empty.textContent='No tools match that search. Try a different name.'; finderList.appendChild(empty); }
  }
  function syncFinderState() {
    ['openFinder','sidebarFinder'].forEach(function(id){$(id).setAttribute('aria-expanded',String(dialog.open));});
  }
  function openFinder(event) {
    if(dialog.open)return;
    lastFocus=event&&event.currentTarget instanceof HTMLElement?event.currentTarget:document.activeElement;
    finderNavigated=false;
    finderInput.value='';
    renderFinder();
    dialog.showModal();
    syncFinderState();
    finderInput.focus();
  }
  function restoreFinderFocus() {
    if(!finderNavigated&&lastFocus&&lastFocus.isConnected)lastFocus.focus({preventScroll:true});
  }
  function closeFinder(navigate) {
    if(!dialog.open)return;
    finderNavigated=!!navigate;
    dialog.close();
    syncFinderState();
    restoreFinderFocus();
  }
  $('openFinder').addEventListener('click',openFinder);
  $('sidebarFinder').addEventListener('click',openFinder);
  $('finderClose').addEventListener('click',function(){closeFinder(false);});
  dialog.addEventListener('keydown',function(e){
    if(e.key!=='Escape'||!dialog.open)return;
    e.preventDefault();
    e.stopPropagation();
    closeFinder(false);
  },true);
  dialog.addEventListener('cancel',function(e){e.preventDefault();closeFinder(false);});
  dialog.addEventListener('close',function(){if(!dialog.open){syncFinderState();restoreFinderFocus();}});
  dialog.addEventListener('click',function(e){if(e.target===dialog){var r=dialog.getBoundingClientRect(); if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeFinder(false);}});
  finderInput.addEventListener('input',renderFinder);
  finderInput.addEventListener('keydown',function(e){if(e.key==='ArrowDown'){var b=finderList.querySelector('button');if(b){e.preventDefault();b.focus();}} if(e.key==='Enter'){var first=finderList.querySelector('button');if(first){e.preventDefault();first.click();}}});
  finderList.addEventListener('keydown',function(e){
    var items=Array.from(finderList.querySelectorAll('button')),i=items.indexOf(document.activeElement);
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault(); var next=i+(e.key==='ArrowDown'?1:-1);if(next<0)finderInput.focus();else items[Math.min(items.length-1,next)].focus();}
  });
  document.addEventListener('keydown',function(e){if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();if(dialog.open)closeFinder(false);else openFinder();}});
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
    if(e.key!=='Tab'||dialog.open)return;
    var modal=Array.from(document.querySelectorAll('.beam-pwback:not([hidden]),.bm-fv:not([hidden])')).filter(function(n){return n.getBoundingClientRect().height>0;}).pop();
    if(!modal)return;
    var focusable=Array.from(modal.querySelectorAll('button:not(:disabled),input:not(:disabled),textarea:not(:disabled),select:not(:disabled),a[href],[tabindex="0"]')).filter(function(n){return n.getBoundingClientRect().height>0;});
    if(!focusable.length)return;
    var first=focusable[0],last=focusable[focusable.length-1];
    if(e.shiftKey&&(document.activeElement===first||!modal.contains(document.activeElement))){e.preventDefault();last.focus();}
    else if(!e.shiftKey&&(document.activeElement===last||!modal.contains(document.activeElement))){e.preventDefault();first.focus();}
  });
  window.WTOffice.mount();

  $('workspaceName').textContent='All tools';document.body.dataset.view='start';syncSidebar('start');
})();
