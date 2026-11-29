import {createAgentHost} from './agent-host.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
const root=await fs.mkdtemp(path.join(os.tmpdir(),'webtool-host-'));
const host=await createAgentHost({root,port:0,token:'fixture-token'}),url='http://127.0.0.1:'+host.port;
const post=async(route,args,extra={})=>{const r=await fetch(url+route,{method:'POST',headers:{Authorization:'Bearer fixture-token','Content-Type':'application/json',Origin:'http://127.0.0.1:8765',...extra},body:JSON.stringify(args)});return {status:r.status,data:r.headers.get('content-type')?.includes('json')?await r.json():await r.text()};};
const wait=async id=>{for(let i=0;i<60;i++){const r=await post('/poll',{id});if(r.data.state!=='running')return r.data;await new Promise(r=>setTimeout(r,50));}throw Error('Command did not finish');};
try{
  assert.equal((await post('/health',{})).data.ready,true);
  assert.equal((await post('/health',{},{Authorization:'Bearer wrong'})).status,401);
  assert.equal((await post('/health',{},{Origin:'https://hostile.example'})).status,403);
  assert.equal((await post('/sync',{workspaceId:'../outside',files:{}})).status,400);
  assert.equal((await post('/sync',{workspaceId:'fixture',files:{'../outside':'x'}})).status,400);
  await post('/sync',{workspaceId:'fixture',files:{'main.js':'console.log(21*2);'}});
  const first=await post('/command',{workspaceId:'fixture',command:'node main.js',operationId:'run:one'}),again=await post('/command',{workspaceId:'fixture',command:'echo should-not-run',operationId:'run:one'});
  assert.equal(first.data.id,again.data.id);const completed=await wait(first.data.id);assert.equal(completed.exitCode,0);assert.match(completed.output,/42/);
  const write=await post('/command',{workspaceId:'fixture',command:`node -e "require('fs').writeFileSync('result.txt','actual output')"`});await wait(write.data.id);assert.equal((await post('/snapshot',{workspaceId:'fixture'})).data.files['result.txt'],'actual output');
  const stdin=await post('/command',{workspaceId:'fixture',command:`node -e "process.stdin.once('data',d=>{console.log(d.toString().trim());process.exit()})"`});await post('/input',{id:stdin.data.id,input:'hello\n'});assert.match((await wait(stdin.data.id)).output,/hello/);
  const hanging=await post('/command',{workspaceId:'fixture',command:`node -e "setInterval(()=>{},1000)"`});await post('/stop',{id:hanging.data.id});assert.equal((await wait(hanging.data.id)).state,'stopped');
  const fail=await post('/command',{workspaceId:'fixture',command:`node -e "process.exit(7)"`});assert.equal((await wait(fail.data.id)).exitCode,7);
  await fs.symlink(os.tmpdir(),path.join(root,'fixture','escape'));assert.equal((await post('/sync',{workspaceId:'fixture',files:{'escape/x':'no'}})).status,400);
  console.log(JSON.stringify({passed:true,checks:['loopback token authentication','origin restriction','path validation','real shell output','idempotent start','file snapshot','stdin','process cancellation','exit codes','symlink rejection']}));
}finally{await host.close();await fs.rm(root,{recursive:true,force:true});}
