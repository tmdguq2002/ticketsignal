import {DatabaseSync} from 'node:sqlite';
import {mkdirSync,readFileSync,readdirSync} from 'node:fs';
import {mkdir,readFile,writeFile,rename,unlink} from 'node:fs/promises';
import {join,resolve,sep} from 'node:path';
import {randomUUID} from 'node:crypto';

export function openDatabase(path,migrations){
 const sqlite=new DatabaseSync(path);
 sqlite.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON;');
 sqlite.exec('CREATE TABLE IF NOT EXISTS local_migrations (name TEXT PRIMARY KEY)');
 try{
  sqlite.exec('BEGIN IMMEDIATE');
  for(const name of readdirSync(migrations).filter(n=>n.endsWith('.sql')).sort()){
   if(sqlite.prepare('SELECT name FROM local_migrations WHERE name=?').get(name))continue;
   sqlite.exec(readFileSync(join(migrations,name),'utf8'));
   sqlite.prepare('INSERT INTO local_migrations VALUES (?)').run(name);
  }
  sqlite.exec('COMMIT');
 }catch(e){sqlite.exec('ROLLBACK');sqlite.close();throw e;}
 function prepare(sql){
  const stmt=sqlite.prepare(sql);
  return make(stmt);
 }
 function make(stmt,args=[]){return {
  bind:(...values)=>make(stmt,values),
  first:async()=>stmt.get(...args)??null,
  all:async()=>({results:stmt.all(...args),success:true}),
  run:async()=>({success:true,meta:{changes:Number(stmt.run(...args).changes)}}),
  _run:()=>({success:true,meta:{changes:Number(stmt.run(...args).changes)}}),
 };}
 return {prepare,batch:async statements=>{
  sqlite.exec('BEGIN IMMEDIATE');
  try{const results=statements.map(s=>s._run());sqlite.exec('COMMIT');return results;}
  catch(e){sqlite.exec('ROLLBACK');throw e;}
 },close:()=>sqlite.close()};
}
export function fileBucket(root){
 root=resolve(root);mkdirSync(root,{recursive:true,mode:0o700});
 const target=key=>{const path=resolve(root,key);if(!path.startsWith(root+sep))throw Error('Invalid object key');return path;};
 return {
  async get(key){try{const data=await readFile(target(key),'utf8');return {json:async()=>JSON.parse(data)};}catch(e){if(e.code==='ENOENT')return null;throw e;}},
  async put(key,value){const path=target(key);await mkdir(resolve(path,'..'),{recursive:true,mode:0o700});const tmp=path+'.'+randomUUID()+'.tmp';try{await writeFile(tmp,value,{mode:0o600,flag:'wx'});await rename(tmp,path);}finally{await unlink(tmp).catch(e=>{if(e.code!=='ENOENT')throw e;});}},
 };
}
