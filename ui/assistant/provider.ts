import type {Turn} from './store';

export type Connection = {kind:'gemini'|'custom'; endpoint:string; model:string; key:string; json:boolean};
const gemini='https://generativelanguage.googleapis.com/v1beta/openai/chat/completions';
const storage='webtool-assistant-connection';
const defaults:Connection={kind:'gemini',endpoint:gemini,model:'gemini-3.5-flash-lite',key:'',json:true};

function jsonSetting(key:string){
  try{return JSON.parse(localStorage.getItem(key)||'null');}catch{return null;}
}
export function readConnection():Connection{
  const saved=jsonSetting(storage);
  if(saved?.model&&saved?.endpoint)return {...defaults,...saved};
  const previous=jsonSetting('wtchat7.ai');
  if(previous?.url)return {kind:'custom',endpoint:previous.url,model:previous.m||defaults.model,key:previous.key||'',json:false};
  return {...defaults,model:previous?.gm||defaults.model,key:previous?.gkey||''};
}
export function saveConnection(c:Connection){
  validateConnection(c);
  localStorage.setItem(storage,JSON.stringify(c));
}
function validateConnection(c:Connection){
  let url:URL;
  try{url=new URL(c.endpoint);}catch{throw Error('Enter a complete chat completions endpoint.');}
  if(url.username||url.password||url.hash||(url.protocol!=='https:'&&!(url.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(url.hostname))))throw Error('Use an HTTPS endpoint, or HTTP on localhost.');
  if(c.kind==='gemini'&&url.href!==gemini)throw Error('Select Custom for a different endpoint.');
  if(!c.model.trim())throw Error('Enter your API model ID.');
  if(c.kind==='gemini'&&!c.key.trim())throw Error('Add your Gemini API key in API settings.');
  return url;
}
export function geminiEndpoint(){return gemini;}
export function isConfigured(c:Connection){try{validateConnection(c);return true;}catch{return false;}}

export class OutputError extends Error {}
export type Completion = {text:string; tokens:number};
const formatRejected=new Set<string>();
async function readBody(response:Response){
  if(!response.body)return '';
  const reader=response.body.getReader(),decoder=new TextDecoder();
  let bytes=0,text='';
  try{
    for(;;){
      const {value,done}=await reader.read();
      if(done)return text+decoder.decode();
      bytes+=value.byteLength;
      if(bytes>1_000_000){
        await reader.cancel();
        throw new OutputError('The API response exceeded one megabyte.');
      }
      text+=decoder.decode(value,{stream:true});
    }
  }finally{reader.releaseLock();}
}
export async function complete(c:Connection,system:string,turns:Turn[],signal:AbortSignal,structured:boolean):Promise<Completion>{
  const endpoint=validateConnection(c);
  const headers:Record<string,string>={'Content-Type':'application/json'};
  if(c.key.trim())headers.Authorization='Bearer '+c.key.trim();
  const modelKey=endpoint.href+'|'+c.model;
  const send=async(json:boolean)=>{
    const response=await fetch(endpoint.href,{
      method:'POST',headers,cache:'no-store',credentials:'omit',redirect:'error',
      signal:AbortSignal.any([signal,AbortSignal.timeout(45000)]),
      body:JSON.stringify({model:c.model,messages:[{role:'system',content:system},...turns],...(json?{response_format:{type:'json_object'}}:{})})
    });
    const raw=await readBody(response);
    let data;
    try{data=JSON.parse(raw);}catch{
      if(response.ok)throw new OutputError('The API response was not a complete JSON payload.');
    }
    if(!response.ok){
      const message=typeof data?.error?.message==='string'?data.error.message:raw;
      if(json&&response.status===400&&/response.format|json.object/i.test(message)){
        formatRejected.add(modelKey);
        return send(false);
      }
      if(response.status===401||response.status===403)throw Error('The API rejected this key or model. Check API settings.');
      if(response.status===429){
        const seconds=response.headers.get('Retry-After');
        throw Error('The API hit a rate or quota limit.'+(seconds?' Retry after '+seconds+'.':' Resume when your quota is available.'));
      }
      throw Error('The API returned HTTP '+response.status+'. Check your endpoint, model, or provider status.');
    }
    const choice=data?.choices?.[0];
    if(choice?.finish_reason==='content_filter')throw Error('The API declined to return this response.');
    if(choice?.finish_reason==='length')throw new OutputError('The API cut the response short.');
    const text=choice?.message?.content;
    if(typeof text!=='string'||!text.trim())throw new OutputError('The API returned no readable response.');
    return {text,tokens:Number(data?.usage?.total_tokens)||0};
  };
  return send(structured&&c.json&&!formatRejected.has(modelKey));
}
