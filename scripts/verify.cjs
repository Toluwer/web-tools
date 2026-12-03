const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const {spawn} = require('node:child_process');
const names = process.argv.slice(2);
const checks = names.length ? names : ['chat-ui','ui','ui-states','workspaces','expansion','generation','chat-sync','harness'];
const types = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.jpg':'image/jpeg','.png':'image/png'};
const root = path.resolve(__dirname,'..');
const server = http.createServer((req,res) => {
  let filename;
  try {filename = path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));} catch {res.writeHead(400).end();return;}
  if(!filename.startsWith(root+path.sep)){res.writeHead(403).end();return;}
  fs.stat(filename,(error,stat)=>{if(error||!stat.isFile()){res.writeHead(404).end();return;}res.setHeader('Content-Type',types[path.extname(filename)]||'application/octet-stream');fs.createReadStream(filename).pipe(res);});
});
(async()=>{
  if(!process.env.WEBTOOL_URL)await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(8765,'127.0.0.1',resolve);});
  try {for(const name of checks){if(!/^[a-z-]+$/.test(name))throw Error('Invalid check name');const code=await new Promise((resolve,reject)=>{const child=spawn(process.execPath,[path.join(__dirname,'check-'+name+'.cjs')],{stdio:'inherit',env:process.env});child.on('error',reject);child.on('exit',resolve);});if(code!==0)throw Error(name+' checks failed ('+code+')');}}
  finally {server.close();}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
