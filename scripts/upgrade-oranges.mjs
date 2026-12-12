import {readFileSync} from 'node:fs';
import {writeGenerated} from './write-generated.mjs';
import {fileURLToPath} from 'node:url';
const root=new URL('../',import.meta.url);
const read=p=>readFileSync(new URL(p,root),'utf8');
const write=(p,s)=>writeGenerated(fileURLToPath(new URL(p,root)),s);
const palette={
  '#111111':'#F5EFE4','#0d0d0d':'#F5EFE4','#171717':'#F5EFE4','#181818':'#FBF6ED',
  '#212121':'#FBF6ED','#242424':'#EAE1D3','#292929':'#EEE4D5','#2d2d2d':'#EEE4D5','#2e2e2e':'#EEE4D5','#2f2f2f':'#EEE4D5',
  '#363636':'#DED5C7','#383838':'#DED5C7','#393939':'#DED5C7','#3a3a3a':'#DED5C7','#3b3b3b':'#DED5C7','#404040':'#DED5C7',
  '#434343':'#887460','#444':'#887460','#464646':'#887460','#484848':'#887460','#4a4a4a':'#887460','#555':'#887460',
  '#f4f4f4':'#362D24','#f3f3f3':'#362D24','#e5e5e5':'#362D24','#e7e7e7':'#362D24','#ededed':'#362D24','#ececec':'#362D24',
  '#aaa':'#675848','#b5b5b5':'#675848','#b8b8b8':'#675848','#999':'#675848','#969696':'#675848','#a8a8a8':'#675848','#8e8e8e':'#675848','#777':'#675848','#747474':'#675848','#888':'#675848',
  '#3b82f6':'#A84F20','#5794f7':'#96441B','#3275df':'#803916','#4d8df7':'#96441B','#8fb8ff':'#97421D','#202c40':'#F0DCC6','#202b3e':'#F0DCC6','#25354b':'#F0DCC6','#49617b':'#F0DCC6','#091426':'#FFF7EC',
  '#9bc9ae':'#38664D','#213128':'#E4EDDF','#385243':'#9DB6A1','#eea19b':'#9D352C','#efaaa4':'#9D352C','#251b1b':'#F7E4DD','#472727':'#F7E4DD','#d9bd8d':'#815A22','#302a21':'#F3E5C8',
  '#181818e8':'#FBF6EDe8','#181818b0':'#FBF6EDb0','#212121f0':'#FBF6EDf0','#111c':'#F5EFE4cc','#3b82f655':'#A84F2055'
};
function recolor(css){
  return css.replace(/#[0-9a-f]{3,8}\b/gi,c=>palette[c.toLowerCase()]||c)
    .replace(/color-scheme\s*:\s*dark\b/gi,'color-scheme:light')
    .replace(/\bInter\s*,/g,'"DM Sans",');
}
const extra="\n:root{color-scheme:light;--control-radius:8px;--panel-radius:12px;--radius:12px;--radius-sm:5px;--control-height:36px;--control-compact:28px;--control-touch:44px;--control-bg:#EAE1D3;--control-hover:#EEE4D5;--control-pressed:#E4D5C1;--control-border:#DED5C7;--control-border-active:#887460;--bg:#F5EFE4;--surface:#FBF6ED;--surface-2:#EAE1D3;--ink:#362D24;--ink-soft:#675848;--accent:#A84F20;--accent-soft:#F0DCC6;--action-ink:#FFF7EC;--ui-font:\"DM Sans\",system-ui,sans-serif}\nhtml,body{background:var(--bg);color:var(--ink)}\n.workspace-sidebar,body>.workspace-nav{background:#FBF6ED}\n.workspace-nav .nav-item[data-ui-button]{justify-content:flex-start;gap:12px;border-radius:8px;min-height:36px;color:#675848}\n.workspace-nav .nav-item[data-ui-button].on{background:#F0DCC6;color:#833D1A}\n.workspace-nav .nav-item.on::before{display:none}\n.nav-brand-mark{background:#F0DCC6;color:#97421D}\n.nav-collapsed .workspace-nav .nav-item[data-ui-button]{justify-content:center}\n.nav-collapsed .workspace-nav .nav-item .nav-label{display:none}\n.home-launchpad{width:min(100%,720px);gap:24px}\n.home-heading h1{font-size:26px;letter-spacing:0}\n.home-prompt{background:#FBF6ED;border-radius:12px}\n.home-app[data-ui-button]{display:flex;flex-direction:column;justify-content:center;gap:10px;white-space:normal;min-height:100px;padding:12px 8px;border-radius:12px;background:#FBF6ED;border:1px solid #DED5C7;color:#362D24}\n.home-app[data-ui-button]:hover{background:#EEE4D5;color:#362D24}\n.home-app[data-ui-button] .home-app-icon{width:36px;height:36px;display:grid!important;place-items:center;background:#F0DCC6;color:#97421D;border-radius:8px}\n.home-app[data-ui-button] .home-app-name{font-size:13px;text-align:center}\n.home-prompt-submit[data-ui-button]{background:#A84F20;color:#FFF7EC;border-radius:8px}\n.home-prompt-submit[data-ui-button]:hover{background:#96441B}\n.primary-button,.t-btn{color:#FFF7EC}\n@media(max-width:640px){body>.workspace-nav .nav-item[data-ui-button]{justify-content:center}body>.workspace-nav .nav-item .nav-label{display:none}}\n@media(max-width:480px){.home-app[data-ui-button]{min-height:88px;padding:8px 2px}.home-app[data-ui-button] .home-app-name{font-size:12px}}\n";

const controls=read('ui/oranges-controls.js');
const dynamic=read('ui/oranges-dynamic.js');
const lib=read('ui/vendor/oranges.js').replace(/<\/script/gi,'<\\/script');
for(const file of ['WebTool.html','GUST.html','loader.html','ui/browser-loader.html']){
  let html=read(file);
  html=html.replace(/<!-- oranges-preview:start -->[\s\S]*?<!-- oranges-preview:end -->\s*/g,'');
  html=html.replace(/<!-- oranges-controls:start -->[\s\S]*?<!-- oranges-controls:end -->\s*/g,'');
  html=html.replace(/<!-- oranges-dynamic:start -->[\s\S]*?<!-- oranges-dynamic:end -->\s*/g,'');
  const headEnd=html.indexOf('</head>');
  if(headEnd<0)throw Error('Missing document head in '+file);
  let head=html.slice(0,headEnd);
  head=head.replace(/<style id="oranges-preview-style">[\s\S]*?<\/style>/g,'');
  head=head.replace(/<style(?:\s+id="(?:webtool-design|webtool-browser-design|office-design|generation-design)")?>[\s\S]*?<\/style>/g,recolor);
  if(file==='WebTool.html')head+='<style id="oranges-preview-style">'+extra+'</style>\n';
  html=head+html.slice(headEnd);
  html=html.replace(/(<meta name="theme-color" content=")[^"]*(")/g,'$1#F5EFE4$2');
  if(file==='WebTool.html'){
    const marker='<!-- webtool-shell:start -->';
    if(!html.includes(marker))throw Error('Oranges shell anchor missing');
    html=html.replace('</head>',()=> '<!-- oranges-preview:start -->\n<script>'+lib+'</script>\n<!-- oranges-preview:end -->\n</head>');
    const mainEnd=html.indexOf('</main>');
    if(mainEnd<0)throw Error('Oranges control mount anchor missing');
    html=html.slice(0,mainEnd)+'</main>\n<!-- oranges-controls:start -->\n<script>'+controls+'</script>\n<!-- oranges-controls:end -->\n'+html.slice(mainEnd+7);
    html=html.replace(/<\/body>\s*<\/html>\s*$/,()=> '<!-- oranges-dynamic:start -->\n<script>'+dynamic+'</script>\n<!-- oranges-dynamic:end -->\n</body>\n</html>\n');
  }
  write(file,html);
}
