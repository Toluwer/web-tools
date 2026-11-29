const {chromium}=require('./browser.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const base=process.env.WEBTOOL_URL||'http://127.0.0.1:8765';
const endpoint=base+'/assistant-fixture';
const gemini='https://generativelanguage.googleapis.com/v1beta/openai/chat/completions';
const reply=(text,finish_reason='stop')=>({choices:[{message:{content:text},finish_reason}],usage:{total_tokens:15}});
const json=command=>reply(JSON.stringify(command));
fs.mkdirSync('artifacts/assistant',{recursive:true});
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try {
    const page=await browser.newPage({viewport:{width:1440,height:960}});
    const errors=[],requests=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(url=>{
      if(window!==top)return;
      if(!localStorage.getItem('wtchat7.ai'))localStorage.setItem('wtchat7.ai',JSON.stringify({url,m:'original-model',key:'fixture-token'}));
    },endpoint);
    await page.route('**/*',route=>{
      if(route.request().url()===endpoint)return route.fallback();
      return route.request().url().startsWith(base+'/')?route.continue():route.fulfill({json:{}});
    });
    let hold=false,requestHeld=false,projectTurn=0,paused=false;
    await page.route(endpoint,async route=>{
      if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'}});
      const body=route.request().postDataJSON(),last=body.messages.at(-1).content;
      requests.push(body);
      assert.equal(route.request().headers().authorization,'Bearer fixture-token');
      assert.equal(body.model,'original-model');
      if(!body.messages[0].content.includes('persistent coding project')){
        if(hold){
          requestHeld=true;
          await new Promise(resolve=>setTimeout(resolve,1200));
          return route.fulfill({json:reply('Cancelled response should not appear.')}).catch(()=>{});
        }
        return route.fulfill({json:reply('Reply from your API.\n\n'+String.fromCharCode(96).repeat(3)+'js\nconsole.log(42);\n'+String.fromCharCode(96).repeat(3))});
      }
      assert.equal(body.response_format.type,'json_object');
      if(projectTurn===5&&!paused){
        paused=true;
        return route.fulfill({status:429,json:{error:{message:'Test quota limit'}}});
      }
      const steps=[
        reply('{"action":"edit","edits":[', 'length'),
        json({action:'list'}),
        json({action:'edit',edits:[
          {path:'sum.js',version:0,text:"module.exports=(a,b)=>a-b;"},
          {path:'sum.test.js',version:0,text:"const sum=require('./sum');test('adds numbers',()=>assert.equal(sum(2,3),5));"}
        ]}),
        json({action:'test'}),
        json({action:'edit',edits:[{path:'sum.js',version:1,text:'module.exports=(a,b)=>a+b;'}]}),
        json({action:'finish',text:'Done without rerunning tests.'}),
        json({action:'test'}),
        json({action:'finish',text:'Fixed and verified addition.'}),
      ];
      if(projectTurn===1)assert.match(last,/Regenerate one action/);
      if(projectTurn===4)assert.match(last,/FAIL adds numbers/);
      if(projectTurn===6)assert.match(last,/need passing project tests/);
      await route.fulfill({json:steps[projectTurn++]});
    });
    await page.goto(base+'/WebTool.html');
    await page.getByRole('button',{name:'AI assistant',exact:true}).click();
    const message=page.getByRole('textbox',{name:'Message',exact:true});
    await page.getByRole('button',{name:'API settings',exact:true}).click();
    assert.equal(await page.getByLabel('Chat completions URL').inputValue(),endpoint);
    assert.equal(await page.getByLabel('Model ID').inputValue(),'original-model');
    assert.equal(await page.getByLabel('API key',{exact:true}).inputValue(),'fixture-token');
    await page.getByLabel('Request JSON for project actions').check();
    await page.getByRole('button',{name:'Save connection'}).click();
    async function send(text){
      await message.fill(text);await page.getByRole('button',{name:'Send message',exact:true}).click();
    }
    await send('How does this work?');
    await page.getByText('Reply from your API.',{exact:true}).waitFor();
    await page.locator('.assistant-code > pre').filter({hasText:'console.log(42)'}).waitFor();
    assert.equal(requests[0].response_format,undefined);
    hold=true;
    await send('Interrupt this API call.');
    await page.waitForFunction(()=>document.querySelector('[aria-label="Stop task"]'));
    for(let i=0;!requestHeld&&i<30;i++)await new Promise(r=>setTimeout(r,35));
    assert.equal(requestHeld,true);
    await page.getByRole('button',{name:'Stop task',exact:true}).click();
    await page.getByRole('button',{name:'Retry response',exact:true}).waitFor();
    assert.equal(await page.getByText('Cancelled response should not appear.').count(),0);
    hold=false;
    await page.getByRole('button',{name:'New',exact:true}).click();
    await page.getByRole('button',{name:'Project mode',exact:true}).click();
    await send('Implement and test addition.');
    await page.getByText('The API hit a rate or quota limit.',{exact:false}).waitFor();
    await page.reload();
    await page.getByRole('button',{name:'AI assistant',exact:true}).click();
    await page.getByRole('button',{name:'Continue task',exact:true}).click();
    await page.getByText('Fixed and verified addition.',{exact:true}).waitFor();
    assert.equal(await page.getByText('Done without rerunning tests.').count(),0);
    assert.equal(projectTurn,8);
    await page.locator('.assistant-activity > summary').click();
    await page.getByText('Run tests · Failed',{exact:true}).click();
    await page.getByText(/FAIL adds numbers/).waitFor();
    await page.getByRole('button',{name:'Files',exact:true}).click();
    await page.getByRole('button',{name:'sum.js',exact:true}).click();
    assert.equal(await page.getByRole('textbox',{name:'File source'}).inputValue(),'module.exports=(a,b)=>a+b;');
    await page.getByRole('dialog',{name:'Project files'}).getByRole('button',{name:'Close'}).click();
    await page.reload();
    await page.getByRole('button',{name:'AI assistant',exact:true}).click();
    await page.getByText('Fixed and verified addition.',{exact:true}).waitFor();
    await page.getByRole('button',{name:'Conversations',exact:true}).click();
    await page.getByRole('button',{name:'How does this work?',exact:true}).click();
    await page.getByText('Reply from your API.',{exact:true}).waitFor();
    assert.equal(await page.getByText('Fixed and verified addition.',{exact:true}).count(),0);
    await page.screenshot({path:'artifacts/assistant/desktop.png'});
    await page.setViewportSize({width:390,height:844});
    assert.equal(await page.locator('#aiWorkspace').evaluate(el=>el.scrollWidth<=el.clientWidth+2),true);
    await page.screenshot({path:'artifacts/assistant/mobile.png'});
    assert.deepEqual(errors,[]);

    const second=await browser.newPage();
    await second.addInitScript(()=>{if(window===top)localStorage.setItem('wtchat7.ai',JSON.stringify({gm:'gemini-fixture',gkey:'gemini-fixture-key'}));});
    await second.route('**/*',route=>{
      if(route.request().url()===gemini)return route.fallback();
      return route.request().url().startsWith(base+'/')?route.continue():route.fulfill({json:{}});
    });
    let geminiRequests=0;
    await second.route(gemini,async route=>{
      assert.equal(route.request().headers().authorization,'Bearer gemini-fixture-key');
      assert.equal(route.request().postDataJSON().model,'gemini-fixture');
      geminiRequests++;
      await route.fulfill({json:reply('Gemini connection carried over.')});
    });
    await second.goto(base+'/WebTool.html');
    await second.getByRole('button',{name:'AI assistant',exact:true}).click();
    await second.getByRole('textbox',{name:'Message',exact:true}).fill('Hello');
    await second.getByRole('button',{name:'Send message',exact:true}).click();
    await second.getByText('Gemini connection carried over.',{exact:true}).waitFor();
    assert.equal(geminiRequests,1);
    console.log(JSON.stringify({passed:true,checks:['Gemini and custom API migration','real HTTP request shape','conversation separation and reload','Stop','pause and resume after API rate limit','truncated data rejected','atomic source edits','actual failure and repair','verification enforced','desktop and mobile']}));
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
