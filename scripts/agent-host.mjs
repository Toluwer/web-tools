import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {randomBytes, timingSafeEqual} from 'node:crypto';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';

export async function createAgentHost({root = path.resolve('.webtool-agent'), token = randomBytes(32).toString('hex'), origins = ['https://toluwer.github.io'], port = 8766} = {}) {
  await fs.mkdir(root, {recursive: true}); root = await fs.realpath(root);
  const sessions = new Map(), receipts = new Map(), manifests = new Map();
  const allowed = origin => !origin || origins.includes(origin) || /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(origin);
  const validId = id => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(id);
  async function workspace(id) {if(!validId(id))throw Error('Invalid workspace id.');const dir=path.join(root,id);await fs.mkdir(dir,{recursive:true});const real=await fs.realpath(dir);if(!real.startsWith(root+path.sep))throw Error('Workspace leaves the runtime root.');return real;}
  async function target(dir, name, {directory = false} = {}) {
    if(typeof name!=='string'||!name||path.isAbsolute(name)||name.includes('\\')||name.split('/').some(p=>!p||p==='..'||p==='.'||['.git','node_modules'].includes(p)))throw Error('Invalid workspace path.');
    const result=path.resolve(dir,name);if(!result.startsWith(dir+path.sep))throw Error('Path leaves workspace.');
    const parent=directory?result:path.dirname(result);await fs.mkdir(parent,{recursive:true});const real=await fs.realpath(parent);if(real!==dir&&!real.startsWith(dir+path.sep))throw Error('Symlink leaves workspace.');
    try{const stat=await fs.lstat(result);if(stat.isSymbolicLink())throw Error('Symlink paths cannot be synchronized.');}catch(e){if(e.code!=='ENOENT')throw e;}
    return result;
  }
  async function snapshot(dir) {
    const files={};let size=0,count=0;
    async function visit(folder,prefix='') {
      for(const entry of await fs.readdir(folder,{withFileTypes:true})){
        if(['node_modules','.git','.venv','venv','__pycache__','.cache','dist','build'].includes(entry.name)||entry.isSymbolicLink())continue;
        const name=prefix+entry.name,full=path.join(folder,entry.name);
        if(entry.isDirectory()){await visit(full,name+'/');continue;}
        if(!entry.isFile())continue;const stat=await fs.stat(full);if(stat.size>1024*1024)continue;
        const bytes=await fs.readFile(full);if(bytes.includes(0))continue;
        if(++count>1000||(size+=bytes.length)>12*1024*1024)throw Error('Source snapshot exceeds 1000 files or 12 MB.');
        files[name]=bytes.toString('utf8');
      }
    }
    await visit(dir);return files;
  }
  function stop(session) {if(session.state!=='running')return;session.stopping=true;try{if(process.platform==='win32')session.child.kill();else process.kill(-session.child.pid,'SIGTERM');}catch{}const timer=setTimeout(()=>{try{if(process.platform==='win32')session.child.kill('SIGKILL');else process.kill(-session.child.pid,'SIGKILL');}catch{}},1000);timer.unref();}
  function status(session,offset=0) {const start=Math.max(session.startOffset,Number(offset)||0);return {id:session.id,state:session.state,exitCode:session.exitCode,signal:session.signal,output:session.output.slice(start-session.startOffset),offset:start,next:session.startOffset+session.output.length,truncated:start>Number(offset||0),command:session.command,workspaceId:session.workspaceId};}
  async function dispatch(route,a) {
    if(route==='/health')return {ready:true,version:1,capabilities:['shell','stdin','sessions','source-sync'],platform:process.platform};
    if(route==='/sync') {
      const dir=await workspace(a.workspaceId),entries=Object.entries(a.files||{});if(entries.length>1000)throw Error('Too many source files.');
      let bytes=0;const prepared=[];
      for(const [name,content] of entries){if(typeof content!=='string'||content.length>1024*1024||(bytes+=content.length)>12*1024*1024)throw Error('Source sync exceeds text limits.');prepared.push([await target(dir,name),content]);}
      const removed=[...new Set([...(a.removed||[]),...[...(manifests.get(a.workspaceId)||[])].filter(name=>!Object.hasOwn(a.files||{},name))])];
      for(const name of removed)await fs.rm(await target(dir,name),{force:true});
      for(const [filename,content] of prepared)await fs.writeFile(filename,content);
      manifests.set(a.workspaceId,new Set(entries.map(([name])=>name)));
      return {synced:true,files:entries.length};
    }
    if(route==='/snapshot'){const files=await snapshot(await workspace(a.workspaceId));manifests.set(a.workspaceId,new Set(Object.keys(files)));return {files};}
    if(route==='/command') {
      if(a.operationId&&receipts.has(a.operationId))return status(sessions.get(receipts.get(a.operationId)));
      if([...sessions.values()].filter(s=>s.state==='running').length>=4)throw Error('Four commands are already running. Wait or stop one.');
      if(typeof a.command!=='string'||!a.command.trim()||a.command.length>20000)throw Error('Supply a shell command below 20,000 characters.');
      const dir=await workspace(a.workspaceId),cwd=a.cwd?await target(dir,a.cwd,{directory:true}):dir;
      const session={id:randomBytes(12).toString('hex'),command:a.command,workspaceId:a.workspaceId,state:'running',output:'',startOffset:0};
      const child=spawn(a.command,{cwd,shell:true,stdio:['pipe','pipe','pipe'],detached:process.platform!=='win32',env:{...process.env,WEBTOOL_AGENT_TOKEN:undefined}});session.child=child;sessions.set(session.id,session);
      if(a.operationId){receipts.set(a.operationId,session.id);if(receipts.size>1000)receipts.delete(receipts.keys().next().value);}
      const append=chunk=>{session.output+=chunk.toString();if(session.output.length>128000){const removed=session.output.length-128000;session.output=session.output.slice(removed);session.startOffset+=removed;}};
      child.stdout.on('data',append);child.stderr.on('data',append);child.stdin.on('error',()=>{});
      const timer=setTimeout(()=>stop(session),Math.max(1000,Math.min(600000,Number(a.timeoutMs)||120000)));
      child.on('error',error=>{append(error.message);session.state='failed';session.exitCode=1;clearTimeout(timer);});
      child.on('close',(code,signal)=>{session.state=session.stopping?'stopped':code===0?'complete':'failed';session.exitCode=code;session.signal=signal;clearTimeout(timer);});
      return status(session);
    }
    const session=sessions.get(a.id);if(!session)throw Error('Command session not found. The local runtime may have restarted.');
    if(route==='/poll')return status(session,a.offset);
    if(route==='/input'){if(session.state!=='running')throw Error('That command has finished.');if(typeof a.input!=='string'||a.input.length>16000)throw Error('Input must be a string below 16,000 characters.');session.child.stdin.write(a.input);return status(session,a.offset);}
    if(route==='/stop'){stop(session);return status(session,a.offset);}
    throw Error('Unknown runtime route.');
  }
  const server=http.createServer(async(req,res)=>{
    const origin=req.headers.origin;
    res.setHeader('Vary','Origin');
    if(!allowed(origin)){res.writeHead(403).end('Origin denied');return;}
    if(origin)res.setHeader('Access-Control-Allow-Origin',origin);
    res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type');res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS');res.setHeader('Access-Control-Allow-Private-Network','true');res.setHeader('Cache-Control','no-store');
    if(req.method==='OPTIONS'){res.writeHead(204).end();return;}
    const supplied=Buffer.from(String(req.headers.authorization||'').replace(/^Bearer /,'')),expected=Buffer.from(token);
    if(supplied.length!==expected.length||!timingSafeEqual(supplied,expected)){res.writeHead(401).end('Runtime token required');return;}
    if(req.method!=='POST'){res.writeHead(405).end();return;}
    try{
      const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>16*1024*1024)throw Error('Request too large.');chunks.push(chunk);}
      const args=JSON.parse(Buffer.concat(chunks).toString()||'{}'),result=await dispatch(req.url,args);
      res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(result));
    }catch(e){res.writeHead(400,{'Content-Type':'application/json'}).end(JSON.stringify({error:e.message}));}
  });
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});
  return {server,token,port:server.address().port,close:async()=>{for(const s of sessions.values())stop(s);await new Promise(resolve=>server.close(resolve));}};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const host=await createAgentHost({root:process.env.WEBTOOL_AGENT_ROOT||path.resolve('.webtool-agent'),token:process.env.WEBTOOL_AGENT_TOKEN||undefined,origins:(process.env.WEBTOOL_AGENT_ORIGINS||'https://toluwer.github.io').split(',').map(s=>s.trim()),port:Number(process.env.WEBTOOL_AGENT_PORT)||8766});
  console.log('Local runtime: http://127.0.0.1:'+host.port+'\nConnection token: '+host.token+'\nCommands run with your local user permissions. Connect only to work you trust.');
  for(const event of ['SIGINT','SIGTERM'])process.on(event,()=>host.close().then(()=>process.exit()));
}
