import {readFileSync} from 'node:fs';
import {writeGenerated} from './write-generated.mjs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const read=p=>readFileSync(path.join(root,p),'utf8').replace(/\r\n/g,'\n');
const write=(p,text)=>writeGenerated(path.join(root,p),text.replace(/\r\n/g,'\n'));
const loading=read('ui/loading.css');
const cleanOranges=html=>html.replace(/<!-- oranges-(preview|controls|dynamic|browser|interface):start -->[\s\S]*?<!-- oranges-\1:end -->\s*/g,'').replace(/<style id="oranges-preview-style">[\s\S]*?<\/style>\s*/g,'');
let html=cleanOranges(read('WebTool.html'));
html=html.replace(/<!-- generation-engine:start -->[\s\S]*?<!-- generation-engine:end -->\s*/,'');
const style='<style id="webtool-design">\n'+read('ui/webtool.css')+'\n'+read('ui/content-preview.css')+'\n'+read('ui/home.css')+'\n'+read('ui/navigation.css')+'\n'+read('ui/chat.css')+'\n'+read('ui/checker.css')+'\n'+read('ui/brookwood.css')+'\n'+read('ui/tester.css')+'\n</style>';
html=html.replace(/<style(?: id="webtool-design")?>[\s\S]*?<\/style>/,style);
html=html.replace(/<meta name="theme-color" content="[^"]*">/,'<meta name="theme-color" content="#F5EFE4">');
html=html.replace('<title>·</title>','<title>Webtool</title>');
html=html.replace(/<script id="webtool-boot">[\s\S]*?<\/script>\s*/,'');
html=html.replace('</title>','</title>\n<script id="webtool-boot">document.documentElement.setAttribute("data-wt-boot","");document.addEventListener("DOMContentLoaded",function(){document.documentElement.removeAttribute("data-wt-boot");},{once:true});</script>');
const composerStart=html.indexOf('  function cmAttach(ta) {');
const composerEnd=html.indexOf('  function aiToolRun(name, args) {',composerStart);
if(composerStart<0||composerEnd<0)throw Error('Composer anchors missing');
html=html.slice(0,composerStart)+read('ui/native-composer.js').trimEnd()+'\n\n'+html.slice(composerEnd);
if(!html.includes('id="workspace"')) {
  const brand='<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 8l5 17 6-13 6 13 5-17"/><path d="M13 7h6"/></svg>';
  html=html.replace(/<body>/,`<body>
  <a class="skip-link" href="#workspace">Skip to workspace</a>
  <header class="app-header">
    <div class="app-breadcrumb"><strong>Webtool</strong><span class="sep" aria-hidden="true">/</span><span id="workspaceName">Home</span></div>
  </header>
  <main class="workspace" id="workspace" tabindex="-1">`);
  html=html.replace('<nav class="dock" id="dock" aria-label="Tools">','</main>\n  <nav class="dock" id="dock" aria-label="Tools">\n    <a class="rail-brand" href="#workspace" title="Webtool home" aria-label="Webtool home" onclick="document.getElementById(\'choiceHome\').click(); return false;">'+brand+'</a>');
  html=html.replace(/\s*<span class="dock-thumb"[^>]*><\/span>/,'');
  html=html.replace('<div class="blocker-bar" id="blockerBar">','<h1 class="tool-page-title">Link checker</h1><p class="tool-page-sub">Available links from the latest IXL Study posts, all in one place.</p>\n    <div class="blocker-bar" id="blockerBar">');
  html=html.replace('<div class="test-body">','<p class="tool-page-sub">Check an address before you open it. Paste multiple links to check them together.</p>\n    <div class="test-body">');
  html=html.replace('<span class="dk-lab">Check links</span>','<span class="dk-lab">Link checker</span>').replace('<span class="dk-lab">Test</span>','<span class="dk-lab">Link tester</span>').replace('<span class="dk-lab">School</span>','<span class="dk-lab">Brookwood Hub</span>');
  // Replace the obsolete horizontal draggable dock behavior, rather than adapting it.
  const navStart=html.indexOf('  /* ---- v86: the white pill dock.');
  const navEnd=html.indexOf('  var catOverrides',navStart);
  if(navStart<0||navEnd<0)throw Error('Navigation replacement anchors missing');
  html=html.slice(0,navStart)+`  var DOCK_FOR = { start: "choiceHome", checker: "choiceChecker", movies: "choiceMovies", test: "choiceTest", brook: "choiceBrook", beam: "choiceBeam" };
  function dockSetActive(name) {
    document.querySelectorAll(".dock-item").forEach(function(button) {
      var active=button.id===DOCK_FOR[name];
      button.classList.toggle("on",active);
      if(active)button.setAttribute("aria-current","page");else button.removeAttribute("aria-current");
    });
    if(window.wtShellSync)window.wtShellSync(name);
  }
\n`+html.slice(navEnd);
  html=html.replace('meta.setAttribute("content", "#141311")','meta.setAttribute("content", "#F5EFE4")');
}
html=html.replace(/<div class="app-actions">\s*<button[^>]*\bid="openFinder"[^>]*>[\s\S]*?<\/button>\s*<\/div>/g,'');
html=html.replace(/<dialog[^>]*\bid="toolFinder"[^>]*>[\s\S]*?<\/dialog>/g,'');
const homePattern=/<(?:section|div)\b[^>]*\bid="startScreen"[^>]*>[\s\S]*?(?=<div class="games" id="moviesView")/;
if(!homePattern.test(html))throw Error('Home workspace boundaries missing');
html=html.replace(homePattern,()=>read('ui/home.html').trimEnd()+'\n  ');
const moviesPattern=/<div class="games" id="moviesView"[^>]*>[\s\S]*?(?=<div class="container" id="container")/;
if(!moviesPattern.test(html))throw Error('Media workspace boundaries missing');
html=html.replace(moviesPattern,()=>read('ui/movies.html').trimEnd()+'\n  ');
const testerPattern=/<(?:div|section)\b[^>]*\bid="testView"[^>]*>[\s\S]*?(?=<(?:div|section)\b[^>]*\bid="brookView")/;
if(!testerPattern.test(html))throw Error('Link tester workspace boundaries missing');
html=html.replace(testerPattern,()=>read('ui/tester.html').trimEnd()+'\n  ');
const brookPattern=/<(?:section|div)\b[^>]*\bid="brookView"[^>]*>[\s\S]*?(?=<(?:section|div)\b[^>]*\bid="beamView")/;
if(!brookPattern.test(html))throw Error('Brookwood workspace boundaries missing');
html=html.replace(brookPattern,()=>read('ui/brookwood.html').trimEnd()+'\n  ');
const brookStart=html.indexOf('  function renderToday() {');
const oldBrookStart=html.indexOf('  var bkMonth = null, bkSelectedDay = "";');
const brookEnd=html.indexOf('  function renderSports() {',brookStart);
if(brookStart<0||brookEnd<0)throw Error('Brookwood renderer boundaries missing');
html=html.slice(0,oldBrookStart>=0?oldBrookStart:brookStart)+read('ui/brookwood.js').trimEnd()+'\n\n'+html.slice(brookEnd);
html=html.replace(/Brookwood Hub/g,'Brookwood');
html=html.replace('  function bkStart() {','  function bkStart() {');
if(!html.includes('addEventListener("input", bkSearchRender)'))html=html.replace('  function bkStart() {','  function bkStart() {\n    $("bkSearch").addEventListener("input", bkSearchRender);\n    $("bkSearch").addEventListener("keydown", function(e){if(e.key==="Escape"){this.value="";bkSearchRender();}});');
html=html.replace('    renderFoot();\n    renderUpd();','    renderFoot();\n    renderUpd();\n    bkSearchRender();');
html=html.replace(/    bkSearchRender\(\);\n    bkSearchRender\(\);/g,'    bkSearchRender();');
html=html.replace('Live from brookwoodhs.gcpsk12.org and gcpsk12.org · pulled fresh every time you open this','Sources: Brookwood High School and GCPS. Last successful refresh is shown above.');
html=html.replace('      renderToday();\n      return;\n    }\n    if (Date.now() - state.ts > FRESH_MS && !fetching) fetchAll();','      renderToday();\n    }\n    if (Date.now() - state.ts > FRESH_MS && !fetching) fetchAll();');

