const {chromium} = require('./browser.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const base = process.env.WEBTOOL_URL || 'http://127.0.0.1:8765';
fs.mkdirSync('artifacts/harness', {recursive: true});
(async () => {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'webtool-browser-host-'));
  const host=await (await import('./agent-host.mjs')).createAgentHost({root,port:0,token:'browser-fixture'}),hostUrl='http://127.0.0.1:'+host.port;
  const browser = await chromium.launch({channel: 'chrome', headless: true});
  try {
    const page = await browser.newPage({viewport: {width: 1440, height: 1000}}), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', r => r.request().url().startsWith(base + '/')||r.request().url().startsWith(hostUrl+'/') ? r.continue() : r.fulfill({status: 200, body: '{}', contentType: 'application/json'}));
    await page.goto(base + '/WebTool.html');
    await page.waitForFunction(() => window.WTHarnessUI && document.querySelector('.ai-taskbar'));
    const storage = await page.evaluate(async () => {
      const p = await WTWorkspace.create({title: 'Atomic source'}), id = p.id;
      await WTWorkspace.patch({id, edits: [{path: 'sum.js', content: 'module.exports=(a,b)=>a+b;', expectedVersion: 0}]}, 'first');
      const repeated = await WTWorkspace.patch({id, edits: [{path: 'sum.js', content: 'different', expectedVersion: 0}]}, 'first');
      let atomic = false;
      try { await WTWorkspace.patch({id, edits: [{path: 'new.txt', content: 'must not exist', expectedVersion: 0}, {path: 'sum.js', content: 'bad', expectedVersion: 0}]}); } catch {atomic = !(await WTWorkspace.get(id)).files['new.txt'];}
      await WTWorkspace.patch({id, edits: [{path: 'sum.js', expectedVersion: 1, replacements: [{oldText: 'a+b', newText: 'Number(a)+Number(b)'}]}]});
      let ambiguous = false;
      try { await WTWorkspace.patch({id, edits: [{path: 'sum.js', expectedVersion: 2, replacements: [{oldText: 'Number', newText: 'parseInt'}]}]}); } catch {ambiguous = true;}
      const search = await WTWorkspace.search({id, query: 'Number'}), diff = await WTWorkspace.diff({id, sinceRevision: 1});
      let traversal = false; try {await WTWorkspace.read({id, path: '../secret'});} catch {traversal = true;}
      await WTWorkspace.restore({id, revision: 1, expectedRevision: 2});
      const restored = await WTWorkspace.read({id, path: 'sum.js'});
      const zip = await JSZip.loadAsync(await WTWorkspace.exportZip(id));
      return {id, atomic, repeated: repeated.revision, ambiguous, search, diff, traversal, restored, zip: Object.keys(zip.files)};
    });
    assert.equal(storage.atomic, true); assert.equal(storage.repeated, 1); assert.equal(storage.ambiguous, true); assert.equal(storage.traversal, true);
    assert.equal(storage.search.matches[0].line, 1); assert.equal(storage.diff.changes.length, 1); assert.match(storage.restored.content, /a\+b/); assert.ok(storage.zip.includes('sum.js'));
    const execution = await page.evaluate(async id => {
      await WTWorkspace.patch({id, edits: [{path: 'sum.test.js', content: "const sum=require('./sum');test('adds numbers',()=>assert.equal(sum(2,3),5));test('handles negatives',()=>assert.equal(sum(-2,1),-1));", expectedVersion: 0}]});
      const good = await WTCodeRuntime.execute({id, mode: 'tests'});
      const isolation = await WTCodeRuntime.execute({id, code: "assert.equal(typeof document,'undefined');assert.equal(typeof localStorage,'undefined');await assert.rejects(()=>fetch('https://example.com'));let denied=false;try{await new Promise((res,rej)=>{let q=indexedDB.open('webtool-conversations');q.onerror=rej;q.onsuccess=res;});}catch{denied=true;}assert(denied);return 'isolated';"});
      const failed = await WTCodeRuntime.execute({id, code: "fs.writeFile('unsafe.txt','partial');throw Error('failed deliberately');"});
      const timeout = await WTCodeRuntime.execute({id, code: 'while(true){}', timeoutMs: 200});
      const stopped = new AbortController(); const job = WTCodeRuntime.execute({id, code: 'await new Promise(r=>setTimeout(r,10000));fs.writeFile("late.txt","no");'}, {signal: stopped.signal});setTimeout(()=>stopped.abort(),100);let cancelled=false;try{await job;}catch{cancelled=true;}
      return {good, isolation, failed, timeout, cancelled, partial: !!(await WTWorkspace.get(id)).files['unsafe.txt']};
    }, storage.id);
    assert.equal(execution.good.ok, true); assert.equal(execution.good.tests.length, 2); assert.equal(execution.isolation.value, 'isolated'); assert.equal(execution.failed.ok, false); assert.equal(execution.partial, false); assert.equal(execution.timeout.exitCode, 124); assert.equal(execution.cancelled, true);
    const receipt = await page.evaluate(async () => {
      const {id} = await WTWorkspace.create({title: 'Verification fixture'});
      const edits = [{path: 'main.js', content: 'module.exports = 42;', expectedVersion: 0}];
      await WTWorkspace.patch({id, edits});
      const calculation = await WTCodeRuntime.execute({id, code: 'return 1 + 1'});
      const afterCalculation = (await WTWorkspace.get(id)).verification;
      const failedCheck = await WTCodeRuntime.execute({id, code: "test('checks the project', () => assert.equal(require('./main'), 43));"});
      const afterFailure = (await WTWorkspace.get(id)).verification;
      await WTCodeRuntime.execute({id, entry: 'main.js'});
      const afterEntry = (await WTWorkspace.get(id)).verification;
      await WTCodeRuntime.execute({id, code: "fs.writeFile('generated.txt','source changed');test('runs an assertion', () => assert(true));"});
      return {calculation, afterCalculation, failedCheck, afterFailure, afterEntry, afterWrite: (await WTWorkspace.get(id)).verification};
    });
    assert.equal(receipt.calculation.ok, true);
    assert.equal(receipt.afterCalculation, null);
    assert.equal(receipt.failedCheck.ok, false);
    assert.equal(receipt.afterFailure.ok, false);
    assert.equal(receipt.afterEntry.ok, true);
    assert.equal(receipt.afterWrite, null);
    const repair = await page.evaluate(async () => {
      const p = await WTWorkspace.create({title: 'Repair fixture'}), id = p.id; let turn = 0, sawFailure = false;
      const calls = [
        ['update_plan', {steps: [{text: 'Implement and verify addition', status: 'in_progress'}]}],
        ['workspace_write', {path: 'add.js', content: 'module.exports=(a,b)=>a-b;', expectedVersion: 0}],
        ['workspace_write', {path: 'add.test.js', content: "const add=require('./add');test('addition',()=>assert.equal(add(2,3),5));", expectedVersion: 0}],
        ['run_tests', {}],
        ['workspace_patch', {edits: [{path: 'add.js', expectedVersion: 1, replacements: [{oldText: 'a-b', newText: 'a+b'}]}]}],
        ['run_tests', {}],
        ['update_plan', {steps: [{text: 'Implement and verify addition', status: 'completed'}]}]
      ];
      const r = await WTAgent.run('Implement addition and verify its behavior.', [], null, {system: () => '', workspaceId: id, definitions: () => Object.entries(WTHarnessTools.definitions).map(([name,d]) => ({function:{name,parameters:d.parameters}})), ask: async messages => {if(turn===4)sawFailure=messages.some(m=>m.role==='tool'&&m.content.includes('"ok":false'));const next=calls[turn++];return next?{tcs:[{id:'fix-'+turn,name:next[0],args:next[1]}],usage:{prompt_tokens:10,completion_tokens:5}}:{text:'Fixed and tested.'};}, tool: (name,args,c) => WTHarnessTools.definitions[name].run({...args,id:c.workspaceId}, c)});
      return {r,sawFailure,project: await WTWorkspace.get(id)};
    });
    assert.equal(repair.sawFailure, true); assert.equal(repair.project.verification.ok, true); assert.equal(repair.r.usage.requests, 8);
    const recovery = await page.evaluate(async () => {
      let writes = 0, initial = true;
      const deps = {system: () => '', ask: async messages => initial ? (initial=false,{tcs:[{id:'one',name:'write_one',args:{}},{id:'two',name:'write_two',args:{}}]}) : {text:'Resumed'}, tool: async () => ({saved: ++writes})};
      try {await WTAgent.run('Save two files.',[],(kind,data)=>{if(kind==='result'&&data.id==='one')WTAgent.cancel();},deps);}catch{}
      const id=WTAgent.current(), before=await WTAgent.load(id);
      const out=await WTAgent.run('',[],null,deps,id), after=await WTAgent.load(id);
      let missing = false;try{await WTAgent.run('',[],null,deps,'does-not-exist');}catch{missing=true;}
      const next=await WTAgent.run('Next job.',[],null,{system:()=>'',ask:async()=>({text:'Available'}),tool:async()=>({})});
      return {writes,before:before.pending.calls.map(c=>c.status),after:after.messages.filter(m=>m.role==='tool').map(m=>m.tool_call_id),out,missing,next};
    });
    assert.equal(recovery.writes, 2); assert.deepEqual(recovery.before, ['done','queued']); assert.deepEqual(recovery.after, ['one','two']); assert.equal(recovery.missing,true); assert.equal(recovery.next.text,'Available');
    const reused=await page.evaluate(async()=>{const p=await WTWorkspace.create({title:'Reused ids'});let turn=0;await WTAgent.run('Save revisions',[],null,{system:()=>'',ask:async()=>++turn<=2?{tcs:[{id:'provider-reused-id',name:'workspace_write',args:{path:'a.txt',content:'revision '+turn,expectedVersion:turn-1}}]}:{text:'Saved'},tool:(name,args,c)=>WTHarnessTools.definitions[name].run({...args,id:p.id},c)});return WTWorkspace.read({id:p.id,path:'a.txt'});});assert.equal(reused.content,'revision 2');
    const budget=await page.evaluate(async()=>{let step=0,executions=0;const deps={budget:{maxSteps:1},system:()=>'',ask:async()=>++step===1?{tcs:[{id:'a',name:'a',args:{}},{id:'b',name:'b',args:{}}]}:{text:'Done'},tool:async()=>({value:++executions})};try{await WTAgent.run('Budget fixture',[],null,deps);}catch{}const id=WTAgent.current(),paused=await WTAgent.load(id);await WTAgent.run('',[],null,deps,id);return {paused:paused.state,executions};});
    assert.equal(budget.paused,'paused');assert.equal(budget.executions,2);
    const guard=await page.evaluate(async()=>{const p=await WTWorkspace.create({title:'Guard'});let turn=0;const replies=[{tcs:[{id:'g1',name:'workspace_write',args:{path:'a.py',content:'print(1)',expectedVersion:0}}]},{tcs:[{id:'g2',name:'finish_task',args:{status:'completed',summary:'Pretend checked'}}]},{tcs:[{id:'g3',name:'finish_task',args:{status:'blocked',summary:'Python execution is unavailable; source is saved.'}}]},{text:'Source saved. Python execution is unavailable.'}];const out=await WTAgent.run('Write Python.',[],null,{system:()=>'',workspaceId:p.id,ask:async()=>replies[turn++],tool:(name,args,c)=>WTHarnessTools.definitions[name].run({...args,id:c.workspaceId},c)});const run=await WTAgent.load(out.runId);return {state:run.state,guarded:run.events.some(e=>e.name==='finish_task'&&e.status==='failed')};});
    assert.equal(guard.state,'blocked');assert.equal(guard.guarded,true);
    const multiple = await page.evaluate(async () => {
      const first = await WTWorkspace.create({title: 'First project'});
      const steps = [
        ['workspace_write', {path:'main.js', content:'module.exports=1;', expectedVersion:0}],
        ['workspace_create', {title:'Second project'}],
        ['workspace_write', {path:'main.js', content:'module.exports=2;', expectedVersion:0}],
        ['execute_javascript', {entry:'main.js'}],
        ['finish_task', {status:'completed', summary:'Both projects verified'}],
        ['workspace_select', {workspaceId:first.id}],
        ['execute_javascript', {entry:'main.js'}],
        ['finish_task', {status:'completed', summary:'Both saved entries ran successfully'}],
      ];
      let next = 0, switched = false;
      const out = await WTAgent.run('Build two projects.', [], null, {
        system: () => '',
        workspaceId: first.id,
        ask: async messages => {
          if (next === 2) switched = messages[0].content.includes('Second project') && !messages[0].content.includes('First project');
          const step = steps[next++];
          return step ? {tcs:[{id:'multi-'+next, name:step[0], args:step[1]}]} : {text:'Verified both projects.'};
        },
        tool: (name,args,ctx) => WTHarnessTools.definitions[name].run({...args,id:ctx.workspaceId},ctx)
      });
      const run = await WTAgent.load(out.runId);
      return {switched, run};
    });
    assert.equal(multiple.switched, true);
    assert.equal(multiple.run.state, 'complete');
    assert.equal(multiple.run.changedWorkspaces.length, 2);
    assert.equal(multiple.run.events[4].status, 'failed');
    assert.equal(multiple.run.events.at(-1).status, 'done');
    const protocol=await page.evaluate(async()=>{
      const original=window.fetch;const chunks=[{choices:[{delta:{role:'assistant',tool_calls:[{index:0,id:'signed',function:{name:'workspace_read',arguments:'{"pa'},extra_content:{google:{thought_signature:'opaque'}}}]}}]},{choices:[{delta:{tool_calls:[{index:0,function:{arguments:'th":"main.js"}'}}]},finish_reason:'tool_calls'}],usage:{prompt_tokens:14,completion_tokens:8}}];
      const payload=chunks.map(x=>'data: '+JSON.stringify(x)+'\r\n\r\n').join('')+'data: [DONE]\r\n\r\n';
      window.fetch=async()=>new Response(new ReadableStream({start(c){const bytes=new TextEncoder().encode(payload);for(let i=0;i<bytes.length;i+=7)c.enqueue(bytes.slice(i,i+7));c.close();}}),{headers:{'Content-Type':'text/event-stream'}});
      let r;try{r=await WTProvider.request({url:'https://fixture.example/chat',model:'fixture',messages:[],tools:[],plain:x=>x,signal:new AbortController().signal});}finally{window.fetch=original;}
      let executions=0,turn=0;await WTAgent.run('Malformed fixture',[],null,{system:()=>'',ask:async()=>++turn===1?{text:'{"tool":"workspace_write","args":',finishReason:'length'}:{text:'Recovered'},tool:async()=>{executions++;}});
      return {r,executions};
    });
    assert.equal(protocol.r.tcs[0].args.path,'main.js');assert.equal(protocol.r.message.tool_calls[0].extra_content.google.thought_signature,'opaque');assert.equal(protocol.r.usage.prompt_tokens,14);assert.equal(protocol.executions,0);
    const weatherProtocol = await page.evaluate(async () => {
      const original = window.fetch, requests = [];
      const data = rows => new Response(rows.map(row => 'data: '+JSON.stringify(row)+'\n\n').join(''), {headers:{'Content-Type':'text/event-stream'}});
      window.fetch = async (url, options) => {
        const body = JSON.parse(options.body);
        requests.push({stream:!!body.stream,native:!!body.tools});
        if (requests.length === 1) return data([{choices:[{delta:{tool_calls:[
          {id:'atl',function:{name:'weather',arguments:'{"location":"Atlanta"}'}},
          {id:'nyc',function:{name:'weather',arguments:'{"location":"New York"}'}}
        ]},finish_reason:'tool_calls'}]}]);
        if (requests.length === 2) return data([{choices:[{delta:{},finish_reason:'MALFORMED_FUNCTION_CALL'}]}]);
        if (requests.length === 3) return Response.json({choices:[{finish_reason:'MALFORMED_FUNCTION_CALL'}]});
        return Response.json({choices:[{message:{role:'assistant',content:'{"tool":"weather","args":{"location":"Atlanta"}}'}}]});
      };
      try {
        const opts = {url:'https://weather-fixture.example/chat',model:'fixture',messages:[],tools:[],plain:rows=>rows};
        const batch = await WTProvider.request(opts);
        const fallback = await WTProvider.request(opts);
        return {batch:batch.tcs.map(call=>[call.id,call.args.location]), fallback:JSON.parse(fallback.text), requests};
      } finally {window.fetch = original;}
    });
    assert.deepEqual(weatherProtocol.batch,[['atl','Atlanta'],['nyc','New York']]);
    assert.deepEqual(weatherProtocol.requests,[{stream:true,native:true},{stream:true,native:true},{stream:false,native:true},{stream:false,native:false}]);
    assert.equal(weatherProtocol.fallback.args.location,'Atlanta');
    const streamSettings = await page.evaluate(async () => {
      const original = window.fetch, flags = [];
      window.fetch = async (url, options) => {
        flags.push(JSON.parse(options.body).stream === true);
        return Response.json({choices:[{message:{role:'assistant',content:'OK'}}]});
      };
      try {
        const deps = {url:'https://stream-settings.example/chat', model:'fixture', messages:[], tools:[], plain:rows=>rows};
        for (const stream of [false,true,false]) await WTProvider.request({...deps,stream});
        return flags;
      } finally {window.fetch = original;}
    });
    assert.deepEqual(streamSettings,[false,true,false]);
    const local=await page.evaluate(async url=>{await WTLocalRuntime.connect(url,'browser-fixture');const p=await WTWorkspace.create({title:'Local integration'});await WTWorkspace.patch({id:p.id,edits:[{path:'main.js',content:"require('fs').writeFileSync('output.txt','generated locally');console.log(42)",expectedVersion:0}]});const result=await WTHarnessTools.definitions.run_command.run({command:'node main.js'},{workspaceId:p.id,operationId:'browser-command',runId:'local-fixture',signal:new AbortController().signal});const output=await WTWorkspace.read({id:p.id,path:'output.txt'});WTLocalRuntime.disconnect();return {result,output};},hostUrl);
    assert.equal(local.result.exitCode,0);assert.match(local.result.output,/42/);assert.equal(local.output.content,'generated locally');
    const compact=await page.evaluate(()=>{const signed={role:'assistant',tool_calls:[{id:'last',type:'function',function:{name:'read',arguments:'{}'},extra_content:{google:{thought_signature:'keep'}}}]};const r={messages:[{role:'system',content:'policy'},{role:'user',content:'goal'},...Array.from({length:20},(_,i)=>[{role:'assistant',content:'x'.repeat(1000)},{role:'user',content:'result '+i}]).flat(),signed,{role:'tool',tool_call_id:'last',content:'receipt'}],seedLength:2,prompt:'goal',events:[],plan:[]};const m=WTAgent.context(r,4000);return {length:JSON.stringify(m).length,signed:m.find(x=>x.tool_calls),last:m.at(-1)};});
    assert.ok(compact.length<6000);assert.equal(compact.signed.tool_calls[0].extra_content.google.thought_signature,'keep');assert.equal(compact.last.tool_call_id,'last');
    await page.reload();await page.waitForFunction(()=>document.querySelector('.ai-taskbar'));
    assert.equal((await page.evaluate(id=>WTWorkspace.read({id,path:'sum.js'}),storage.id)).content,'module.exports=(a,b)=>a+b;');
    await page.locator('#choiceAI').click();await page.getByRole('button',{name:'Run settings',exact:true}).click();assert.equal(await page.getByRole('dialog',{name:'Run settings'}).count(),1);await page.locator('.harness-dialog').getByRole('button',{name:'Close',exact:true}).click();
    await page.evaluate(()=>WTHarnessUI.files());await page.locator('.harness-dialog').waitFor();await page.screenshot({path:'artifacts/harness/files-desktop.png'});await page.locator('.harness-dialog').getByRole('button',{name:'Close',exact:true}).click();
    await page.evaluate(()=>WTHarnessUI.newChat());await page.locator('.wt-in').fill('Check the source and repair the failing test.');await page.screenshot({path:'artifacts/harness/chat-desktop.png'});
    const first=await page.evaluate(()=>WTConversation.active());await page.evaluate(async()=>{await WTConversation.save([{r:'u',x:'Keep this conversation',ts:1}]);await WTHarnessUI.newChat();});assert.notEqual(await page.evaluate(()=>WTConversation.active()),first);await page.evaluate(id=>WTHarnessUI.switchChat(id),first);assert.equal(await page.evaluate(()=>window.__wtAi.hist().at(-1).x),'Keep this conversation');
    const saved = await page.evaluate(async () => {
      const original = WTConversation.active();
      const {id:workspaceId} = await WTWorkspace.create({title:'Resume project'});
      try {
        await WTAgent.run('Finish the saved project.', [], null, {
          system:()=>'', conversationId:original, workspaceId,
          ask:async()=>{throw Error('Paused fixture');},
          tool:async()=>({})
        });
      } catch {}
      const id = WTAgent.current();
      await WTHarnessUI.newChat();
      return {id,original,workspaceId,other:WTConversation.active()};
    });
    const endpoint = base + '/resume-fixture';
    await page.route(endpoint, r => r.fulfill({json:{choices:[{message:{role:'assistant',content:'Resume fixture finished.'}}]}}));
    await page.evaluate(url=>__wtAi.setCfg({on:1,prov:'own',url,m:'fixture'}),endpoint);
    await page.locator('.wt-in').fill('Keep this unsent draft.');
    await page.evaluate(id=>window.WTResumeRun(id),saved.id);
    const resumed = await page.evaluate(async ({id,original,other})=>({
      active:WTConversation.active(), workspace:localStorage.getItem('webtool-active-workspace'),
      run:await WTAgent.load(id), originalHistory:await WTConversation.load(original),
      otherHistory:await WTConversation.load(other),
    }),saved);
    assert.equal(resumed.active,saved.original);
    assert.equal(resumed.workspace,saved.workspaceId);
    assert.equal(resumed.run.state,'complete');
    assert.deepEqual(resumed.originalHistory.map(m=>m.x),['Keep this conversation','Resume fixture finished.']);
    assert.deepEqual(resumed.otherHistory,[]);
    assert.equal(await page.locator('.wt-in').inputValue(),'Keep this unsent draft.');
    await page.setViewportSize({width:390,height:844});await page.screenshot({path:'artifacts/harness/chat-mobile.png'});assert.equal(await page.locator('#aiWorkspace').evaluate(e=>e.scrollWidth<=e.clientWidth+2),true);
    assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:true,checks:['atomic file edits','version conflicts','rollback and ZIP','actual JS tests','isolation','timeouts and stop','repair loop','pending batch resume','budgets','per-project verification and switching','stream parsing, settings and signatures','context retention','reload persistence','conversations and resume routing','responsive UI']}));
  } finally {await browser.close();await host.close();fs.rmSync(root,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
