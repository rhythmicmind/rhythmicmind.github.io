import type {Snapshot} from '../engine/types.ts';
import {validSnapshot} from '../engine/simulation.ts';
const KEY='rythmicmind-lifelab-v1';
let database:Promise<IDBDatabase|null>|null=null;
function openDb():Promise<IDBDatabase|null>{
  if(database)return database;
  database=new Promise(resolve=>{
    if(!('indexedDB'in globalThis)){resolve(null);return;}
    try{
      const req=indexedDB.open(KEY,1);
      req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains('state'))req.result.createObjectStore('state');};
      req.onsuccess=()=>resolve(req.result);req.onerror=()=>resolve(null);req.onblocked=()=>resolve(null);
    }catch{resolve(null);}
  });
  return database;
}
export async function loadSave():Promise<Snapshot|null>{
  let local:Snapshot|null=null;try{const value=JSON.parse(localStorage.getItem(KEY)||'null');if(validSnapshot(value))local=value;}catch{}
  const db=await openDb();if(!db)return local;
  return new Promise(resolve=>{
    try{const req=db.transaction('state','readonly').objectStore('state').get('current');
      req.onsuccess=()=>{const v=validSnapshot(req.result)?req.result:null;resolve(local&&(!v||local.elapsed>v.elapsed)?local:v);};
      req.onerror=()=>resolve(local);
    }catch{resolve(local);}
  });
}
export async function save(s:Snapshot):Promise<boolean>{
  let localOK=false;
  try{localStorage.setItem(KEY,JSON.stringify(s));localOK=true;}catch{}
  const db=await openDb();if(!db)return localOK;
  return new Promise(resolve=>{
    try{const tx=db.transaction('state','readwrite');tx.objectStore('state').put(s,'current');tx.oncomplete=()=>resolve(true);tx.onerror=()=>resolve(localOK);tx.onabort=()=>resolve(localOK);}catch{resolve(localOK);}
  });
}
export async function resetSave(){
  try{localStorage.removeItem(KEY);}catch{}
  const db=await openDb();if(!db)return;
  await new Promise<void>(resolve=>{
    try{const tx=db.transaction('state','readwrite');tx.objectStore('state').delete('current');tx.oncomplete=()=>resolve();tx.onerror=()=>resolve();tx.onabort=()=>resolve();}catch{resolve();}
  });
}