const chatPattern=/<(?:div|section)\b[^>]*\bid="beamView"[^>]*>[\s\S]*?(?=\n\s*<\/main>)/;
if(!chatPattern.test(html))throw Error('Chat workspace boundaries missing');
html=html.replace(chatPattern,()=>read('ui/chat.html').trimEnd()+'\n');
const renderStart=html.indexOf('  function appendActs(row, e) {');
const renderEnd=html.indexOf('  function msgRow(e) {',renderStart);
if(renderStart<0||renderEnd<0)throw Error('Chat renderer boundaries missing');
html=html.slice(0,renderStart)+read('ui/chat-render.js').trimEnd()+'\n'+html.slice(renderEnd);
const tabsStart=html.indexOf('  function renderTabs() {');
const tabsEnd=html.indexOf('  function rebuildDmTabs() {',tabsStart);
if(tabsStart<0||tabsEnd<0)throw Error('Chat thread renderer boundaries missing');
html=html.slice(0,tabsStart)+read('ui/chat-threads.js').trimEnd()+'\n'+html.slice(tabsEnd);
const settingsStart=html.indexOf('  function aiSettingsBuild() {');
const settingsEnd=html.indexOf('  function aiApplyCfg() {',settingsStart);
if(settingsStart<0||settingsEnd<0)throw Error('Assistant settings boundaries missing');
html=html.slice(0,settingsStart)+read('ui/assistant-settings.js').trimEnd()+'\n'+html.slice(settingsEnd);
const assistantStart=html.indexOf('  function aiBuild() {');
const assistantEnd=html.indexOf('  AI_TOOLS.create_document.run = function(args)',assistantStart);
if(assistantStart<0||assistantEnd<0)throw Error('Assistant view boundaries missing');
let assistantPrefix=html.slice(0,assistantStart).replace(/  var aiSendControl;\n$/,'');
html=assistantPrefix+read('ui/assistant-view.js').trimEnd()+'\n'+html.slice(assistantEnd);
const shell='<!-- webtool-shell:start -->\n<script>\n'+read('ui/chat-view.js')+'\n'+read('ui/shell.js')+'\n</script>\n<!-- webtool-shell:end -->';
html=html.replace(/\s*<!-- webtool-shell:start -->[\s\S]*?<!-- webtool-shell:end -->\s*/,'\n');
// The upstream file closes body before its final scripts. Initialize only after
// all application scripts have been parsed.
html=html.replace(/\n<\/body>\s*/g,'\n');
const end=html.lastIndexOf('</html>');
html=html.slice(0,end).trimEnd()+'\n\n'+shell+'\n</body>\n</html>\n';
html=html.replace('["input", "focus", "click", "scroll", "cut", "paste"].forEach','["input", "focus", "click", "scroll", "cut", "paste", "cm:sync"].forEach');
html=html.replace(/((aiIn|V\.msg)\.value = "";)(?! \2\.dispatchEvent)/g,(_,assignment,input)=>assignment+' '+input+'.dispatchEvent(new Event("cm:sync"));');
let browserLoader=read('ui/browser-loader.html').replace(/<style>[\s\S]*?<\/style>/,'<style>\n'+loading+'\n</style>').replace('<title>&middot;</title>','<title>Webtool browser</title>').replace('content="#F5EFE4"','content="#F5EFE4"').replace(/<link[^>]+fonts\.(?:googleapis|gstatic)[^>]+>\n?/g,'');
write('ui/browser-loader.html',browserLoader);
// Escape literal script end tags because this HTML is carried inside a script.
const loaderLiteral=JSON.stringify(browserLoader).replace(/<\//g,'<\\/');
html=html.replace(/(function gustShellHtml\(routes\)\s*\{\s*return )("(?:[^"\\]|\\.)*")(?=\.replace)/,(_,prefix)=>prefix+loaderLiteral);
write('WebTool.html',html);
let browser=cleanOranges(read('GUST.html'));
// Declare encoding before the vendored parser's Unicode tables, including when
// a static host omits the HTTP charset header.
browser=browser.replace(/<head>\s*(?=<meta name="viewport")/g,'<head>\n<meta charset="UTF-8">\n');
browser=browser.replace(/<head>\s*(?:<meta charset="UTF-8">\s*)?/,'<head>\n<meta charset="UTF-8">\n');
browser=browser.replace(/<style(?: id="webtool-browser-design")?>[\s\S]*?<\/style>/,'<style id="webtool-browser-design">\n'+read('ui/browser.css')+'\n</style>');
if(!browser.includes('class="browser-intro"')) {
  const begin=browser.indexOf('<div class="nt-brand"');
  const end=browser.indexOf('<div class="nt-search">',begin);
  if(begin<0||end<0)throw Error('Browser start page anchors missing');
  browser=browser.slice(0,begin)+'<div class="nt-brand">Browse the web</div><p class="browser-intro">A new tab. Wherever you want to go.</p>\n'+browser.slice(end);
  browser=browser.replace(/id="gustCredit"\s+style="[^"]*"/,'id="gustCredit" style="position:absolute;bottom:22px;right:24px;z-index:4;color:var(--tx3);font:10px var(--ui);display:flex;gap:5px;align-items:center;pointer-events:none;"');
}
browser=browser.replace('style="position:relative; height:100%; display:flex; flex-direction:row;"','class="browser-settings-layout"');
browser=browser.replace('style="width:200px; min-width:200px; height:100%; background:rgba(13,15,18,0.7); border-right:1px solid var(--bd); display:flex; flex-direction:column; padding:24px 0; backdrop-filter:blur(8px); overflow:hidden; min-height:0;"','class="browser-settings-sidebar"');
browser=browser.replace('style="flex:1; overflow-y:auto; padding:40px 48px; display:flex; flex-direction:column; gap:32px;"','class="browser-settings-content"');
write('GUST.html',browser);
let loader=read('loader.html');
loader=loader.replace(/<style>[\s\S]*?<\/style>/,'<style>\n'+loading+'\n#frame{display:block;visibility:hidden;background:#F5EFE4}#frame[data-ready]{visibility:visible}\nhtml,body{background:#F5EFE4}\n</style>').replace('<title>·</title>','<title>Webtool</title>').replace(/<link[^>]+fonts\.(?:googleapis|gstatic)[^>]+>\n?/g,'');
loader=loader.replace('content="#F5EFE4"','content="#F5EFE4"');
loader=loader.replace('<div id="fail"><div><b>All routes failed</b>every host unreachable</div></div>','<div id="fail"><div><b>Unable to load Webtool</b><span>The available hosts could not be reached. Check your connection, then try again.</span><br><button id="retry" type="button">Try again</button></div></div>');
if(!loader.includes('getElementById("retry").addEventListener'))loader=loader.replace('  ladder();','  document.getElementById("retry").addEventListener("click", ladder);\n  ladder();');
write('loader.html',loader);
await import('./upgrade-workspaces.mjs?build='+Date.now());
await import('./upgrade-wisps.mjs?build='+Date.now());
await import('./upgrade-generation.mjs?build='+Date.now());

await import('./upgrade-oranges.mjs?build='+Date.now());
console.log('Built Webtool with the Oranges frontend.');
