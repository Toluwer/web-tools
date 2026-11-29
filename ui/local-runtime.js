(function () {
  'use strict';
  let connection = null;
  const sessions = new Map();
  async function request(route, body, signal) {
    if (!connection) throw Error('Connect your local runtime in Run settings to use shell commands. Browser JavaScript tools remain available.');
    const response = await fetch(connection.url + route, {method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+connection.token},body:JSON.stringify(body),signal:signal || AbortSignal.timeout(15000)});
    if(!response.ok){let data;try{data=await response.json();}catch{}throw Error(data?.error||'Local runtime error '+response.status+'. Check the connection token and allowed origin.');}
    return response.json();
  }
  async function connect(url,token) {
    const parsed=new URL(url);if(!['127.0.0.1','localhost'].includes(parsed.hostname)||parsed.protocol!=='http:'||parsed.username||parsed.password||parsed.pathname!=='/'||parsed.search||parsed.hash)throw Error('Use an http://127.0.0.1:port or http://localhost:port runtime URL.');
    if(!token?.trim())throw Error('Paste the connection token printed by npm run agent:host.');
    connection={url:parsed.origin,token:token.trim()};
    try{const health=await request('/health',{});dispatchEvent(new Event('wt:local-runtime'));return health;}catch(e){connection=null;throw e;}
  }
  async function sync(id,signal) {const p=await WTWorkspace.get(id);await request('/sync',{workspaceId:id,files:Object.fromEntries(Object.entries(p.files).map(([k,f])=>[k,f.content]))},signal);return p;}
  async function collect(session,result,signal) {
    if(result.state==='running')return result;
    const snapshot=await request('/snapshot',{workspaceId:session.workspaceId},signal),before=session.before,now=await WTWorkspace.get(session.workspaceId);
    if(now.revision!==before.revision)throw Error('Browser source changed while this command ran. Runtime files were retained; inspect the local project folder before synchronizing.');
    const edits=[...new Set([...Object.keys(before.files),...Object.keys(snapshot.files)])].filter(k=>before.files[k]?.content!==snapshot.files[k]).map(path=>({path,expectedVersion:before.files[path]?.version||0,...(snapshot.files[path]===undefined?{delete:true}:{content:snapshot.files[path]})}));
    if(edits.length>50)throw Error('Command changed more than 50 source files. Files remain in the local runtime folder; import them in smaller batches.');
    if(edits.length){const saved=await WTWorkspace.patch({id:session.workspaceId,expectedRevision:before.revision,edits},session.operationId+':collect');result.changed=saved.changed;result.revision=saved.revision;}else result.revision=now.revision;
    result.ok=result.state==='complete'&&result.exitCode===0;
    await WTWorkspace.verify(session.workspaceId,result.revision,{ok:result.ok,tests:[]});session.collected=true;session.signal?.removeEventListener('abort',session.abort);return result;
  }
  async function command(args,ctx) {
    const before=await sync(ctx.workspaceId,ctx.signal),result=await request('/command',{...args,workspaceId:ctx.workspaceId,operationId:ctx.operationId},ctx.signal);
    const session={...ctx,before};sessions.set(result.id,session);
    const abort=()=>request('/stop',{id:result.id}).catch(()=>{});session.abort=abort;ctx.signal?.addEventListener('abort',abort,{once:true});
    try{
      let current=result;
      for(let i=0;i<8&&current.state==='running';i++){await WTAgent.sleep(250,ctx.signal);current=await request('/poll',{id:result.id},ctx.signal);}
      return await collect(session,current,ctx.signal);
    }catch(e){abort();ctx.signal?.removeEventListener('abort',abort);throw e;}
  }
  async function poll(args,ctx) {const session=sessions.get(args.id);if(!session)throw Error('This command belongs to another page session. Inspect the local runtime before starting a new command.');let result=await request('/poll',args,ctx.signal);if(result.state==='running'){await WTAgent.sleep(1000,ctx.signal);result=await request('/poll',args,ctx.signal);}return session.collected?result:collect(session,result,ctx.signal);}
  const s={type:'string'},i={type:'integer'},obj=(properties,required=[])=>({type:'object',properties,required,additionalProperties:false});
  const definitions={
    run_command:{description:'Run an actual shell command on the explicitly connected local runtime. cwd is relative to this workspace. Uses local user permissions; no hosted runtime charge. Returns real output, exitCode or a running session id. Poll long jobs with command_status. Installs, Python, git and other tools depend on what is installed locally. Changes to text source are synchronized back after completion.',parameters:obj({command:s,cwd:s,timeoutMs:i},['command']),run:command},
    command_status:{description:'Read actual output/status from a local command session. offset optionally retrieves only new output. Synchronizes source changes after completion.',parameters:obj({id:s,offset:i},['id']),run:poll},
    command_input:{description:'Write exact stdin to a connected running command. Include a newline when needed.',parameters:obj({id:s,input:s,offset:i},['id','input']),run:(a,c)=>request('/input',a,c.signal)},
    command_stop:{description:'Stop a command and its process group on the connected local runtime.',parameters:obj({id:s},['id']),run:(a,c)=>request('/stop',a,c.signal)}
  };
  Object.assign(WTHarnessTools.definitions,definitions);
  window.WTLocalRuntime={connect,disconnect:()=>{for(const [id,s] of sessions)if(!s.collected)request('/stop',{id}).catch(()=>{});connection=null;dispatchEvent(new Event('wt:local-runtime'));},status:()=>connection?{connected:true,url:connection.url}: {connected:false},pending:runId=>[...sessions.values()].some(s=>s.runId===runId&&!s.collected),definitions};
})();
