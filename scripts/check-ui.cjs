/* Run with a local server at WEBTOOL_URL (default port 8765) and Playwright installed. */
const {chromium}=require('./browser.cjs');
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const base=process.env.WEBTOOL_URL||'http://127.0.0.1:8765';
const output=path.resolve(process.env.UI_OUTPUT||'artifacts/ui');
fs.mkdirSync(output,{recursive:true});
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  const page=await browser.newPage({viewport:{width:1440,height:960}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'/WebTool.html');
  await page.locator('.tool-card').first().waitFor();
  assert.equal(await page.locator('.tool-card').count(),8);
  assert.equal(await page.locator('html[data-wt-ready]').count(),1);
  assert.equal(await page.locator('html[data-wt-boot]').count(),0);
  assert.equal(await page.locator('#startScreen .home-apps .home-app').count(),8);
  assert.equal(await page.locator('#startScreen .home-app-description').count(),8);
  assert.equal(await page.locator('#startScreen .home-directory').count(),1);
  assert.equal(await page.locator('#oranges-interface-design').count(),1);
  assert.equal(await page.locator('#oranges-preview-style').count(),0);
  assert.equal(await page.locator('#startScreen .home-prompt textarea').count(),1);
  assert.equal(await page.locator('#openFinder,#sidebarFinder,#toolFinder,#homeSearch').count(),0);
  assert.equal(await page.locator('#workspaceSidebar #dock').count(),1);
  assert.equal(await page.locator('.sidebar-workspace').count(),0);
  assert.equal(await page.locator('#dock .dock-item').count(),9);
  assert.equal(await page.locator('#dock .nav-group').count(),4);
  async function checkIconBounds(){
    const invalid=await page.locator('#dock .nav-icon svg:visible,#startScreen .home-app-icon svg:visible').evaluateAll(icons=>icons.filter(svg=>{
      const box=svg.querySelector('path').getBBox(),v=svg.viewBox.baseVal,half=Number(svg.getAttribute('stroke-width'))/2;
      return box.x-half<v.x||box.y-half<v.y||box.x+box.width+half>v.x+v.width||box.y+box.height+half>v.y+v.height;
    }).map(svg=>svg.closest('button').getAttribute('aria-label')));
    assert.deepEqual(invalid,[],'Navigation glyphs stay inside viewBox including stroke');
  }
  await checkIconBounds();
  await page.getByRole('button',{name:'Compact navigation',exact:true}).click();
  assert.equal(await page.locator('body.nav-collapsed').count(),1);
  assert.equal(await page.locator('#workspaceSidebar').evaluate(n=>n.clientWidth),1440);
  assert.equal(await page.locator('#dock .nav-label:visible').count(),0);
  assert.ok(await page.locator('#workspace').evaluate(n=>n.getBoundingClientRect().top>=60));
  await page.screenshot({path:path.join(output,'sidebar-collapsed.png')});
  await page.getByRole('button',{name:'Show navigation labels',exact:true}).click();
  assert.equal(await page.locator('body.nav-collapsed').count(),0);
  assert.equal(await page.locator('#dock .nav-label:visible').count(),9);
  assert.equal(await page.locator('#choiceHome').getAttribute('aria-current'),'page');
  assert.equal(await page.locator('#choiceResearch,#researchWorkspace').count(),0);
  assert.equal(await page.evaluate(()=>typeof window.WTResearch),'undefined');
  const primary=page.locator('#assistantForm .primary-button');
  assert.equal(await primary.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(168, 79, 32)');
  assert.equal(await primary.evaluate(e=>getComputedStyle(e).borderTopLeftRadius),'12px');
  assert.ok(await primary.evaluate(e=>e.getBoundingClientRect().height)>=40);
  await page.screenshot({path:path.join(output,'home-desktop.png')});
  await page.locator('#startScreen [data-tool="choiceTest"]').click();
  await page.locator('#testView').waitFor({state:'visible'});
  assert.equal(await page.locator('#workspaceName').textContent(),'Link tester');
  assert.equal(await page.locator('#testView .tester-layout').count(),1);
  assert.equal(await page.locator('#testerEmpty').isVisible(),true);
  assert.equal(await page.locator('#testInput[data-ui-field]').count(),1);
  assert.equal(await page.locator('#testBtn[data-ui-button]').count(),1);
  assert.equal(await page.locator('#assistantPrompt[data-ui-field]').count(),1);
  assert.equal(await page.locator('#beamMsg[data-ui-field]').count(),1);
  assert.equal(await page.locator('#bkSearch[data-ui-field]').count(),1);
  await page.locator('#testInput').fill('example.com');
  await page.locator('#testerClear').click();
  assert.equal(await page.locator('#testInput').inputValue(),'');
  await page.locator('#testBtn').click();
  assert.match(await page.locator('#testErr').textContent(),/doesn't look like/);
  await page.screenshot({path:path.join(output,'tester-desktop.png')});
  for(const [id,name] of [['choiceChecker','checker'],['choiceMovies','movies'],['choiceBrook','school'],['choiceBeam','chat'],['choiceAI','ai'],['choiceDocuments','documents']]){
    await page.locator('#'+id).click();
    await page.waitForTimeout(1800);
    assert.equal(await page.locator('#'+id).getAttribute('aria-current'),'page');
    if(name==='checker'){
      const controls=page.locator('#container .checker-controls');
      assert.equal(await controls.count(),1);
      assert.equal(await controls.evaluate(n=>n.style.boxSizing),'border-box','Oranges createSurface applies inline box sizing');
      assert.equal(await controls.locator('.checker-control').count(),2);
      assert.equal(await controls.evaluate(n=>getComputedStyle(n).flexDirection),'column');
      assert.equal(await page.locator('#container #list').count(),1);
      assert.equal(await page.locator('#container #blockerBar').count(),1);
      assert.equal(await page.locator('#container #postBar').count(),1);
    }
    await page.screenshot({path:path.join(output,name+'-desktop.png')});
  }
  await page.locator('#choiceHome').click();
  await page.locator('#assistantPrompt').fill('First line\nSecond line\nThird line\nFourth line');
  const tall=await page.locator('#assistantPrompt').evaluate(n=>n.offsetHeight);
  await page.locator('#assistantPrompt').fill('Help me write an outline');
  assert.ok(tall>await page.locator('#assistantPrompt').evaluate(n=>n.offsetHeight),'Home task input expands');
  await page.locator('#assistantForm button').click();
  assert.equal(await page.locator('.wt-in').inputValue(),'Help me write an outline');
  assert.equal(await page.locator('.wt-in.cm-on').count(),0);
  assert.notEqual(await page.locator('.wt-in').evaluate(n=>getComputedStyle(n).color),'rgba(0, 0, 0, 0)');
  await page.screenshot({path:path.join(output,'assistant-desktop.png')});
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  assert.equal(await page.locator('.assistant-settings:visible [data-ui-toggle]').count(),2);
  assert.equal(await page.locator('.assistant-settings:visible select[data-ui-field]').count(),2);
  assert.equal(await page.locator('.assistant-settings:visible .assistant-settings-header').count(),1);
  await page.screenshot({path:path.join(output,'ai-settings-desktop.png')});
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  for(const width of [320,390,768]){
    await page.setViewportSize({width,height:844});
    await page.locator(width<=640?'body > #dock':'#workspaceSidebar #dock').waitFor();
    await checkIconBounds();
    if(width<=640){
      assert.equal(await page.locator('#dock .nav-item').evaluateAll(items=>items.every(n=>{const r=n.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1;})),true,'All mobile navigation buttons fully on-screen');
    }
    for(const [id,name] of [['choiceHome','home'],['choiceTest','tester'],['choiceChecker','checker'],['choiceMovies','movies'],['choiceBrook','school'],['choiceBeam','chat']]){
      await page.locator('#'+id).click();
      await page.screenshot({path:path.join(output,name+'-'+width+'.png')});
      const overflow=await page.evaluate(()=>{const m=document.querySelector('#workspace');return {body:document.documentElement.scrollWidth>innerWidth,workspace:m.scrollWidth>m.clientWidth+2};});
      assert.deepEqual(overflow,{body:false,workspace:false},name+' overflow at '+width);
    }
  }
  assert.deepEqual(errors,[], 'Unhandled browser errors');
  console.log(JSON.stringify({passed:true,screenshots:fs.readdirSync(output).filter(f=>f.endsWith('.png')).length,errors},null,2));
  await browser.close();
})().catch(e=>{console.error(e);process.exit(1);});
