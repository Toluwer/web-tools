import {filePath, getProject, updateProject} from './store';

type Result = {ok:boolean; checks:number; output:string[]};
function worker(){
  const scope=self as unknown as DedicatedWorkerGlobalScope;
  scope.onmessage=async ({data,ports})=>{
    const resultPort=ports[0];
    if(!resultPort)return;
    scope.onmessage=null;
    const send=resultPort.postMessage.bind(resultPort);
    const sources=new Map<string,string>(data.files),modules=new Map<string,{exports:unknown}>(),output:string[]=[];
    const show=(value:unknown)=>{try{return typeof value==='string'?value:JSON.stringify(value)??String(value);}catch{return String(value);}};
    const print=(...values:unknown[])=>{if(output.length<80)output.push(values.map(show).join(' ').slice(0,800));};
    const console={log:print,info:print,warn:print,error:print};
    const tests:{name:string; run:()=>unknown}[]=[];
    const test=(name:string,run:()=>unknown)=>{
      if(typeof run!=='function'||tests.length>=200)throw Error('Register up to 200 test(name, function) cases.');
      tests.push({name:String(name).slice(0,180),run});
    };
    const assert=(condition:unknown,message='Assertion failed')=>{if(!condition)throw Error(message);};
    assert.equal=(actual:unknown,expected:unknown)=>assert(Object.is(actual,expected),'Expected '+show(expected)+', received '+show(actual));
    const requireFile=(name:string,from=''):unknown=>{
      if(typeof name!=='string'||/^[\/]|[\\:\x00-\x1f]/.test(name))throw Error('Use a relative module path.');
      const parts=name.startsWith('.')?from.split('/').slice(0,-1):[];
      for(const part of name.split('/')){
        if(part==='..'){
          if(!parts.length)throw Error('Module path leaves the project.');
          parts.pop();
        }else if(part!=='.'&&part)parts.push(part);
      }
      const base=parts.join('/');
      const path=[base,base+'.js',base+'.cjs',base+'.json',base+'/index.js'].find(p=>sources.has(p));
      if(!path)throw Error('Module not found: '+name);
      if(modules.has(path))return modules.get(path)!.exports;
      const mod:{exports:unknown}={exports:{}};
      modules.set(path,mod);
      try{
        const code=sources.get(path)!;
        if(path.endsWith('.json'))mod.exports=JSON.parse(code);
        else new Function('module','exports','require','test','assert','console','"use strict";\n'+code+'\n//# sourceURL=project/'+encodeURI(path))(mod,mod.exports,(request:string)=>requireFile(request,path),test,assert,console);
      }catch(e){modules.delete(path);throw e;}
      return mod.exports;
    };
    try{
      for(const path of data.paths)await requireFile(path);
      if(data.testOnly&&!tests.length)throw Error('No tests registered. Use test(name, fn) and assert.equal(actual, expected).');
      let ok=true;
      for(const item of tests){
        try{await item.run();print('PASS '+item.name);}
        catch(e){ok=false;print('FAIL '+item.name+': '+String(e));}
      }
      send({ok,checks:tests.length,output});
    }catch(e){print(String(e));send({ok:false,checks:0,output});}
  };
}
const workerJs='('+worker.toString()+')()';
export async function execute(projectId:string,entry:string|undefined,signal:AbortSignal):Promise<Result>{
  const project=await getProject(projectId);
  const paths=entry?[filePath(entry)]:Object.keys(project.files).filter(path=>/\.(test|spec)\.(js|cjs)$/.test(path)).sort();
  if(!paths.length)throw Error('No .test.js, .spec.js, .test.cjs, or .spec.cjs files found.');
  if(paths.some(path=>!Object.hasOwn(project.files,path)))throw Error('The entry file does not exist.');
  if(!paths.every(path=>/\.(js|cjs)$/.test(path)))throw Error('This runtime executes saved CommonJS JavaScript.');
  const files=Object.entries(project.files).map(([path,file])=>[path,file.text]);
  const token=crypto.randomUUID();
  const frame=document.createElement('iframe');
  frame.hidden=true;
  frame.title='Isolated JavaScript runtime';
  frame.setAttribute('sandbox','allow-scripts');
  const boot='const token='+JSON.stringify(token)+';const url=URL.createObjectURL(new Blob(['+JSON.stringify(workerJs)+'],{type:"text/javascript"}));const worker=new Worker(url);URL.revokeObjectURL(url);const channel=new MessageChannel();const reply=result=>parent.postMessage({token,result},"*");channel.port1.onmessage=e=>reply(e.data);worker.onerror=e=>reply({ok:false,checks:0,output:[e.message]});onmessage=e=>{if(e.source!==parent||e.data?.token!==token)return;onmessage=null;worker.postMessage(e.data.job,[channel.port2]);};parent.postMessage({token,ready:true},"*");';
  frame.srcdoc='<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\' \'unsafe-eval\'; worker-src blob:; connect-src \'none\'"><script>'+boot.replace(/<\/script/gi,'<\\/script')+'</script>';
  const result=await new Promise<Result>((resolve,reject)=>{
    signal.throwIfAborted();
    const timeout=setTimeout(()=>{clean();resolve({ok:false,checks:0,output:['Execution timed out after 8 seconds.']});},8000);
    function clean(){clearTimeout(timeout);removeEventListener('message',message);signal.removeEventListener('abort',abort);frame.remove();}
    function abort(){clean();reject(signal.reason);}
    function message(event:MessageEvent){
      if(event.source!==frame.contentWindow||event.data?.token!==token)return;
      if(event.data.ready){frame.contentWindow?.postMessage({token,job:{files,paths,testOnly:!entry}},'*');return;}
      if(event.data.result){clean();resolve(event.data.result);}
    }
    addEventListener('message',message);
    signal.addEventListener('abort',abort,{once:true});
    document.body.append(frame);
  });
  signal.throwIfAborted();
  await updateProject(projectId,p=>{
    if(p.revision!==project.revision)throw Error('Files changed during execution. Run the project again.');
    if(result.checks||!entry)p.verified=result.ok?p.revision:null;
    else if(!result.ok)p.verified=null;
  });
  return result;
}
