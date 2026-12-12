import {readFileSync} from 'node:fs';
import {writeGenerated} from './write-generated.mjs';
import {fileURLToPath} from 'node:url';
const root=new URL('../',import.meta.url);
const read=p=>readFileSync(new URL(p,root),'utf8');
const write=(p,s)=>writeGenerated(fileURLToPath(new URL(p,root)),s);
const script=s=>'<script>\n'+s.replace(/<\/script/gi,'<\\/script')+'\n</script>\n';
const block=(name,body)=>'<!-- '+name+':start -->\n'+body+'<!-- '+name+':end -->\n';
const clean=html=>html.replace(/<!-- oranges-(?:preview|controls|dynamic|browser|interface):start -->[\s\S]*?<!-- oranges-(?:preview|controls|dynamic|browser|interface):end -->\s*/g,'').replace(/<style id="oranges-preview-style">[\s\S]*?<\/style>\s*/g,'');
const lib=script(read('ui/vendor/oranges.js'));
for(const file of ['WebTool.html','GUST.html','loader.html','ui/browser-loader.html']){
  let html=clean(read(file));
  html=html.replace(/(<meta name="theme-color" content=")[^"]*(")/g,'$1#F5EFE4$2');
  if(file==='WebTool.html'){
    if(!html.includes('<!-- webtool-shell:start -->'))throw Error('Oranges shell anchor missing');
    const css='<style id="oranges-interface-design">\n'+read('ui/oranges-interface.css')+'\n</style>\n';
    html=html.replace('</head>',()=>block('oranges-interface',css+lib)+'</head>');
    const mainEnd=html.indexOf('</main>');
    if(mainEnd<0)throw Error('Oranges control mount anchor missing');
    html=html.slice(0,mainEnd)+'</main>\n'+block('oranges-controls',script(read('ui/oranges-controls.js')))+html.slice(mainEnd+7);
    html=html.replace(/<\/body>\s*<\/html>\s*$/,()=>block('oranges-dynamic',script(read('ui/oranges-dynamic.js')))+'</body>\n</html>\n');
  }else if(file==='GUST.html'){
    const css='<style id="oranges-browser-design">\n'+read('ui/oranges-browser.css')+'\n</style>\n';
    html=html.replace('</head>',()=>block('oranges-browser',css+lib+script(read('ui/oranges-browser.js')))+'</head>');
  }
  write(file,html);
}
