import {build} from 'esbuild';
import fs from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {writeGenerated} from './write-generated.mjs';

const root=new URL('../',import.meta.url);
const index=new URL('WebTool.html',root);
const read=name=>fs.readFile(new URL(name,root),'utf8');
const [source,css,chat]=await Promise.all([read('WebTool.html'),read('ui/assistant/view.css'),read('ui/chat-sync-bridge.js')]);
const bundle=await build({
  entryPoints:[fileURLToPath(new URL('ui/assistant/view.ts',root))],
  bundle:true,write:false,format:'iife',target:'es2022',legalComments:'none'
});
const encode=text=>text.replace(/<\/script/gi,'<\\/script');
let html=source
  .replace(/<!-- assistant-app:start -->[\s\S]*?<!-- assistant-app:end -->\s*/,'')
  .replace(/<style id="assistant-design">[\s\S]*?<\/style>\s*/g,'')
  .replace(/\n+  \/\* chat integration:start \*\/[\s\S]*?\/\* chat integration:end \*\/\n/,'\n');
const chatEnd='\n})();\n</script>\n\n<dialog class="command-dialog"';
if(!html.includes(chatEnd)||!html.includes('<!-- webtool-shell:start -->'))throw Error('Webtool integration anchors are missing.');
const share='  window.WTShareOffice = function(record){if(!record)throw Error("File not found.");if(state!=="live"&&state!=="relay"){showView("beam");throw Error("Connect to Chat, then choose Send to chat again.");}return sendFile(new File([record.blob],record.name,{type:record.blob.type}));};';
html=html.replace(chatEnd,()=>'  /* chat integration:start */\n'+encode(chat)+'\n'+share+'\n  /* chat integration:end */\n'+chatEnd);
html=html.replace('</head>',()=>'<style id="assistant-design">\n'+css+'</style>\n</head>');
html=html.replace('<!-- webtool-shell:start -->',()=>'<!-- assistant-app:start -->\n<script>\n'+encode(bundle.outputFiles[0].text)+'</script>\n<!-- assistant-app:end -->\n<!-- webtool-shell:start -->');
writeGenerated(index,html);
