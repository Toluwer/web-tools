const {chromium}=require('./browser.cjs'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const output=path.resolve(process.env.UI_OUTPUT||'artifacts/ui');fs.mkdirSync(output,{recursive:true});
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  const context=await browser.newContext({viewport:{width:1440,height:960}});
  await context.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:8765/')?r.continue():r.fulfill({status:200,contentType:'application/json',body:'{}'}));
  await context.addInitScript(()=>{window.__WT_CHAT_TEST__=true;});
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:8765/WebTool.html');
  await page.locator('#choiceBeam').click();
  await page.locator('#beamIntro').waitFor({state:'visible'});
  assert.equal(await page.locator('.chat-entry-layout').count(),1);
  await page.screenshot({path:path.join(output,'chat-redesign-login.png')});
  await page.locator('#beamModeBtn').click();
  assert.equal(await page.locator('#beamEnterBtn').textContent(),'Create account');
  await page.screenshot({path:path.join(output,'chat-redesign-register.png')});
  const now=Date.now(),messages=[
    {i:'one',w:'Alex',x:'Did you get a chance to review the project notes?',ts:now-600000},
    {i:'two',w:'Morgan',x:'Yes, the layout is much easier to follow now.',ts:now-540000,rx:{'👍':['Alex']}},
    {i:'three',w:'Taylor',m:1,x:'I updated the introduction and fixed the spacing.',ts:now-480000,r:{w:'Morgan',x:'Yes, the layout is much easier to follow now.'}},
    {i:'four',w:'Alex',x:'Here is the file for the next review.',ts:now-420000,f:{n:'Project notes.txt',s:18432,e:'txt',u:['https://example.com/notes.txt']}},
    {i:'five',w:'Morgan',x:'The example code is ready:\n\n```js\nconst ready = true;\n```',ts:now-360000},
    {i:'six',w:'Taylor',m:1,x:'Thanks! I’ll check it.',ts:now-300000},
    {i:'dm',w:'Alex',x:'Can we discuss the outline?',dm:'Alex~Taylor',to:'Taylor',ts:now-200000}
  ];
  await page.evaluate(p=>__wtChatTest.preview(p),{v:2,name:'Taylor',rev:1,wg:0,log:messages});
  await page.locator('#beamLive').waitFor({state:'visible'});
  assert.equal(await page.locator('#beamLog .chat-message').count(),6);
  assert.equal(await page.locator('#beamLog .bm-quote').count(),1);
  assert.equal(await page.locator('#beamLog .bm-file').count(),1);
  assert.equal(await page.locator('#beamLog .bm-rxchip').count(),1);
  assert.equal(await page.locator('#beamTabs .bm-tab').count(),2);
  assert.equal(await page.locator('#beamLive .composer-upload').count(),0,'No legacy duplicate upload button');
  await page.locator('#beamLog').evaluate(n=>n.scrollTop=0);
  await page.mouse.move(0,0);
  await page.screenshot({path:path.join(output,'chat-redesign-conversation.png')});
  await page.locator('[data-i="one"]').hover();
  await page.locator('[data-i="one"]').getByRole('button',{name:'Reply',exact:true}).click();
  await page.locator('#beamReplyBar').waitFor({state:'visible'});
  assert.match(await page.locator('#beamReplyTxt').textContent(),/Alex/);
  await page.locator('#beamMsg').fill('I have a few suggestions.');
  await page.screenshot({path:path.join(output,'chat-redesign-reply.png')});
  await page.locator('#beamReplyX').click();
  await page.locator('#beamMsg').fill('');
  await page.locator('#beamSearchBtn').click();await page.locator('#beamSearchIn').fill('project notes');
  await page.screenshot({path:path.join(output,'chat-redesign-search.png')});
  await page.locator('#beamSearchX').click();
  await page.locator('#beamDrawerBtn').click();await page.locator('#beamDrawer').waitFor({state:'visible'});
  await page.screenshot({path:path.join(output,'chat-redesign-details.png')});
  await page.locator('#beamDrawerX').click();
  await page.locator('[data-i="one"]').hover();await page.locator('[data-i="one"]').getByRole('button',{name:'More message actions'}).click();
  await page.locator('.bm-menu').waitFor({state:'visible'});
  await page.screenshot({path:path.join(output,'chat-redesign-menu.png')});
  await page.keyboard.press('Escape');
  await page.locator('#beamTabs').getByRole('button',{name:'Alex',exact:true}).click();
  assert.equal(await page.locator('#chatRoomTitle').textContent(),'Alex');
  assert.equal(await page.locator('#beamLog .chat-message').count(),1);
  await page.locator('#beamTabs').getByRole('button',{name:'General',exact:true}).click();
  await page.setViewportSize({width:390,height:844});
  assert.equal(await page.locator('.chat-timeline').evaluate(n=>n.scrollWidth<=n.clientWidth+2),true);
  assert.equal(await page.locator('#beamMsg').isVisible(),true);
  await page.locator('#beamLog').evaluate(n=>n.scrollTop=n.scrollHeight);
  await page.mouse.move(0,0);
  await page.screenshot({path:path.join(output,'chat-redesign-mobile.png')});
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({passed:true,checked:'login, registration, real message renderer, replies, reactions, file cards, search, room details, menu, direct threads, mobile'}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
