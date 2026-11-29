export type FileEntry = {text:string; version:number};
export type Project = {id:string; name:string; revision:number; files:Record<string,FileEntry>; verified:number|null; operations?:Record<string,number>};
export type Row = {role:'user'|'assistant'; text:string};
export type Step = {action:string; label:string; ok:boolean; result:string};
export type Turn = {role:'assistant'|'user'; content:string};
export type Task = {
  id:string; projectId:string; phase:'running'|'paused'|'done'; goal:string;
  turns:Turn[]; steps:Step[]; error?:string; startRevision:number; plan?:string[];
  pending?:{id:string; command:Record<string,unknown>};
};
export type Chat = {id:string; title:string; updated:number; rows:Row[]; awaitingReply?:boolean; projectId?:string; task?:Task};
type Store = 'chats'|'projects';
let dbPromise:Promise<IDBDatabase>;
const database=()=>dbPromise??=new Promise((resolve,reject)=>{
  const q=indexedDB.open('webtool-assistant',1);
  q.onupgradeneeded=()=>{q.result.createObjectStore('chats',{keyPath:'id'});q.result.createObjectStore('projects',{keyPath:'id'});};
  q.onsuccess=()=>resolve(q.result);
  q.onerror=()=>reject(q.error);
});
async function transaction<T>(store:Store,mode:IDBTransactionMode,operation:(db:IDBObjectStore)=>IDBRequest<T>):Promise<T>{
  const db=await database();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(store,mode),q=operation(tx.objectStore(store));
    tx.oncomplete=()=>resolve(q.result);
    tx.onabort=tx.onerror=()=>reject(q.error||tx.error||Error('Browser storage could not save the change.'));
  });
}
export const getChat=(id:string)=>transaction<Chat|undefined>('chats','readonly',s=>s.get(id));
export const listChats=async()=>(await transaction<Chat[]>('chats','readonly',s=>s.getAll())).sort((a,b)=>b.updated-a.updated);
export const saveChat=(chat:Chat)=>transaction('chats','readwrite',s=>s.put({...chat,updated:Date.now()}));
export const newChat=():Chat=>({id:crypto.randomUUID(),title:'New conversation',updated:Date.now(),rows:[]});
export async function getProject(id:string):Promise<Project>{
  const project=await transaction<Project|undefined>('projects','readonly',s=>s.get(id));
  if(!project)throw Error('This project is unavailable.');
  return project;
}
export async function newProject(name:string):Promise<Project>{
  const project:Project={id:crypto.randomUUID(),name,revision:0,files:{},verified:null};
  await transaction('projects','readwrite',s=>s.add(project));
  return project;
}
export function filePath(value:string){
  if(!value||value.length>220||/[\\:\x00-\x1f]/.test(value)||value.split('/').some(p=>!p||['.','..','__proto__','constructor','prototype'].includes(p)))throw Error('Use a relative project path such as src/main.js.');
  return value;
}
export type Edit={path:string; version:number; text:string|null};
export function updateProject(id:string,update:(project:Project)=>void):Promise<Project>{
  return database().then(db=>new Promise((resolve,reject)=>{
    const tx=db.transaction('projects','readwrite'),store=tx.objectStore('projects'),query=store.get(id);
    let project:Project,error:unknown;
    query.onsuccess=()=>{
      try{
        project=query.result;
        if(!project)throw Error('This project is unavailable.');
        update(project);
        store.put(project);
      }catch(e){error=e;tx.abort();}
    };
    tx.oncomplete=()=>resolve(project);
    tx.onabort=tx.onerror=()=>reject(error||tx.error||Error('The project could not be saved.'));
  }));
}
export function editProject(id:string,edits:Edit[],operationId?:string){
  if(!edits.length||edits.length>40)throw Error('Apply 1 to 40 edits per operation.');
  return updateProject(id,p=>{
    if(operationId&&p.operations?.[operationId])return;
    const seen=new Set<string>();
    for(const {path,version,text} of edits){
      const key=filePath(path),before=Object.hasOwn(p.files,key)?p.files[key]:undefined;
      if(seen.has(key))throw Error('Edit each file once per operation.');
      seen.add(key);
      if((before?.version??0)!==version)throw Error('Version conflict in '+key+'. Read the latest version first.');
      if(text===null){if(!before)throw Error('File not found: '+key);delete p.files[key];}
      else{
        if(text.length>250_000)throw Error('Each source file must stay under 250,000 characters.');
        p.files[key]={text,version:p.revision+1};
      }
    }
    const files=Object.values(p.files);
    if(files.length>500||files.reduce((total,file)=>total+file.text.length,0)>4_000_000)throw Error('The project exceeds 500 files or four million characters.');
    p.revision++;p.verified=null;
    if(operationId)p.operations=Object.fromEntries([...Object.entries(p.operations||{}),[operationId,p.revision]].slice(-120));
  });
}
